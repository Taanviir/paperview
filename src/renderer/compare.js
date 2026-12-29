// Compare (Ctrl+D): another file beside the open one, scrolling and zooming with it, with
// the words that differ marked. The older file goes on the left, so what's marked there
// was removed and what's marked on the right was added.

// { path, cleanup, hunks, index }. mark() marks the words that differ, and lit holds their highlights.
// books: both workbooks, and changed, the names of their sheets that differ. before: true beside the file
// as it was before a change. version: the id of the one shown from the history.
let compare = null;
// The comparison asked for last. Files take a while to read and draw, and one that's done after
// another was asked for, or after it was ended, is dropped.
let comparing = null;

function pickCompare() {
  if (!state.path) return toast('Open a file first, then compare it with another.');
  if (state.view?.changes) return;
  if (['media', 'archive'].includes(state.kind)) return toast('This kind of file can\'t be compared.');
  if (edit.files.get(state.path)?.dirty) return toast('Save your changes first, then compare.', 4000);
  window.api.showPicker(state.path, 'compare');
}

async function compareWith(other) {
  if (!state.path || other === state.path) return;
  if (notSaved()) return saveFirst();
  const kind = kindOf(other);
  if (['media', 'archive'].includes(kind)) return toast('This kind of file can\'t be compared.');
  endPresent();
  // Alone, and as last saved.
  if ((compare || editActive()) && !(await openPath(state.path, true))) return;
  const seq = openSeq, mine = (comparing = {});
  let bytes;
  try {
    bytes = await busy(window.api.readFile(other));
  } catch (e) {
    return toast('Could not read the file: ' + plainError(e), 4000);
  }
  const near = samePath(dirName(state.path), dirName(other));  // then the folder says nothing
  const heads = [state.path, other].map((p) => (near ? '' : baseName(dirName(p)) + ' › ') + baseName(p));
  const first = await olderFirst(state.path, other);
  if (seq === openSeq && mine === comparing && !(await putBeside(other, bytes, heads, first, mine))) toast(openFailed(kind)[0] + '.', 5000);
}

// A picture or document with what it was before it changed.
async function showBefore(path) {
  const seq = openSeq, mine = (comparing = {});
  const bytes = await busy(beforeOf(path)).catch(console.error);
  if (!bytes || seq !== openSeq || mine !== comparing || editActive()) return;
  if (await putBeside(path, bytes, ['Now', 'Before'], false, mine) && mine === comparing && compare) compare.before = true;
}

// Draws another file, or another version, beside the open one. False if it can't be drawn.
async function putBeside(other, bytes, heads, openFirst, job) {
  const seq = openSeq;
  const kind = kindOf(other);
  const host = document.createElement('div');
  host.className = 'stage';
  docEl.append(host);
  let r;
  try {
    r = await busy(RENDERERS[kind](bytes, host, other, 0));
  } catch (e) {
    host.remove();
    if (e.name === 'PasswordException') {
      toast(`"${baseName(other)}" needs a password. Open it by itself first.`, 5000);
      return true;
    }
    console.error(e);
    return false;
  }
  const cleanup = r?.cleanup;
  if (seq !== openSeq || job !== comparing) { host.remove(); cleanup?.(); return true; }
  host.classList.remove('stage');

  const column = (content, path, title, other) => {
    const col = document.createElement('div');
    col.className = 'pv-column' + (other ? ' pv-other' : '');
    const head = document.createElement('div');
    head.className = 'pv-column-head';
    head.textContent = title;
    head.title = path;
    col.append(head, content);
    return col;
  };
  const wrap = document.createElement('div');
  wrap.className = 'pv-compare';
  const cols = [column(docEl.firstElementChild, state.path, heads[0]), column(host, other, heads[1], true)];
  wrap.append(...(openFirst ? cols : cols.reverse()));
  docEl.replaceChildren(wrap);
  const mine = (compare = { path: other, cleanup, hunks: [], index: -1 });
  // A PDF has text to compare only where its text layer is made; make all of it.
  mine.mark = () => Promise.all([state.view?.ensureText?.(), r?.ensureText?.()]).then(() => {
    if (compare !== mine) return;
    markChanges(wrap);
    updatePageIndicator();
  });
  // Text that gets its colours later is in new nodes then, which have no marks.
  const markAgain = async () => {
    const { hunks, index } = mine;
    if (compare !== mine || !hunks.some((h) => [...h.del, ...h.ins].some((w) => !w.node.isConnected))) return;
    await mine.mark();
    if (compare !== mine || index < 0 || !mine.hunks[index]) return;
    mine.index = index;
    showChange();
  };
  const books = [state.view?.sheets, r?.sheets];
  if (books.every(Boolean)) {
    mine.books = books;
    await sameSheets(mine);
  }
  if (compare !== mine) return true;
  document.body.classList.add('comparing');
  updateTools();
  syncEditor();
  fit();

  mine.mark();
  Promise.all([state.view?.notes?.ready, r?.notes?.ready]).then(markAgain);
  return true;
}

// Two workbooks show the same sheet, starting with the first that differs.
async function sameSheets(mine) {
  const [a, b] = mine.books, [x, y] = await Promise.all(mine.books.map((book) => book.texts().catch(() => [])));
  if (compare !== mine) return;
  mine.changed = new Set([...a.names, ...b.names].filter((name) => x[a.names.indexOf(name)] !== y[b.names.indexOf(name)]));
  const first = [...a.names, ...b.names].find((name) => mine.changed.has(name)) || a.names[a.shown()];
  await Promise.all(mine.books.map((book) => book.show(book.names.indexOf(first))));
  await sheetDrawn();
  checkRest(mine).catch(console.error);
}

// A long sheet shows only its start. The rows below that are compared too, and mine.rest says of each such sheet
// how many rows show and, once it's known, how many differ below them, and which is the first.
async function checkRest(mine) {
  const [a, b] = mine.books;
  mine.rest = new Map();
  for (const name of a.names.filter((n) => b.names.includes(n))) {
    const [i, j] = mine.books.map((book) => book.names.indexOf(name)), [x, y] = await Promise.all([a.sheet(i), b.sheet(j)]);
    if (compare !== mine) return;
    if (!x?.cut && !y?.cut) continue;
    const said = { checking: true, shown: Math.min(...[x, y].filter((ws) => ws?.cut).map((ws) => ws.rows.length)) };
    mine.rest.set(name, said);
    sayChange();
    const [p, q] = await Promise.all([a.allRows(i), b.allRows(j)]).catch(() => []);
    if (compare !== mine) return;
    said.checking = false;
    if (!p || !q) { sayChange(); continue; }
    const { removed, added } = Diff.diff(p, q), below = [removed.filter((r) => r > (x?.lastRow ?? -1)), added.filter((r) => r > (y?.lastRow ?? -1))];
    Object.assign(said, { differ: Math.max(...below.map((l) => l.length)), first: Math.min(...below.map(([r = Infinity]) => r)) + 1 });
    if (said.differ) mine.changed.add(name);
    drawSheetBar();
    sayChange();
  }
}

// Whether a is the older of the two. Folder and file names say it best (before and after,
// old and new, v1 and v2); generated files are often written in any order, so the time
// they were saved only breaks a tie. What both paths have, such as a folder, says nothing.
const AGE = [/\b(before|old|orig(inal)?|previous|prev|draft|base(line)?)\b/i, /\b(after|new|latest|final|current|updated?)\b/i];
async function olderFirst(a, b) {
  const [p, q] = [a, b].map((path) => path.split(/[\\/_. -]+/));
  const own = [p.filter((w) => !q.includes(w)), q.filter((w) => !p.includes(w))].map((words) => words.join(' '));
  const [x, y] = own.map((words) => AGE.findIndex((re) => re.test(words)));
  if (x >= 0 && y >= 0 && x !== y) return x < y;
  const v = own.map((words) => Number(/\bv(\d+)\b/i.exec(words)?.[1]));
  if (v.every(Number.isFinite) && v[0] !== v[1]) return v[0] < v[1];
  const [ta, tb] = await Promise.all([a, b].map((p) => window.api.fileInfo(p).then((i) => i.modified, () => 0)));
  return ta <= tb;
}

// Not all at once as arguments: a hundred thousand of them are more than a call takes.
function highlightOf(ranges) {
  const lit = new Highlight();
  for (const r of ranges) lit.add(r);
  return lit;
}

const WITHOUT_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
// The words of a column, each with where it is in the page.
function wordsOf(col) {
  const out = [];
  const walker = document.createTreeWalker(col, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement.closest('.pv-column-head, .stamp, .sheet-empty, .pv-sheet th, style, script') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    for (const m of n.data.matchAll(/\S+/g)) {
      // A sentence in Chinese has no spaces, and would count as one word.
      let at = m.index;
      for (const word of WITHOUT_SPACES.test(m[0]) ? Diff.words(m[0]) : [m[0]]) { out.push({ word, node: n, start: at, end: at + word.length }); at += word.length; }
    }
  }
  return out;
}

function markChanges(wrap) {
  const [left, right] = [...wrap.children].map(wordsOf);
  const { removed, added } = Diff.diff(left.map((w) => w.word), right.map((w) => w.word));
  const gone = new Set(removed), fresh = new Set(added);
  // Changes in reading order: each a run of removed words, added words, or both.
  const hunks = [];
  let i = 0, j = 0;
  while (i < left.length || j < right.length) {
    if (!gone.has(i) && !fresh.has(j)) { i++; j++; continue; }
    const hunk = { del: [], ins: [] };
    while (gone.has(i)) hunk.del.push(left[i++]);
    while (fresh.has(j)) hunk.ins.push(right[j++]);
    hunks.push(hunk);
  }
  const range = (w) => {
    const r = new Range();
    r.setStart(w.node, w.start);
    r.setEnd(w.node, w.end);
    return r;
  };
  for (const h of hunks) {
    h.delRanges = h.del.map(range);
    h.insRanges = h.ins.map(range);
  }
  compare.lit = { 'diff-del': highlightOf(hunks.flatMap((h) => h.delRanges)), 'diff-ins': highlightOf(hunks.flatMap((h) => h.insRanges)) };
  for (const [name, lit] of Object.entries(compare.lit)) CSS.highlights.set(name, lit);
  compare.hunks = hunks;
  compare.index = -1;
  compare.marked = true;
  drawTheBar();
}

// The change gone to last stands out. Returns where it starts.
function showChange() {
  const { hunks, index } = compare, ranges = [...hunks[index].delRanges, ...hunks[index].insRanges];
  CSS.highlights.set('diff-current', highlightOf(ranges));
  sayChange();
  return ranges[0];
}

// The changes there are to step through: words of a comparison once they're marked, else rows of a text's changes.
const changesHere = () => (showing() === 'comparison' ? (compare.marked ? compare.hunks : null) : showing() === 'changes' ? state.view.steps : null);
// Where those changes are, if it isn't all of the text.
function whereSaid(changes) {
  const rest = compare?.rest?.get(compare.books.map((b) => b.names[b.shown()]).find(Boolean));
  if (!rest || rest.differ === 0) return changes ? '' : ' in the text';
  const others = rest.differ - 1;
  return ` in the first ${rest.shown.toLocaleString()} rows.${rest.differ ? ` Row ${rest.first.toLocaleString()}${others ? ` and ${others.toLocaleString()} more` : ''} below ${others ? 'differ' : 'differs'}.` : rest.checking ? ' Checking the rest…' : ' The rest isn\'t compared.'}`;
}
function sayChange() {
  const all = changesHere(), at = (compare || state.view)?.index ?? -1;
  // Empty until it's known, or the last comparison's would show.
  $('compare-count').textContent = !all ? '' : at >= 0 ? `${at + 1} of ${all.length.toLocaleString()}` : (!all.length ? 'No changes' : all.length === 1 ? '1 change' : `${all.length.toLocaleString()} changes`) + whereSaid(all.length);
  $('compare-prev').disabled = $('compare-next').disabled = !all?.length;
}

function stepChange(delta) {
  const all = changesHere(), on = compare || state.view, was = on?.index ?? -1;
  if (!all?.length) return;
  on.index = was < 0 && delta < 0 ? all.length - 1 : (was + delta + all.length) % all.length;
  if (!compare) {
    for (const row of all[was] || []) row.classList.remove('here');
    for (const row of all[on.index]) row.classList.add('here');
    sayChange();
  }
  const box = (compare ? showChange() : all[on.index][0]).getBoundingClientRect();
  const view = viewer.getBoundingClientRect();
  viewer.scrollTop += box.top - view.top - view.height / 3;
}

// Lets go of the comparison. The caller draws the open file again.
function endCompare() {
  comparing = null;
  if (!compare) return;
  const { cleanup, lit = {} } = compare;
  cleanup?.();
  compare = null;
  // The next file may have marked its own by now.
  for (const name in lit) if (CSS.highlights.get(name) === lit[name]) CSS.highlights.delete(name);
  CSS.highlights.delete('diff-current');
  document.body.classList.remove('comparing');
  updateTools();
}

async function closeCompare() {
  if (!compare) return;
  if (compare.before) flipDiff(state.path);
  endCompare();
  // Gone from the disk, it stays as it was drawn.
  if (await openPath(state.path, true) === false) docEl.replaceChildren(docEl.querySelector('.pv-column:not(.pv-other)').lastElementChild);
  fit();
}

window.api.onComparePath(compareWith);
$('compare-prev').onclick = () => stepChange(-1);
$('compare-next').onclick = () => stepChange(1);
$('btn-compare').onclick = pickCompare;
