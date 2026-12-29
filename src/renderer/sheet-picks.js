// Picking cells in a spreadsheet. What can be done with them is said in the bar under it, never
// over the sheet: only the rows with this value, where a number comes from, or what several add
// up to. A click on a row's number reads that row at the side.

const picks = { from: null, to: null, drag: false, row: null, turn: 0 };
const gridNow = () => (!compare && !browsing() && state.view?.sheets?.grid()) || null;
const headsOf = (g) => (g.ws.pinned ? g.ws.pinned[1] : null);  // the last row of its headings, or null
const headingOf = (g, c) => (headsOf(g) === null ? '' : g.whole.rows[headsOf(g) - g.firstRow][c - g.firstCol].trim().replace(/\s+/g, ' ')) || `Column ${g.letterOf(c)}`;
const isBelow = (g, r) => headsOf(g) !== null && r > headsOf(g);
const rowOpens = (g, r) => headsOf(g) === null || isBelow(g, r);

function pickBox() {
  const { from: a, to: b } = picks;
  return a && b && { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) };
}
const several = (b) => b.r1 > b.r0 || b.c1 > b.c0;

// ---------- what shows ----------

// The cells merged with this one, as a box.
function mergedAt(g, r, c) {
  const m = g.ws.merges.find(({ s, e }) => r >= s.r && r <= e.r && c >= s.c && c <= e.c);
  return m ? { r0: m.s.r, r1: m.e.r, c0: m.s.c, c1: m.e.c } : { r0: r, r1: r, c0: c, c1: c };
}

function drawPicks(more = []) {
  const { sheets } = state.view || {}, g = gridNow();
  if (!g) return;
  const box = pickBox(), row = picks.row;
  sheets.light([...more, ...(box ? [several(box) ? { ...box, look: 'many' } : { ...mergedAt(g, box.r0, box.c0), look: 'one' }] : []), ...(row === null ? [] : [{ r0: row, r1: row, c0: g.firstCol, c1: g.lastCol, look: 'row' }])]);
  sayPicked();
}

// The bar: parts are text, { b: text } or { label, run }.
function sayInBar(...parts) {
  $('sheet-says').replaceChildren(...parts.map((p) => (typeof p === 'string' ? document.createTextNode(p)
    : p.b !== undefined ? Object.assign(document.createElement('b'), { textContent: p.b })
      : Object.assign(document.createElement('button'), { type: 'button', textContent: p.label, title: p.title || '', onclick: p.run }))));
  $('sheet-says').title = parts.map((p) => (typeof p === 'string' ? p : p.b ?? '')).join('');
}

const inShort = (text) => (text.length > 28 ? text.slice(0, 27) + '…' : text);
function sayPicked() {
  const g = gridNow(), box = pickBox();
  if (!g) return sayInBar();
  if (box && several(box)) return sayInBar(...totals(g, box));
  const acts = box ? actionsFor(g, box.r0, box.c0).slice(0, 1) : [];
  if (acts.length) return sayInBar({ ...acts[0], title: 'Or double-click the cell' });
  if (g.ws.numbers) return sayInBar({ b: (g.lastRow - headsOf(g)).toLocaleString() }, ` of ${(g.whole.lastRow - headsOf(g)).toLocaleString()} rows`);
  sayInBar();
}

// Text that looks like an amount, as a cell can hold: 'EUR 1 200' or '£5'. Its value isn't known.
const NUMBERISH = /^\D{0,4}\d{1,3}(?:[ .,'\u00a0\u202f]?\d{3})*(?:[.,]\d+)?\D{0,4}$/;
function totals(g, { r0, r1, c0, c1 }) {
  let sum = 0, count = 0, filled = 0, percent = true, decimals = 0, left = 0, commas = true;
  const { hidden, unclear = [], commas: written = [] } = g.ws || {};
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    // As in Excel, what it hides isn't in the total.
    if (hidden?.cols[c - g.firstCol] || hidden?.rows[r - g.firstRow]) continue;
    const n = g.numAt(r, c), text = g.textAt(r, c);
    if (text) filled++;
    if (n === null || n === undefined) { if (NUMBERISH.test(text)) left++; continue; }
    sum += n;
    count++;
    percent &&= text.trim().endsWith('%');
    commas &&= written.includes(c);
    decimals = Math.max(decimals, Math.min(10, (written.includes(c) ? /,(\d+)\D*$/ : /\.(\d+)\D*$/).exec(text)?.[1].length || 0));
  }
  const total = ['Count ', { b: filled.toLocaleString() }];
  for (let c = c0; c <= c1; c++) if (unclear.includes(c)) return [...total, '   No sum, as some have a decimal comma and others a point'];
  const as = count && commas ? 'de-DE' : 'en-US';
  // An average of small numbers can need a digit more than they have.
  const say = (n, most = Math.max(2, decimals)) => (percent ? (n * 100).toLocaleString(as, { maximumFractionDigits: 2 }) + '%' : Number(n.toPrecision(14)).toLocaleString(as, { minimumFractionDigits: Math.min(2, decimals), maximumFractionDigits: most }));
  return [...(count > 1 ? ['Sum ', { b: say(sum) }, '   Average ', { b: say(sum / count, decimals > 2 ? decimals + 1 : 2) }, '   '] : []), ...total, ...(count > 1 && left ? [`   ${left.toLocaleString()} not added`] : [])];
}

// ---------- what can be done with a cell ----------

// Whether a column's values repeat enough for one to stand for a group of rows.
function repeats(g, c, text) {
  const ws = g.whole, known = (ws.counts ||= new Map());
  if (!known.has(c)) {
    const counts = new Map();
    for (const row of ws.rows.slice(headsOf(g) - ws.firstRow + 1)) { const t = row[c - ws.firstCol]; if (t) counts.set(t, (counts.get(t) || 0) + 1); }
    known.set(c, counts);
  }
  const counts = known.get(c), all = [...counts.values()].reduce((a, b) => a + b, 0);
  return counts.get(text) > 1 && counts.get(text) < all && counts.size <= all * 0.6;
}

function actionsFor(g, r, c) {
  const text = g.textAt(r, c), { sheets } = state.view, acts = [];
  if (g.formulaAt(r, c)) acts.push({ label: 'Where from?', run: () => whereFrom(r, c) });
  if (text && isBelow(g, r) && !sheets.only().some((o) => o.c === c) && repeats(g, c, text)) {
    acts.push({ label: `Only ${inShort(text)}`, run: () => narrowTo(sheets.shown(), [...sheets.only(), { c, text, head: headingOf(g, c) }]) });
  }
  if (isBelow(g, r)) acts.push({ label: 'Read this row', run: () => readRow(r) });
  return acts;
}

// Leaves only the rows with these values. The file isn't changed.
async function narrowTo(i, wanted) {
  const { view } = state, { sheets } = view;
  forgetPicks();
  sheets.narrow(i, wanted);
  await sheets.show(i);
  await sheetDrawn();
  if (view !== state.view) return false;
  viewer.scrollTop = 0;
  drawTags();
  sayPicked();
  if (findOpen()) runFind();
  drawComments();
  return true;
}
function drawTags() {
  const sheets = gridNow() && state.view.sheets, all = sheets ? sheets.only() : [];
  $('sheet-tags').hidden = !all.length;
  $('sheet-tags').replaceChildren(...all.map((o) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: 'Show the other rows again' });
    b.append(Object.assign(document.createElement('small'), { textContent: o.head }), Object.assign(document.createElement('span'), { textContent: o.text }));
    b.insertAdjacentHTML('beforeend', icon('close'));
    b.onclick = () => narrowTo(sheets.shown(), sheets.only().filter((x) => x !== o));
    return b;
  }));
}

function forgetPicks() {
  picks.turn++;
  Object.assign(picks, { from: null, to: null, drag: false });
  if (picks.row !== null) readRow(null);
}
// Another file, sheet or way of showing it: what was picked is gone with it.
function freshPicks() {
  forgetPicks();
  drawTags();
  sayPicked();
}

// ---------- a row at the side ----------

function readRow(r) {
  const g = gridNow(), was = picks.row !== null;
  picks.row = g ? r : null;
  const on = picks.row !== null;
  if (on) {
    if (panel.shown) showPanel(false, true);
    setInfo(false);
    Object.assign(picks, { from: null, to: null });
    const list = $('row-values');
    let title = '';
    list.replaceChildren();
    for (let c = g.firstCol; c <= g.lastCol; c++) {
      const text = g.textAt(r, c);
      if (!title && text && g.numAt(r, c) === null && !g.ws.kinds[r - g.firstRow][c - g.firstCol]) title = text;
      const head = headingOf(g, c);
      if (!text && head === `Column ${g.letterOf(c)}`) continue;
      list.append(Object.assign(document.createElement('dt'), { textContent: head }), Object.assign(document.createElement('dd'), { textContent: text || 'Empty', className: text ? '' : 'none' }));
    }
    $('row-title').textContent = title || `Row ${g.inFile(r) + 1}`;
    $('row-panel').querySelector('.panel-body').scrollTop = 0;
  }
  if (on !== was) putSide($('row-panel'), on, byKey());
  drawPicks();
  if (on) keepRowInView(r);
}
function keepRowInView(r) {
  const box = state.view.sheets.boxOf(gridNow().refAt(r, gridNow().firstCol)), mark = box?.page.querySelector('.lit.row')?.getBoundingClientRect(), port = viewer.getBoundingClientRect();
  if (!mark) return;
  const top = port.top + 70;  // under the headings
  if (mark.top < top) viewer.scrollTop -= top - mark.top;
  else if (mark.bottom > port.bottom - 10) viewer.scrollTop += mark.bottom - port.bottom + 10;
}
$('row-close').onclick = () => readRow(null);

// ---------- the pointer, keys and copying ----------

const cellUnder = (e) => { const g = gridNow(); return g && state.view.sheets.page.contains(e.target) ? g.cellOf(e.target) : null; };
docEl.addEventListener('pointerdown', (e) => {
  const at = e.button === 0 && cellUnder(e);
  if (!at) return;
  if (at.c === null) return readRow(rowOpens(gridNow(), at.r) ? at.r : null);
  if (!docEl.contains(document.activeElement)) document.activeElement.blur();  // the arrow keys are for the cells now, not the file list
  picks.turn++;
  picks.to = at;
  if (!e.shiftKey || !picks.from) picks.from = at;
  picks.drag = true;
  getSelection().removeAllRanges();
  drawPicks();
});
// Dragging picks cells, not the text in them.
docEl.addEventListener('mousedown', (e) => { if (cellUnder(e)) e.preventDefault(); });
docEl.addEventListener('pointerover', (e) => {
  const g = gridNow(), at = g && cellUnder(e);
  if (!g) return;
  const { page } = state.view.sheets;
  page.querySelector('.sheet-head .here')?.classList.remove('here');
  if (at && at.c !== null) page.querySelectorAll('.sheet-head th')[at.c - g.firstCol + 1]?.classList.add('here');
  if (at && at.c === null && rowOpens(g, at.r)) e.target.title = 'Read this row';
  if (picks.drag && at && at.c !== null) { picks.to = at; drawPicks(); }
});
window.addEventListener('pointerup', () => (picks.drag = false));
docEl.addEventListener('dblclick', (e) => {
  const at = cellUnder(e);
  if (at && at.c !== null) actionsFor(gridNow(), at.r, at.c)[0]?.run();
});
docEl.addEventListener('contextmenu', (e) => {
  const at = cellUnder(e), g = gridNow();
  if (!at || at.c === null) return;
  e.preventDefault();
  const box = pickBox(), inIt = box && at.r >= box.r0 && at.r <= box.r1 && at.c >= box.c0 && at.c <= box.c1;
  if (!inIt) { picks.from = picks.to = at; drawPicks(); }
  const acts = inIt && several(box) ? [] : actionsFor(g, at.r, at.c);
  showActs([[...acts, { label: 'Copy', key: 'Ctrl+C', run: () => document.execCommand('copy') }]], e.clientX, e.clientY);
});

// As Excel copies cells: a table where that can be pasted, else with tabs between them.
document.addEventListener('copy', (e) => {
  const g = gridNow(), box = pickBox();
  if (!g || !box || !getSelection().isCollapsed || document.activeElement.matches('input, textarea')) return;
  const rows = [];
  for (let r = box.r0; r <= box.r1; r++) rows.push(Array.from({ length: box.c1 - box.c0 + 1 }, (_, n) => g.textAt(r, box.c0 + n)));
  const plain = (t) => (several(box) && /[\t\n"]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t), safe = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  e.clipboardData.setData('text/plain', rows.map((row) => row.map(plain).join('\t')).join('\r\n'));
  if (several(box)) e.clipboardData.setData('text/html', `<table>${rows.map((row) => `<tr>${row.map((t) => `<td>${safe(t)}</td>`).join('')}</tr>`).join('')}</table>`);
  e.preventDefault();
});

// What an agent is told is picked: { cell, sheet, text }.
function pickedCells() {
  const g = gridNow(), box = pickBox(), { sheets } = state.view || {};
  if (!g || !box) return null;
  const a = g.refAt(box.r0, box.c0), b = g.refAt(box.r1, box.c1), rows = [];
  for (let r = box.r0; r <= box.r1; r++) rows.push(Array.from({ length: box.c1 - box.c0 + 1 }, (_, n) => g.textAt(r, box.c0 + n)).join('\t'));
  return { cell: a === b ? a : `${a}:${b}`, sheet: sheets.names[sheets.shown()], text: rows.join('\n') };
}

// ---------- from cell to cell ----------

// How far a key goes from a cell: the cell it leads to, or null for another key.
function cellFrom(g, { r, c }, e) {
  const here = mergedAt(g, r, c), far = e.ctrlKey || e.metaKey, way = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, e.shiftKey ? -1 : 1], Enter: [e.shiftKey ? -1 : 1, 0] }[e.key];
  const inSheet = (y, x) => y >= g.firstRow && y <= g.lastRow && x >= g.firstCol && x <= g.lastCol, filled = (y, x) => inSheet(y, x) && g.textAt(y, x) !== '';
  if (way) {
    const [dy, dx] = way;
    let y = dy > 0 ? here.r1 + 1 : dy < 0 ? here.r0 - 1 : r, x = dx > 0 ? here.c1 + 1 : dx < 0 ? here.c0 - 1 : c;
    if (!inSheet(y, x)) return { r, c };
    if (far && e.key.startsWith('Arrow')) {
      // Along the filled cells to the last of them, or over empty ones to the next that isn't, as in Excel.
      const along = filled(here.r0, here.c0) && filled(y, x);
      while (inSheet(y + dy, x + dx) && (along ? filled(y + dy, x + dx) : !filled(y, x))) { y += dy; x += dx; }
    }
    return { r: y, c: x };
  }
  if (e.key === 'Home') return { r: far ? g.firstRow : r, c: g.firstCol };
  if (e.key === 'End') {
    let x = g.lastCol;
    while (!far && x > g.firstCol && !filled(r, x)) x--;
    return { r: far ? g.lastRow : r, c: x };
  }
  if (!far && (e.key === 'PageDown' || e.key === 'PageUp')) {
    const port = roomFor(g.lastRow), box = cellRect(g, { r, c }), rows = Math.max(1, Math.floor((port.bottom - port.top) / box.height) - 1);
    return { r: Math.max(g.firstRow, Math.min(g.lastRow, r + (e.key === 'PageDown' ? rows : -rows))), c };
  }
  return null;
}
// Where a cell is in the window.
function cellRect(g, { r, c }) {
  const m = mergedAt(g, r, c), found = state.view.sheets.boxOf(g.refAt(m.r0, m.c0)), [box] = found.rects;
  const el = found.page.getBoundingClientRect(), k = el.width / found.page.offsetWidth;
  return { left: el.left + box.x * k, top: el.top + box.y * k, right: el.left + (box.x + box.w) * k, bottom: el.top + (box.y + box.h) * k, height: box.h * k };
}
// The part of the window where a row shows, which the headings and the rows' numbers lie over.
function roomFor(r) {
  const port = viewer.getBoundingClientRect(), { page } = state.view.sheets, g = gridNow(), head = page.querySelector('.sheet-head').getBoundingClientRect(), held = page.querySelector('.sheet-rows.pinned');
  const over = held && r > g.ws.pinned[1] ? held.getBoundingClientRect().height : 0;
  return { top: port.top + head.height + over, bottom: port.top + viewer.clientHeight, left: port.left + page.querySelector('.sheet-head th').getBoundingClientRect().width, right: port.left + viewer.clientWidth };
}
function keepCellInView() {
  const g = gridNow();
  if (!g || !picks.to) return;
  const { r } = picks.to, room = roomFor(r), box = cellRect(g, picks.to);
  if (r === g.firstRow) viewer.scrollTop = 0;
  else if (box.top < room.top) viewer.scrollTop -= room.top - box.top;
  else if (box.bottom > room.bottom) viewer.scrollTop += Math.min(box.bottom - room.bottom, box.top - room.top);
  if (picks.to.c === g.firstCol) viewer.scrollLeft = 0;
  else if (box.left < room.left) viewer.scrollLeft -= room.left - box.left;
  else if (box.right > room.right) viewer.scrollLeft += Math.min(box.right - room.right, box.left - room.left);
}
// The first cell in view, which the first press of an arrow key picks.
function firstInView(g) {
  const room = roomFor(g.lastRow), at = (viewer.scrollTop || viewer.scrollLeft) && document.elementFromPoint(room.left + 12, room.top + 12);
  const cell = at && state.view.sheets.page.contains(at) && g.cellOf(at);
  return cell && cell.c !== null ? cell : { r: g.firstRow, c: g.firstCol };
}
function goToCell(g, e) {
  const arrow = e.key.startsWith('Arrow'), el = document.activeElement;
  if (e.altKey || !(arrow || picks.to) || el.closest('#sidebar, [role="tablist"], .menu') || (!arrow && el !== document.body && !docEl.contains(el) && el !== viewer)) return false;
  const to = picks.to ? cellFrom(g, picks.to, e) : firstInView(g);
  if (!to) return false;
  picks.turn++;
  const { r0, c0 } = mergedAt(g, to.r, to.c);
  if (picks.to && e.shiftKey && !['Tab', 'Enter'].includes(e.key)) picks.to = to;
  else picks.from = picks.to = { r: r0, c: c0 };
  drawPicks();
  keepCellInView();
  // The rows near it get their real height once they're drawn.
  const { turn } = picks;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (turn === picks.turn) keepCellInView(); }));
  return true;
}

// Returns true for a key it used.
function onSheetKey(e) {
  const g = gridNow();
  if (!g || document.activeElement.matches('input, textarea, select')) return false;
  if ((e.ctrlKey || e.metaKey) && Languages.shortcutKey(e) === 'a') {
    Object.assign(picks, { from: { r: g.firstRow, c: g.firstCol }, to: { r: g.lastRow, c: g.lastCol } });
    drawPicks();
  } else if (picks.row !== null && ['ArrowUp', 'ArrowDown'].includes(e.key) && !e.altKey && !e.ctrlKey) {
    const next = picks.row + (e.key === 'ArrowDown' ? 1 : -1);
    if (next > (headsOf(g) ?? g.firstRow - 1) && next <= g.lastRow) readRow(next);
  } else if (e.key === 'Escape' && !findOpen() && picks.row !== null) readRow(null);
  else if (e.key === 'Escape' && !findOpen() && picks.from) { forgetPicks(); drawPicks(); }
  else if (e.key === 'Escape' && !findOpen() && !panel.shown && state.view.sheets.only().length) narrowTo(state.view.sheets.shown(), state.view.sheets.only().slice(0, -1));
  else if (!goToCell(g, e)) return false;
  e.preventDefault();
  return true;
}

// ---------- where a number comes from ----------

const VERBS = { SUM: 'Adds up ', AVERAGE: 'The average of ', COUNT: 'Counts ', COUNTA: 'Counts ', MIN: 'The smallest of ', MAX: 'The largest of ', MEDIAN: 'The middle of ' };
const SIGNS = [[/^>=/, 'is at least '], [/^<=/, 'is at most '], [/^<>/, 'isn\'t '], [/^>/, 'is over '], [/^</, 'is under '], [/^=?/, 'is ']];
const refsIn = (node) => [...(node.from ? [node] : []), ...(node.args || []).flatMap(refsIn)];

// What a formula reads, and how to say it: { parts, refs, main, where: [{ ref, sign, text }] }. Null where only
// the formula itself says it.
async function explain(tree, here) {
  const sheetFor = async (ref) => (ref.sheet ? await state.view.sheets.sheetOf(ref.sheet) : here);
  const letters = (c) => { let s = ''; for (let n = c + 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  const name = ({ c, r }) => letters(c) + (r === null ? '' : r + 1);
  // A column goes by its heading, anything else by its address.
  const say = async (ref, withSheet = true) => {
    const ws = await sheetFor(ref), to = ref.to || ref.from, one = ref.from.c === to.c;
    const head = ws?.pinned && one && (ref.from.r === null || to.r - ref.from.r > 1) && ref.sheet ? ws.rows[ws.pinned[1] - ws.firstRow]?.[ref.from.c - ws.firstCol]?.trim() : '';
    return [{ b: head || (ref.to ? `${name(ref.from)} to ${name(to)}` : name(ref.from)) }, ...(ref.sheet && withSheet ? [' in ', { b: ref.sheet }] : [])];
  };
  const wanted = async (node) => {
    if (node.value !== undefined) return String(node.value);
    if (!node.from || node.to) return null;
    const ws = await sheetFor(node);
    return ws?.rows[node.from.r - ws.firstRow]?.[node.from.c - ws.firstCol] ?? null;
  };
  if (tree.from && !tree.to) return { parts: ['Same as ', ...await say(tree)], refs: [tree], main: tree, where: [] };
  const { call, args = [] } = tree;
  if (VERBS[call] && args.length && args.every((a) => a.from)) {
    const said = await Promise.all(args.map((a) => say(a)));
    return { parts: [VERBS[call], ...said.flatMap((s, i) => (i ? [i === said.length - 1 ? ' and ' : ', ', ...s] : s))], refs: args, main: args[0], where: [] };
  }
  const [, verb, many] = /^(SUM|COUNT|AVERAGE)IF(S?)$/.exec(call || '') || [];
  if (!verb) return null;
  const main = verb === 'COUNT' ? null : many ? args[0] : args[2] || args[0], tests = verb !== 'COUNT' && many ? args.slice(1) : many ? args : args.slice(0, 2);
  const where = [];
  for (let i = 0; i + 1 < tests.length; i += 2) {
    const text = await wanted(tests[i + 1]);
    if (!tests[i].from || text === null) return null;
    const [sign, says] = SIGNS.find(([re]) => re.test(text));
    where.push({ ref: tests[i], says, text: text.replace(sign, '') });
  }
  if (!where.length || (main && !main.from)) return null;
  const on = main || where[0].ref, parts = main ? [VERBS[verb], ...await say(on)] : ['Counts the rows', ...(on.sheet ? [' in ', { b: on.sheet }] : [])];
  for (const [i, w] of where.entries()) parts.push(i ? ' and ' : ' where ', ...await say(w.ref, false), ' ' + w.says, { b: w.text || 'empty' });
  return { parts, refs: [on, ...where.map((w) => w.ref)], main: on, where };
}

// The cells of a reference as rows and columns of a sheet as it shows, or null if none do.
function litFor(g, ref) {
  const to = ref.to || ref.from, a = ref.from.r ?? 0, b = to.r ?? Infinity;
  const c0 = Math.max(g.firstCol, ref.from.c), c1 = Math.min(g.lastCol, to.c);
  let r0 = -1, r1 = -1;
  for (let r = g.firstRow; r <= g.lastRow; r++) if (g.inFile(r) >= a && g.inFile(r) <= b && (ref.from.r !== null || rowOpens(g, r))) { if (r0 < 0) r0 = r; r1 = r; }
  return r0 < 0 || c0 > c1 ? null : { r0, r1, c0, c1, look: 'source' };
}

async function whereFrom(r, c) {
  const g = gridNow(), { view } = state, { sheets } = view, formula = g.formulaAt(r, c);
  picks.from = picks.to = { r, c };
  const mine = ++picks.turn, still = () => mine === picks.turn && view === state.view;
  let tree = null;
  try { tree = (await import('./sheet-formulas.mjs')).parse(formula); } catch { /* it has something this can't read */ }
  const told = tree && await explain(tree, g.whole).catch(() => null);
  if (!still()) return;
  const refs = told?.refs || (tree ? refsIn(tree) : []), here = sheets.names[sheets.shown()].toLowerCase();
  const isHere = (ref) => !ref.sheet || ref.sheet.toLowerCase() === here;
  const shownHere = told?.where.length ? [told.main].filter(isHere) : refs.filter(isHere);
  drawPicks(shownHere.map((ref) => litFor(g, ref)).filter(Boolean));
  const away = (told?.main && (told.where.length || !isHere(told.main)) && told.main) || refs.find((ref) => !isHere(ref));
  sayInBar(...(told ? told.parts : ['= ' + (formula.length > 160 ? formula.slice(0, 160) + '…' : formula)]), ...(away ? ['  ', { label: 'Show them', run: () => showSource(away, told?.where || []) }] : []));
}

// Goes to the cells a formula reads, with only the rows it counts where that can be done.
async function showSource(ref, where) {
  const { view } = state, { sheets } = view, i = ref.sheet ? sheets.names.findIndex((n) => n.toLowerCase() === ref.sheet.toLowerCase()) : sheets.shown();
  const ws = i < 0 ? null : await sheets.sheetOf(sheets.names[i]);
  if (!ws) return toast('That sheet isn\'t in this file.');
  const wanted = where.flatMap((w) => {
    if (!ws.pinned || w.says !== 'is ' || /[*?]/.test(w.text)) return [];
    const text = ws.rows.slice(ws.pinned[1] - ws.firstRow + 1).map((row) => row[w.ref.from.c - ws.firstCol]).find((t) => t?.toLowerCase() === w.text.toLowerCase());  // as it's written there
    return text ? [{ c: w.ref.from.c, text, anyCase: true, head: ws.rows[ws.pinned[1] - ws.firstRow][w.ref.from.c - ws.firstCol].trim() }] : [];
  });
  if (!(await narrowTo(i, wanted))) return;
  const g = gridNow(), box = g && litFor(g, ref);
  if (!box) return;
  drawPicks([box]);
  const { r0, r1, c0, c1 } = box;
  sayInBar(...(several(box) ? totals(g, { r0: Math.max(r0, (headsOf(g) ?? -1) + 1), r1, c0, c1 }) : [{ b: g.textAt(r0, c0) }]));
  const mark = sheets.page.querySelector('.lit.source')?.getBoundingClientRect(), port = viewer.getBoundingClientRect();
  if (mark && (mark.top > port.bottom - 60 || mark.top < port.top)) viewer.scrollTop += mark.top - port.top - port.height / 3;
}
