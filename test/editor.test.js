// The text editor's main-process side, with its page played by a few lines here.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { electron, Window, views, ask } = require('./electron.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-editor-'));
const at = (name) => path.join(dir, name);
const write = (name, what) => { fs.writeFileSync(at(name), what); return at(name); };

// Paperview as started, with its window: what a crash leaves is only what's on disk.
function start() {
  delete require.cache[require.resolve('../src/editor/main.js')];
  const editor = require('../src/editor/main.js');
  electron.app.userData = at('settings');
  editor.setupEditor({ reaches: async () => true, dropped() {}, askSave: () => electron.dialog.showSaveDialog() });
  const open = () => { const win = new Window(); editor.attachEditor(win); return win; };
  return { open, win: open() };
}
const main = (win, channel, ...args) => ask(channel, win.webContents, ...args);
// The editor's page: it keeps the texts, and answers what it's asked.
function play(c) {
  const texts = new Map(), page = { texts, asked: [], ask: (channel, ...args) => ask(channel, c, ...args) };
  c.on('sent', async (_channel, id, what, args) => {
    page.asked.push([what, ...args]);
    const [p, text] = args;
    if (what === 'open') texts.set(p, text);
    if (what === 'close') texts.delete(p);
    if (what === 'restore') { texts.set(p, text); await page.ask('editor-dirty', p, true); }
    if (what === 'save') { await page.ask('editor-save', p, texts.get(p)); await page.ask('editor-dirty', p, false); }
    page.ask('editor-answer', id, what === 'save' ? true : null).catch(() => {});
  });
  return page;
}
// Opens a file in an editor that isn't there yet.
async function edit(win, p) {
  let page;
  views.made = (view) => (page = play(view.webContents));
  const answer = await main(win, 'edit-open', p);
  return { page, answer };
}

(async () => {
  // The window closed and opened again while quick look keeps Paperview running.
  {
    const { open, win } = start(), p = write('a.txt', 'one');
    const { answer } = await edit(win, p);
    assert.deepStrictEqual(answer, { dirty: false });
    win.close();
    assert(views.at(-1).webContents.closed, 'the editor goes with its window');
    const again = await edit(open(), p);
    assert.strictEqual(again.page.texts.get(p), 'one', 'and the file opens in a new one');
  }

  // Edits a crash left: the main page hears they're unsaved with the answer, as it knows no such file before.
  {
    const p = write('b.txt', 'one'), first = start();
    const { page } = await edit(first.win, p);
    await page.ask('editor-dirty', p, true);
    await page.ask('editor-backup', p, 'mine');
    const { page: after, answer } = await edit(start().win, p);
    assert.deepStrictEqual(answer, { dirty: true });
    assert.deepStrictEqual(after.asked.at(-1), ['restore', p, 'mine', null]);

    // Another program's change that wasn't settled is there again as well.
    const second = start(), { page: two } = await edit(second.win, p);
    fs.writeFileSync(p, 'one\ntheirs, longer');
    await main(second.win, 'edit-changed', p);
    await two.ask('editor-backup', p, 'mine, more', true);
    const { page: three } = await edit(start().win, p);
    assert.deepStrictEqual(three.asked.at(-1), ['restore', p, 'mine, more', 'one\ntheirs, longer']);
    await three.ask('editor-dirty', p, false);

    fs.rmSync(p);
    assert.deepStrictEqual(await main(start().win, 'edit-open', p), { problem: 'It\'s no longer there.' });
  }

  // Edits whose file is gone: kept until the user saves a copy or deletes them.
  {
    const { dialog } = electron, p = at('gone.txt'), copy = at('copy.txt');
    // Paperview as it starts after such a crash.
    const leave = async () => {
      const { win } = start(), { page } = await edit(win, write('gone.txt', 'one\r\n'));
      await page.ask('editor-dirty', p, true);
      await page.ask('editor-backup', p, 'mine\nmore\n');
      fs.rmSync(p);
      return start().win;
    };
    let win = await leave();
    const settle = (answer, saveTo = null) => { Object.assign(dialog, { answer, saveTo }); return main(win, 'edit-left', p); };
    const left = () => main(win, 'edit-unsaved');
    assert.strictEqual(await settle(2), null);
    assert.strictEqual(await settle(0), null, 'no name was picked');
    assert.match(await settle(0, at('no such folder/copy.txt')), /couldn't be saved/);
    assert.deepStrictEqual(await left(), [p], 'still kept');
    assert.strictEqual(await settle(0, copy), null);
    assert.deepStrictEqual([fs.readFileSync(copy, 'utf8'), await left()], ['mine\r\nmore\r\n', []], 'with the line endings the file had');
    win = await leave();
    await settle(1);
    assert.deepStrictEqual(await left(), []);
    win = await leave();
    write('gone.txt', 'back');
    const asked = dialog.asked.length;
    await settle(1);
    assert.deepStrictEqual([dialog.asked.length, await left()], [asked, [p]], 'not asked about one that can be opened');
    fs.rmSync(p);
    await settle(1);
    Object.assign(dialog, { answer: 0, saveTo: null, asked: [] });
  }

  // UTF-8, once chosen, stays, also for a file another program touched meanwhile.
  {
    const { win } = start(), p = write('c.txt', Buffer.from('caf\xe9\n', 'latin1'));
    const { page } = await edit(win, p);
    fs.utimesSync(p, new Date(), new Date(Date.now() + 5000));
    assert.deepStrictEqual(await page.ask('editor-save', p, '中café\n'), { format: 'UTF-8  LF' });
    assert.deepStrictEqual(await page.ask('editor-save', p, 'café\n'), { format: 'UTF-8  LF' });
    assert.strictEqual(fs.readFileSync(p, 'utf8'), 'café\n');
    assert.strictEqual(electron.dialog.asked.length, 1, 'asked once');
  }

  // Grown too large for the editor: said once, then saving goes over it.
  {
    const { win } = start(), p = write('d.log', 'one');
    const { page } = await edit(win, p);
    fs.writeFileSync(p, 'x'.repeat(2.1e6));
    assert.match((await page.ask('editor-save', p, 'mine')).error, /Save again/);
    assert.strictEqual(fs.statSync(p).size, 2.1e6);
    assert.deepStrictEqual(await page.ask('editor-save', p, 'mine'), { format: 'UTF-8  LF' });
    assert.strictEqual(fs.readFileSync(p, 'utf8'), 'mine');
  }

  // Saved twice at once, and looked at meanwhile: none of it is another program's.
  {
    const { win } = start(), p = write('e.txt', 'one');
    const { page } = await edit(win, p), text = 'a line of it\n'.repeat(1e5);
    for (let i = 0; i < 10; i++) {
      const saves = [page.ask('editor-save', p, text + i)];
      for (let n = 0; n < 3; n++) { await new Promise((r) => setTimeout(r, n % 2)); saves.push(page.ask('editor-save', p, text + i), main(win, 'edit-changed', p)); }
      for (const r of await Promise.all(saves)) assert(!r || r.format, 'no conflict with itself');
    }
    assert(!page.asked.some(([what]) => what === 'changed'));
  }

  // Closing asks about the edits, then something else keeps the window: the main page hears that editing ended.
  {
    const { win } = start(), p = write('f.txt', 'one');
    const { page } = await edit(win, p);
    page.texts.set(p, 'mine');
    await page.ask('editor-dirty', p, true);
    win.close = () => win.webContents.emit('will-prevent-unload', { defaultPrevented: false });
    win.emit('close', { preventDefault() {} });
    for (let i = 0; i < 100 && !page.asked.some(([what]) => what === 'close'); i++) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(fs.readFileSync(p, 'utf8'), 'mine');
    assert.deepStrictEqual(win.webContents.sent.at(-1), ['edit-lost']);
  }
  fs.rmSync(dir, { recursive: true });
  console.log('ok: the editor saves what was typed, and keeps nothing of a closed window');
  await page();
  process.exit();  // the wait to end the idle editor
})();

// The page's own script, with the document and CodeMirror as things that take anything.
async function page() {
  const any = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : any()), set: () => true, apply: any, construct: any });
  const stored = new Map(), style = new Map();
  const load = () => {
    const heard = {}, sent = [];
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'editor', 'editor.js'), 'utf8'), {
      CM: any(), requestAnimationFrame() {}, cancelAnimationFrame() {}, setTimeout, clearTimeout,
      document: { getElementById: any, addEventListener() {}, documentElement: any(), body: { style: { setProperty: (k, v) => style.set(k, v) } } },
      localStorage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) },
      window: { api: { onAsk() {}, key: (k) => sent.push(k.key) }, addEventListener: (type, fn) => (heard[type] = fn) },
    });
    // Whether the editor leaves the key alone, or what went to the main page.
    return (key, code, more = {}) => {
      let prevented = false;
      sent.length = 0;
      heard.keydown({ key, code, ctrlKey: true, target: { matches: () => false }, preventDefault: () => (prevented = true), ...more });
      return sent[0] || !prevented;
    };
  };
  let press = load();
  press('=', 'Equal');
  press('=', 'Equal');
  for (let i = 0; i < 3; i++) press = load();
  assert.strictEqual(style.get('--size'), '15px', 'the text size stays as it was left');

  for (const [key, code] of [['c', 'KeyC'], ['ؤ', 'KeyC'], ['с', 'KeyC'], ['ψ', 'KeyC'], ['ر', 'KeyV'], ['ء', 'KeyX'], ['Insert', 'Insert']]) assert.strictEqual(press(key, code), true, key);
  assert.strictEqual(press('ح', 'KeyP'), 'p', 'Ctrl+P on an Arabic keyboard');
  assert.strictEqual(press('لا', 'KeyB'), 'b', 'a key that types two letters');
  assert.strictEqual(press('c', 'KeyI'), true, 'Latin letters go by what they are');
  assert.strictEqual(press('p', 'KeyR'), 'p');
  console.log('ok: the editor keeps its text size, and its keys on any keyboard');
}
