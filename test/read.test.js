// Reading aloud: which sentences a text file has, and how they're played one after another.
// The page is made of stand-ins, and so is the voice.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const element = () => ({
  classList: { toggle() {}, add() {}, remove() {} },
  setAttribute() {}, removeAttribute() {}, addEventListener() {}, contains: () => false, focus() {}, blur() {},
  getBoundingClientRect: () => ({ top: 0, bottom: 100, height: 100 }),
});
const elements = new Map();
const $ = (id) => elements.get(id) || elements.set(id, element()).get(id);
const frames = [], workers = [], said = [];
let answer;  // what the voice says to a sentence
class Voice {
  constructor() { workers.push(this); }
  postMessage({ id, text }) { queueMicrotask(() => this.onmessage({ data: { id, ...answer(text) } })); }
  terminate() { this.gone = true; }
}
const page = vm.createContext({
  $, viewer: element(), docEl: element(), icon: () => '', toast: (text) => said.push(text),
  document: { body: element(), activeElement: element(), addEventListener() {} },
  window: { api: { onVoiceProgress() {} } },
  localStorage: { getItem: () => null, setItem() {} },
  CSS: { highlights: new Map() }, Highlight: class {}, Worker: Voice, Blob: class {}, URL: { createObjectURL: () => '', revokeObjectURL() {} },
  Audio: class { constructor() { Object.assign(this, element(), { currentTime: 0, pause() {}, play: async () => {} }); } },
  Range: class { setStart() {} setEnd() {} getBoundingClientRect() { return { top: 30, bottom: 50 }; } },
  requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame: (id) => { frames[id - 1] = null; },
  setTimeout: () => 0, clearTimeout() {},
  NodeFilter: {},
});
page.document.createTreeWalker = (nodes) => ({ nextNode: () => nodes.shift() });
vm.runInContext(/^function lastUpTo[^]*?^}/m.exec(fs.readFileSync(path.join(__dirname, '../src/renderer/find.js'), 'utf8'))[0], page);
for (const file of ['read-text.js', 'read.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/renderer', file), 'utf8'), page);
const run = (code) => vm.runInContext(code, page);
const settled = () => new Promise((resolve) => setImmediate(resolve));

// ---------- sentences ----------

const heard = (...texts) => {
  page.nodes = texts.map((text) => {
    const [tag, data] = Array.isArray(text) ? text : ['pre', text];
    return { data, parentElement: { closest: () => tag } };
  });
  return [...run('readLines(nodes).flatMap(sentencesIn).map((s) => s.text)')];
};
const long = 'This line is long enough that it was only broken to keep it';
assert.deepStrictEqual(heard(`${long}\r\nshort.\r\n\r\nTitle\r\nNext\r\n`), [`${long} short.`, 'Title', 'Next']);
assert.deepStrictEqual(heard(`${long}\n`, 'short. Then more.\n', '\nTitle'), [`${long} short.`, 'Then more.', 'Title'], 'a block of text can end inside a sentence');
assert.deepStrictEqual(heard('const', ' total = ', 'sum', '(a, b);\n', '// Adds two numbers.', '\n', 'return', ' total;'), ['const total = sum(a, b);', '// Adds two numbers.', 'return total;'], 'code in colour is read by the line');
assert.deepStrictEqual(heard(['p', 'Only the first 5 MB of this file is shown.'], 'First line\n'), ['Only the first 5 MB of this file is shown.', 'First line']);
// Four times the text takes about four times as long, not sixteen. The processor's time, as others may need it too.
const cost = (n) => { const before = process.cpuUsage(); heard(...Array(n).fill(`${long} short enough\n`)); return process.cpuUsage(before).user; };
cost(1000);
// The best of three, as a busy PC slows one down.
const [some, more] = [1000, 4000].map((n) => Math.min(cost(n), cost(n), cost(n)));
assert(more < some * 9, `a long text without a break is read quickly, not ${Math.round(more / some)} times as slowly`);

// ---------- playing ----------

(async () => {
  const read = (count, silent = []) => {
    answer = (text) => (silent.some((i) => text === `Sentence ${i}`) ? {} : { sound: 'sound', words: [[0, 1, 0, 1]] });
    page.nodes = [{ data: Array.from({ length: count }, (_, i) => `Sentence ${i}\n`).join(''), parentElement: { closest: () => 'pre' } }];
    run('reader.items = readLines(nodes).flatMap(sentencesIn); reader.playing = true; reader.made.clear()');
  };
  const at = () => run('readerState() + reader.at');

  read(9);
  run('playAt(0, true)');
  for (let i = 0; i < 4; i++) {
    await settled();
    assert.strictEqual(at(), 'speaking' + i);
    assert.strictEqual(frames.filter(Boolean).length, 1, 'the words are followed once, however many sentences went before');
    run('player.onended()');
  }

  // Back, past what the voice has nothing for.
  read(4, [0, 2]);
  run('playAt(3, true)');
  await settled();
  run("$('read-prev').onclick()");
  await settled();
  assert.strictEqual(at(), 'speaking1');
  run("$('read-prev').onclick()");
  await settled();
  assert.strictEqual(at(), 'speaking1', 'with nothing before it, it stays');
  run('playAt(2, true)');
  await settled();
  assert.strictEqual(at(), 'speaking3', 'picked, it goes on from there');

  // A voice that failed is started afresh.
  read(1);
  answer = () => ({ error: 'EBUSY' });
  run('playAt(0, true)');
  await settled();
  assert.strictEqual(at(), 'closed0');
  assert.deepStrictEqual(said, ['Could not read this aloud: EBUSY']);
  read(1);
  run('playAt(0, true)');
  await settled();
  assert.strictEqual(at(), 'speaking0');
  assert.deepStrictEqual(workers.map((w) => Boolean(w.gone)), [true, false]);
  console.log('ok - sentences are read whole, one after another');
})();
