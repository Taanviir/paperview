// Moving files and folders: dragged onto a folder, cut and pasted (Ctrl+X, Ctrl+V), or sent
// with "Move to…". Ctrl+Z puts them back.

const moving = { cut: new Set(), dragged: [], waiting: [], undo: [] };

// Where a path is after a move: itself, the moved thing, or something inside it.
const movedPath = (p, from, to) => (p === from ? to : p?.startsWith(from + SEP) ? to + p.slice(from.length) : p);

// Whether a path is one of these or inside one.
const isAmong = (p, paths) => Boolean(p) && paths.some((from) => movedPath(p, from, '') !== p);

// Before files are moved, renamed or deleted: nothing unsaved in them, and the editor done with
// them. False if there is something to save first.
async function letGoOf(paths) {
  if (isAmong(state.path, paths) && notSaved()) return void toast('Save or remove the items on the open file first.', 4000);
  for (const [p, f] of edit.files) if (isAmong(p, paths) && f.dirty) return void toast(`Save your changes to "${baseName(p)}" first.`, 4000);
  for (const p of [...edit.files.keys()]) if (isAmong(p, paths)) await endEditing(p);
  return true;
}

async function moveFiles(paths, dir, undoing = false) {
  paths = [...paths].filter((p) => dirName(p) !== dir && trimSep(dirName(p)) !== trimSep(dir));
  if (!paths.length) return;
  if (!(await letGoOf(paths))) return;
  const results = await busy(window.api.moveFiles(paths, dir)).catch((e) => [{ error: plainError(e) }]);
  const done = results.filter((r) => r.to);
  const failed = results.filter((r) => r.error);
  const open = state.path;
  for (const { from, to } of done) followMove(from, to);
  moving.cut.clear();
  cards.picked.clear();
  tree.picked.clear();
  if (done.length) {
    if (!undoing) moving.undo.push(done);
    cards.listing = null;
    if (state.listing === 'top') readRest(state.root);  // it may have read them where they were
    if (open && done.some((r) => movedPath(open, r.from, r.to) !== open)) {
      await openPath(done.reduce((p, r) => movedPath(p, r.from, r.to), open), true);
    }
  }
  renderList();
  drawPath();
  if (browsing()) redrawCards();
  const what = done.length === 1 ? `"${baseName(done[0].to)}"` : `${done.length} items`;
  const said = !done.length ? '' : undoing ? `Moved ${what} back.` : `Moved ${what} to "${baseName(trimSep(dir)) || dir}". Ctrl+Z undoes it.`;
  const wrong = failed.length ? failed[0].error + (failed.length > 1 ? ` ${failed.length - 1} more stayed too.` : '') : '';
  toast([said, wrong].filter(Boolean).join(' '), wrong ? 7000 : 4000);
}

// What Paperview remembers about a file goes with it.
function followMove(from, to) {
  const map = (p) => movedPath(p, from, to);
  history_.stack = history_.stack.map((v) => (typeof v === 'string' ? map(v) : v));
  history_.roots = new Map([...history_.roots].map(([p, root]) => [map(p), map(root)]));
  const all = places();
  for (const p of Object.keys(all)) if (map(p) !== p) { all[map(p)] = all[p]; delete all[p]; }
  localStorage.setItem(PLACES, JSON.stringify(all));
  if (pins.list.some((p) => map(p) !== p)) setPins(pins.list.map(map));
  const h = hiddenFolders();
  if (h.paths.some((p) => map(p) !== p)) saveHidden({ ...h, paths: h.paths.map(map) });
  const files = [];
  let changed = false;
  for (const f of state.files) {
    const now = map(f);
    if (now === f) { files.push(f); continue; }
    changed = true;
    if (f in state.times) state.times[now] = state.times[f];
    if (state.root ? isInside(now, state.root) && !isLeftOut(now) : dirName(now) === listDir()) files.push(now);
  }
  // Moved in from outside the opened folder. What's in a folder is found on the next reading.
  if (!changed && state.root && isInside(to, state.root) && !isLeftOut(to)) {
    changed = true;
    readRest(state.root);
  }
  if (changed) state.files = files;
  // Its folders stay open or folded.
  if (state.root && isInside(from, state.root) && isInside(to, state.root)) {
    const key = (p) => p.slice(listRoot().length + 1).replaceAll('\\', '/');
    const [a, b] = [key(from), key(to)];
    state.collapsed = new Set([...state.collapsed].map((k) => (k === a || k.startsWith(a + '/') ? b + k.slice(a.length) : k)));
  }
}

// ---------- deleting ----------

async function deleteFiles(paths = movable()) {
  if (!paths.length || !(await letGoOf(paths))) return;
  const at = tree.focus, inList = $('doc-list').contains(document.activeElement);
  const results = await busy(window.api.deleteFiles(paths)).catch((e) => [{ error: plainError(e) }]);
  if (!results) return;
  const done = results.filter((r) => !r.error).map((r) => r.path);
  const failed = results.filter((r) => r.error);
  if (done.length) {
    const open = isAmong(state.path, done);
    state.files = state.files.filter((f) => !isAmong(f, done));
    cards.listing = null;
    cards.picked.clear();
    pickRows([]);
    if (pins.list.some((p) => isAmong(p, done))) setPins(pins.list.filter((p) => !isAmong(p, done)));
    if (open) closeFile();
    if (browsing() && isAmong(cards.dir, done)) showFolder(state.root || dirName(done[0]));
    renderList();
    if (inList && tree.rows.length) focusRow(Math.min(at, tree.rows.length - 1));
    else if (browsing()) redrawCards();
    followChanges(true);
  }
  const what = done.length === 1 ? `"${baseName(done[0])}"` : `${done.length} items`;
  const said = !done.length ? '' : results.some((r) => r.bin) ? `Moved ${what} to the ${onLinux ? 'Trash' : 'Recycle Bin'}.` : `Deleted ${what}.`;
  toast([said, failed[0]?.error, failed.length > 1 && `${failed.length - 1} more stayed too.`].filter(Boolean).join(' '), failed.length ? 7000 : 3000);
}

async function undoMove() {
  const last = moving.undo.pop();
  if (!last) return toast('Nothing to undo.', 1500);
  const homes = new Map();
  for (const { from, to } of last) homes.set(dirName(from), [...(homes.get(dirName(from)) || []), to]);
  for (const [dir, paths] of homes) await moveFiles(paths, dir, true);
}

// ---------- cut, paste, Move to ----------

// What the keyboard is on: the picked cards, else the card or row with the focus.
function movable() {
  const card = document.activeElement.closest?.('.card');
  if (browsing() && document.activeElement.closest('#folder-view, #cards-head')) {
    if (cards.picked.size) return [...cards.picked];
    const it = card && cards.items[card.dataset.index];
    return it ? [it.path] : [];
  }
  const r = $('doc-list').contains(document.activeElement) ? tree.rows[tree.focus] : null;
  if (r && tree.picked.size) return [...tree.picked];
  return r && !isDeleted(r.path) ? [pathOf(r)] : [];
}

function cut(paths = movable()) {
  if (!paths.length) return;
  moving.cut = new Set(paths);
  markCut();
  toast(`${paths.length === 1 ? `"${baseName(paths[0])}"` : `${paths.length} items`} cut. Go to a folder and press Ctrl+V.`, 4000);
}

function markCut() {
  for (const el of document.querySelectorAll('#cards-grid .card, #doc-list li')) el.classList.toggle('cut', moving.cut.has(el.dataset.drag));
}

function paste() {
  if (!moving.cut.size) return toast('Nothing is cut. Select a file and press Ctrl+X first.', 3000);
  const r = $('doc-list').contains(document.activeElement) ? tree.rows[tree.focus] : null;
  moveFiles(moving.cut, r?.folder ? folderPath(r.key) : r ? dirName(r.path) : cards.dir);
}

// Picks the folder in the Open panel, which can reach any.
function moveTo(paths = movable()) {
  if (!paths.length) return;
  moving.waiting = paths;
  window.api.showPicker(dirName(paths[0]), 'move', paths.length);
}
window.api.onMoveTo((dir) => moveFiles(moving.waiting.splice(0), dir));

// ---------- dragging ----------

// Starts a real drag, so files can also be dropped into an email, a chat or Explorer.
function dragOut(e) {
  const p = e.target.closest('[draggable="true"]')?.dataset.drag;
  if (!p) return;
  e.preventDefault();
  moving.dragged = pickedWith(p);
  window.api.startDrag(moving.dragged);
}

// The folder under the pointer: a folder's card or row, a part of the path, or the space
// around the cards.
function folderUnder(el) {
  const at = el.closest?.('[data-folder]');
  if (at) return at.dataset.folder;
  return el.closest?.('#folder-view') ? cards.dir : null;
}

const dragsFiles = (e) => e.dataTransfer.types.includes('Files');
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  const on = moving.dragged.length && dragsFiles(e) ? e.target.closest?.('[data-folder]') : null;
  const old = document.querySelector('.drop-on');
  if (old !== on) { old?.classList.remove('drop-on'); on?.classList.add('drop-on'); }
  document.body.classList.toggle('dragging', !moving.dragged.length);
});
document.addEventListener('dragleave', (e) => {
  if (e.relatedTarget) return;
  document.body.classList.remove('dragging');
  document.querySelector('.drop-on')?.classList.remove('drop-on');
});
document.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  document.querySelector('.drop-on')?.classList.remove('drop-on');
  const ours = new Set(moving.dragged.splice(0));
  const paths = [...e.dataTransfer.files].map((f) => window.api.pathForFile(f)).filter(Boolean);
  if (!paths.length || dropOnPages(e, paths)) return;
  if (!paths.every((p) => ours.has(p))) return openAny(paths[0]);
  const dir = folderUnder(e.target);
  if (dir && !ours.has(dir)) moveFiles(paths, dir);
});
// A drag that ended outside the window tells nobody; the next press of the mouse does.
document.addEventListener('pointerdown', () => (moving.dragged = []), true);
