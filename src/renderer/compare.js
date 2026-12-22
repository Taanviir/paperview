// Compare (Ctrl+D): another file beside the open one, scrolling and zooming with it, with
// the words that differ marked. The older file goes on the left, so what's marked there
// was removed and what's marked on the right was added.

let compare = null;  // { path, cleanup, hunks, index }

function pickCompare() {
  if (!state.path) return toast('Open a file first, then compare it with another.');
  if (state.kind === 'media') return toast('Videos and music can\'t be compared.');
  if (edit.files.get(state.path)?.dirty) return toast('Save your changes first, then compare.', 4000);
  window.api.showPicker(state.path, 'compare');
}

async function compareWith(other) {
  if (!state.path || other === state.path) return;
  if (state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  const kind = kindOf(other);
  if (kind === 'media') return toast('Videos and music can\'t be compared.');
  endCompare();
  if (editActive()) await openPath(state.path, true);  // as last saved
  const seq = openSeq;
  let bytes;
  try {
    bytes = await busy(window.api.readFile(other));
  } catch (e) {
    return toast('Could not read the file: ' + e.message, 4000);
  }
  const host = document.createElement('div');
  host.className = 'stage';
  docEl.append(host);
  let r;
  try {
    r = await busy(RENDERERS[kind](bytes, host, other, 0));
  } catch (e) {
    console.error(e);
    host.remove();
    return toast(OPEN_FAILED[kind], 5000);
  }
  const cleanup = typeof r === 'function' ? r : r?.cleanup;
  if (seq !== openSeq) { host.remove(); return cleanup?.(); }
  host.classList.remove('stage');

  const column = (content, path, other) => {
    const col = document.createElement('div');
    col.className = 'pv-column' + (other ? ' pv-other' : '');
    const head = document.createElement('div');
    head.className = 'pv-column-head';
    head.textContent = baseName(dirName(path)) + ' / ' + baseName(path);
    head.title = path;
    col.append(head, content);
    return col;
  };
  const wrap = document.createElement('div');
  wrap.className = 'pv-compare';
  const cols = [column(docEl.firstElementChild, state.path), column(host, other, true)];
  wrap.append(...((await olderFirst(state.path, other)) ? cols : cols.reverse()));
  docEl.replaceChildren(wrap);
  compare = { path: other, cleanup, hunks: [], index: -1 };
  document.body.classList.add('comparing');
  updateTools();
  syncEditor();
  fit();

  // A PDF has text to compare only where its text layer is made; make all of it.
  await Promise.all([state.view?.ensureText?.(), r?.ensureText?.()]);
  if (compare?.path !== other) return;
  markChanges(wrap);
  updatePageIndicator();
}

// Whether a is the older of the two. Folder and file names say it best (before and after,
// old and new, v1 and v2); generated files are often written in any order, so the time
// they were saved only breaks a tie.
const AGE = [/\b(before|old|orig(inal)?|previous|prev|draft|base(line)?)\b/i, /\b(after|new|latest|final|current|updated?)\b/i];
async function olderFirst(a, b) {
  const age = (p) => AGE.findIndex((re) => re.test(p.replace(/[\\/_.-]/g, ' ')));
  const [x, y] = [age(a), age(b)];
  if (x >= 0 && y >= 0 && x !== y) return x < y;
  const v = [a, b].map((p) => Number(/\bv(\d+)\b/i.exec(p.replace(/[\\/_.-]/g, ' '))?.[1]));
  if (v.every(Number.isFinite) && v[0] !== v[1]) return v[0] < v[1];
  const [ta, tb] = await Promise.all([a, b].map((p) => window.api.fileInfo(p).then((i) => i.modified, () => 0)));
  return ta <= tb;
}

// The words of a column, each with where it is in the page.
function wordsOf(col) {
  const out = [];
  const walker = document.createTreeWalker(col, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement.closest('.pv-column-head, .stamp, style, script') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    for (const m of n.data.matchAll(/\S+/g)) out.push({ word: m[0], node: n, start: m.index, end: m.index + m[0].length });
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
  CSS.highlights.set('diff-del', new Highlight(...hunks.flatMap((h) => h.delRanges)));
  CSS.highlights.set('diff-ins', new Highlight(...hunks.flatMap((h) => h.insRanges)));
  compare.hunks = hunks;
  compare.index = -1;
  $('compare-count').textContent = !hunks.length ? 'No changes in the text' : hunks.length === 1 ? '1 change' : `${hunks.length.toLocaleString()} changes`;
  $('compare-bar').hidden = false;
}

function stepChange(delta) {
  const hunks = compare?.hunks;
  if (!hunks?.length) return;
  compare.index = (compare.index + delta + hunks.length) % hunks.length;
  const h = hunks[compare.index];
  const ranges = [...h.delRanges, ...h.insRanges];
  CSS.highlights.set('diff-current', new Highlight(...ranges));
  $('compare-count').textContent = `${compare.index + 1} of ${hunks.length}`;
  const box = ranges[0].getBoundingClientRect();
  const view = viewer.getBoundingClientRect();
  viewer.scrollTop += box.top - view.top - view.height / 3;
}

// Back to the open file alone, without drawing it again.
function endCompare() {
  if (!compare) return;
  compare.cleanup?.();
  compare = null;
  for (const name of ['diff-del', 'diff-ins', 'diff-current']) CSS.highlights.delete(name);
  $('compare-bar').hidden = true;
  document.body.classList.remove('comparing');
  updateTools();
}

async function closeCompare() {
  if (!compare) return;
  endCompare();
  await openPath(state.path, true);
  fit();
}

window.api.onComparePath(compareWith);
$('compare-prev').onclick = () => stepChange(-1);
$('compare-next').onclick = () => stepChange(1);
$('compare-close').onclick = closeCompare;
$('btn-compare').onclick = pickCompare;
