// What the page asks of the main process: files are opened, listed and renamed, one after another
// and at once.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { standIn } = require('./electron.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Node ends without an error when what it waits for never comes.
process.exitCode = 1;
(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-main-')), at = (...names) => path.join(base, 'docs', ...names);
  try {
    fs.mkdirSync(at('sub'), { recursive: true });
    for (const name of ['a.txt', 'b.txt', 'sub/c.txt']) fs.writeFileSync(at(name), name);
    const { app, ask, press, sent } = standIn(path.join(base, 'data'));
    fs.mkdirSync(path.join(base, 'data'));
    process.argv = ['electron', '.', at('a.txt')];
    const electron = require('electron'), ran = [];
    electron.shell = { openPath: async (p) => { ran.push(p); return ''; } };
    const picker = require('../src/picker/main.js');
    picker.askSave = () => electron.dialog.showSaveDialog();
    require('../src/main.js');
    await wait(20);

    // Another file, before the page has asked for the first.
    const again = (...args) => app.emit('second-instance', {}, ['electron', '.', ...args], base);
    again(at('b.txt'), '--line=2');
    again();
    assert.deepStrictEqual([await ask('initial-file'), await ask('initial-line')], [at('b.txt'), 2]);
    again(at('a.txt'));
    assert.deepStrictEqual(sent.filter(([name]) => name === 'open-path'), [['open-path', at('a.txt'), 0, true]]);

    // Of two listings, the older one says nothing instead of half.
    const lists = await Promise.all([1, 2].map(() => ask('list-docs', at(), true, {})));
    assert.deepStrictEqual([lists[0], lists[1].files.length], [null, 3]);

    // A file that's slow to read isn't the open one if another was asked for since.
    press();
    await ask('history-switch', true);
    const { readFile } = fs.promises;
    fs.promises.readFile = async (p, ...rest) => { if (p === at('a.txt')) await wait(50); return readFile(p, ...rest); };
    await Promise.all([ask('read-file', at('a.txt')), ask('read-file', at('b.txt'))]);
    fs.promises.readFile = readFile;
    await ask('watch-file', at('b.txt'));
    await wait(100);
    fs.writeFileSync(at('b.txt'), 'changed');
    for (let i = 0; i < 40 && sent.at(-1)[0] !== 'file-changed'; i++) await wait(50);
    assert.deepStrictEqual(sent.at(-1), ['file-changed', at('b.txt'), false]);

    // A copy of what's in an email isn't kept once it's closed, whatever changes it. Its name fits.
    const copy = await (press(), ask('mail-open', '\u6587'.repeat(100) + '.txt', Buffer.from('x')));
    assert(fs.existsSync(copy) && path.extname(copy) === '.txt');
    await ask('read-file', copy);
    await ask('watch-file', copy);
    await wait(100);
    // Opened in another program, it's saved somewhere first, as what's changed there would go with it.
    const saved = at('saved.txt');
    assert.strictEqual(await ask('open-default', copy), null);
    assert.deepStrictEqual([ran, fs.statSync(copy).mode & 0o222], [[], 0], 'not without a place, and not to be written over');
    electron.dialog.saveTo = saved;
    assert.strictEqual(await ask('open-default', copy), saved);
    assert.deepStrictEqual([ran, fs.readFileSync(saved, 'utf8'), Boolean(fs.statSync(saved).mode & 0o200)], [[saved], 'x', true]);
    electron.dialog.saveTo = null;
    fs.chmodSync(copy, 0o600);
    fs.writeFileSync(copy, 'changed');
    for (let i = 0; i < 40 && sent.at(-1)[1] !== copy; i++) await wait(50);
    await wait(50);

    // A name that's taken, if only by a link that leads nowhere just now.
    fs.symlinkSync(at('away'), at('link.txt'));
    await assert.rejects(ask('rename-file', at('a.txt'), 'link.txt'), /already there/);

    // When a version can't be kept, that's said once.
    const { writeFile } = fs.promises;
    fs.promises.writeFile = async () => { throw Object.assign(new Error('no space left'), { code: 'ENOSPC' }); };
    for (const name of ['sub/c.txt', 'a.txt']) { fs.writeFileSync(at(name), 'new'); await ask('read-file', at(name)); }
    await wait(50);
    fs.promises.writeFile = writeFile;
    assert.strictEqual(sent.filter(([name]) => name === 'problem').length, 1);

    app.emit('will-quit');
    const kept = Object.keys(JSON.parse(fs.readFileSync(path.join(base, 'data', 'history', 'index.json'), 'utf8')));
    assert.deepStrictEqual(kept, [at('b.txt')]);
    console.log('ok - files are opened, listed and renamed as they were asked for last');
    process.exitCode = 0;
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  process.exit();
})().catch((e) => { console.error(e); process.exit(1); });  // main.js would only log it
