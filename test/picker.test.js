// The Open panel: what it lists, and what its box does with it.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { Window, views, ask } = require('./electron.js');
const { setupPicker, createView } = require('../src/picker/main.js');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-picker-'));
  for (const name of ['$Recycle.Bin', 'sub']) fs.mkdirSync(path.join(dir, name));
  for (const name of ['$5000 budget.xlsx', 'other.xlsx']) fs.writeFileSync(path.join(dir, name), '');
  setupPicker({ isDoc: () => true, recent: () => [], pinned: () => [], pick() {} });
  const win = new Window();
  createView(win);
  const list = (p) => ask('picker-list', views[0].webContents, p);
  const found = await list(dir);
  assert.deepStrictEqual([found.dirs, found.files.sort()], [['sub'], ['$5000 budget.xlsx', 'other.xlsx']]);
  assert.strictEqual(await list(path.join(dir, 'gone')), null);
  const { readdir } = fs.promises;
  fs.promises.readdir = async () => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); };
  assert.deepStrictEqual(await list(dir), {}, 'there, but not to be read');
  fs.promises.readdir = readdir;
  win.close();
  assert(views[0].webContents.closed, 'the panel goes with its window');
  fs.rmSync(dir, { recursive: true });

  // The page, on Windows.
  const element = () => ({ value: '', classList: { toggle() {} }, setSelectionRange() {}, focus() {}, addEventListener() {}, setAttribute() {}, scrollIntoView() {}, replaceChildren(...rows) { this.children = rows; }, querySelector() { return element(); } });
  const elements = new Map(), $ = (id) => elements.get(id) || elements.set(id, element()).get(id);
  const stored = new Map(), started = {};
  const { choose, enter, goTo, panel } = vm.runInNewContext(`${['paths', 'picker'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'picker', f + '.js'), 'utf8')).join('\n')}\n;({ choose, enter, goTo, panel });`, {
    document: { getElementById: $, createElement: element, body: element(), addEventListener() {} },
    localStorage: { setItem: (k, v) => stored.set(k, v) },
    FileTypes: { iconOf: () => 'text' }, icon: () => '', nameScore: () => -1, IN_A_ROW: 1,
    window: { api: {
      onShow() {}, onFoldersChanged() {}, pick: async () => undefined,
      list: async (p) => (p.includes('Private') ? {} : p.includes('Gone') ? null : { dirs: [], files: [] }),
      wslHome: () => new Promise((done) => (started.home = done)),
    } },
  });
  panel.places = Promise.resolve({ pinned: ['C:\\Work\\proj'], recent: [], home: 'C:\\Users\\me', folders: [], drives: [], distros: ['Ubuntu'] });

  const says = async (p) => { goTo(p); await panel.updated; return $('list').children[0].textContent; };
  assert.strictEqual(await says('C:\\Gone'), 'There is no folder C:\\Gone\\');
  assert.strictEqual(await says('C:\\Private'), 'C:\\Private\\ could not be read');

  const places = async () => { $('path').value = ''; $('where').onclick(); await panel.updated; };
  await places();
  await choose(panel.choices.findIndex((c) => c.icon === 'pin'));
  assert.strictEqual(stored.get('last'), 'C:\\Work\\proj', 'a pinned folder is where the panel starts next');

  // A distribution takes a while to start. What's typed meanwhile stays.
  for (const [typed, then] of [['', '/home/me/'], ['report', 'report']]) {
    await places();
    const entered = enter(panel.choices.findIndex((c) => c.distro));
    $('path').value = typed;
    started.home('/home/me');
    await entered;
    assert.strictEqual($('path').value, then);
  }
  console.log('ok: the Open panel lists what is there, says what it can\'t read, and leaves typing alone');
})();
