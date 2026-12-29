// What the bar says about cells, which rows are left, and where each sheet was: the page's own scripts, without a page.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const el = () => ({ addEventListener() {}, classList: { toggle() {} } });
const page = vm.createContext({
  document: el(), window: el(), docEl: el(), viewer: { scrollTop: 0, scrollLeft: 0 }, $: el, onLinux: false, compare: null, state: {}, browsing: () => false, findOpen: () => false,
  drawComments() {}, sizeToScale() {}, requestAnimationFrame: (go) => setTimeout(go, 1),
});
const load = (...files) => { for (const f of files) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', f), 'utf8'), page); };
load('draw-sheet.js', 'sheet-picks.js', 'sheet-bar.js', 'fonts.js');
const run = (code) => vm.runInContext(code, page), plain = (v) => JSON.parse(JSON.stringify(v));

(async () => {
  // Small numbers keep their digits, and money has two.
  const says = (...texts) => {
    const g = { numAt: (r) => Number(texts[r].replace(',', '')), textAt: (r) => texts[r] };
    return run('totals')(g, { r0: 0, r1: texts.length - 1, c0: 0, c1: 0 }).map((p) => p.b ?? p).join('');
  };
  assert.strictEqual(says('0.001', '0.002'), 'Sum 0.003   Average 0.0015   Count 2');
  assert.strictEqual(says('1,200.50', '10.17'), 'Sum 1,210.67   Average 605.34   Count 2');
  assert.strictEqual(says('1', '2'), 'Sum 3   Average 1.5   Count 2');
  // As the column writes them, without what Excel hides, and saying what was left out.
  const column1 = (texts, nums, ws) => run('totals')({ firstRow: 0, firstCol: 0, ws, numAt: (r) => nums[r], textAt: (r) => texts[r] }, { r0: 0, r1: texts.length - 1, c0: 0, c1: 0 }).map((p) => p.b ?? p).join('');
  assert.strictEqual(column1(['1.234,56', '10,50'], [1234.56, 10.5], { commas: [0] }), 'Sum 1.245,06   Average 622,53   Count 2');
  assert.strictEqual(column1(['1', '2', '40'], [1, 2, 40], { hidden: { rows: [false, false, true], cols: [false] } }), 'Sum 3   Average 1.5   Count 2');
  assert.strictEqual(column1(['1', '2', '£5', 'Ada'], [1, 2, null, null], {}), 'Sum 3   Average 1.5   Count 4   1 not added');
  assert.strictEqual(column1(['1,5', '1.5'], [null, null], { unclear: [0] }), 'Count 2   No sum, as some have a decimal comma and others a point');

  // A whole column is lit on a sheet without headings too, and under them where there are some.
  const sheet = (pinned) => ({ ws: { pinned }, firstRow: 0, lastRow: 2, firstCol: 0, lastCol: 1, inFile: (r) => r });
  const column = { from: { c: 0, r: null }, to: { c: 0, r: null } };
  assert.deepStrictEqual([null, [0, 0]].map((p) => plain(run('litFor')(sheet(p), column)).r0), [0, 1]);
  assert.deepStrictEqual([null, [0, 0]].map((p) => run('rowOpens')(sheet(p), 0)), [true, false], 'the headings aren\'t a row to read');

  // Rows with a value, and those a formula counts: capitals make no difference to one.
  const team = { firstRow: 0, firstCol: 0, pinned: [0, 0], rows: [['Team'], ['Infra'], ['infra'], ['Net']], hidden: { rows: [], cols: [] }, kinds: [], nums: [], looks: [], wraps: [], merges: [] };
  assert.deepStrictEqual([false, true].map((anyCase) => plain(run('narrowed')(team, [{ c: 0, text: 'Infra', anyCase }]).numbers)), [[0, 1], [0, 1, 2]]);

  assert.strictEqual(run('lettersIn')('春季 plan'), 9);
  assert.deepStrictEqual(['Microsoft Sans Serif', 'SansSerif', 'PT Serif'].map((name) => run('standInFor')(name, 'swiss')), ['Arial', 'Arial', 'Georgia']);

  // Two sheets on in a hurry: the one passed by isn't given the first one's place.
  const names = ['A', 'B', 'C'];
  let shown = 0;
  page.state.view = { sheets: { names, shown: () => shown, show: async (i) => { shown = i; await new Promise((r) => setTimeout(r, 5)); } } };
  run('forgetPicks = freshPicks = () => {}');
  const { viewer } = page;
  viewer.scrollTop = 3000;
  const passed = run('pickSheet')('B');
  await run('pickSheet')('C');
  await passed;
  viewer.scrollTop = 50;
  await run('pickSheet')('B');
  assert.strictEqual(viewer.scrollTop, 0);
  await run('pickSheet')('A');
  assert.strictEqual(viewer.scrollTop, 3000);
  await run('pickSheet')('C');
  assert.strictEqual(viewer.scrollTop, 50);
  console.log('ok - cells are added up, rows left and sheets kept in place');
})();
