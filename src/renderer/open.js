// Opening a file: reading it, drawing it off to the side, then swapping it in.

// Each open, folder listing and close bumps these, so a slow open or listing that
// finishes after a newer one is dropped instead of replacing it.
let openSeq = 0;
let listSeq = 0;

// reload: the open file changed on disk; draw it again where the user was looking.
// rotation: a turn belongs to the file it was made on, so another file opens unturned.
// Returns true once it shows, or says why it can't be, false if there's nothing to show, and nothing if the user kept
// the current file or a newer open took over.
async function openPath(path, reload = false, rotation = path === state.path ? state.rotation : 0) {
  if (!path || (notSaved() && !(await confirmDiscard()))) return;
  let kind = kindOf(path);
  const seq = ++openSeq;
  const discarded = new Set(state.stamps), edits = pageTools.undo.length, filled = fieldsChanged();
  const change = kindOfChange(path), diff = change === 'deleted' || wantsDiff(path);
  let bytes, ready;
  if (kind === 'sheet') readySheets();
  try {
    ready = reload || rotation || diff ? null : await busy(takeAhead(path));
    bytes = ready?.bytes || await busy(change === 'deleted' ? beforeOf(path) : window.api.readFile(path));
  } catch (e) {
    if (seq !== openSeq) return;
    if (/ENOENT|no such file/i.test(e.message)) toast(`"${baseName(path)}" was moved or deleted.`, 5000);
    else toast('Could not read the file: ' + plainError(e), 4000);
    return false;
  }
  if (seq !== openSeq) return ready && dropAhead(ready);
  if (!bytes && change === 'deleted') {
    toast(`"${baseName(path)}" was deleted, and there's no copy of it to show.`, 5000);
    return false;
  }
  let { stage, cleanup, view } = ready || {};
  if (!stage) {
    // Rendered off to the side. A file that can't be opened says so in its place, unless it's the open one that
    // was saved again: half written, it would take the good one away.
    stage = document.createElement('div');
    stage.className = 'stage';
    docEl.append(stage);
    try {
      const before = diff && change !== 'new' && DIFFED.has(kind) && await busy(change === 'deleted' ? bytes : beforeOf(path)).catch(console.error);
      const r = (before && await busy(renderChanges(before, change === 'deleted' ? new Uint8Array() : bytes, stage, path)))
        || await busy(RENDERERS[kind](bytes, stage, path, rotation));
      cleanup = r?.cleanup;
      view = r || null;
    } catch (e) {
      const asks = e.name === 'PasswordException';
      if (!asks) console.error(e);
      if (seq !== openSeq) return stage.remove();
      if (reload && !asks) {
        stage.remove();
        toast(openFailed(kind).join('. '), 5000);
        return false;
      }
      stage.replaceChildren();
      if (asks) renderPassword(stage, path, e);
      else await renderCannotShow(stage, path, ...openFailed(kind));
      kind = 'other';
      view = { broken: true };
    }
  }
  const placedMeanwhile = state.stamps.some((s) => !discarded.has(s)) || pageTools.undo.length > edits || (!filled && fieldsChanged());
  const kept = placedMeanwhile && seq === openSeq && notSaved() && !(await confirmDiscard());
  if (seq !== openSeq || kept) {
    stage.remove();
    cleanup?.();
    return;
  }
  if (!reload) savePlace();
  const paging = reload && pageTools.on;
  endPages();
  const keepMark = state.view?.mark?.();
  stopReading();
  endCompare();
  state.cleanup?.();
  state.cleanup = cleanup || null;
  const switched = Boolean(state.view?.changes) !== Boolean(view?.changes);
  state.view = view;
  stage.classList.remove('stage');
  const keep = { zoom: state.zoom, fit: state.fit, top: viewer.scrollTop, left: viewer.scrollLeft, mark: reload && keepMark };
  // Drawn here already, it stays put: moving it would lay it all out again.
  if (stage.parentNode === docEl) [...docEl.children].forEach((el) => el !== stage && el.remove());
  else docEl.replaceChildren(stage);
  window.api.clearCache();  // drop the previous file's decoded pictures

  if (!reload) clearRemarks();
  state.path = path;
  state.kind = kind;
  state.rotation = rotation;
  state.data = bytes;
  clearItems();
  state.selected = null;
  $('text-bar').hidden = true;
  if (!reload) showMarkBar(false);
  setDocLoaded(true);
  if (switched && reload) fit();
  else if (reload) {
    state.fit = keep.fit;
    applyZoom(keep.fit ? fitZoom() : keep.zoom);
    if (keep.mark && state.view?.toMark) state.view.toMark(keep.mark);
    else viewer.scrollTop = keep.top;
    viewer.scrollLeft = keep.left;
  } else if (view?.changes || !restorePlace(path)) {
    fit();
  }
  if (ready) {
    ready.same.then((same) => {
      if (path !== state.path) return;
      if (same) window.api.watchFile(path);
      else onFileChanged(path, false);
    });
  } else {
    // A recording still being made changes all the time; F5 reads it again.
    window.api.watchFile(kind === 'media' ? null : path);
  }
  if (reload) reloadWeb();
  else {
    endBrowsing();
    reveal(path);
    rememberVisit(path);
  }
  showTitle();
  syncEditor();
  updatePageIndicator();
  checkAlone();
  refreshList();
  updateInfo();
  if (state.presenting) showWhole(reload ? visiblePage() : pages()[0]);
  if (findOpen()) findAgain();
  drawComments();
  if (paging) openPages();
  if (changes.flip !== path) changes.flip = null;
  if (diff && change === 'edited' && !DIFFED.has(kind)) showBefore(path);
  // Not while the arrow keys go through the list, which would lose the keyboard.
  if (follow.opening !== path) docEl.querySelector('.password input')?.focus();
  if (!reload && !view?.broken && keeper.left.has(path)) await putBackKept(path);
  return true;
}

function closeFile() {
  if (!state.path) return;
  if (notSaved()) return confirmDiscard().then((ok) => ok && closeNow());
  closeNow();
}
function closeNow() {
  const folder = dirName(state.path);
  endPresent();
  endPages();
  savePlace();
  endCompare();
  stopReading();
  openSeq++;
  state.cleanup?.();
  clearItems();
  Object.assign(state, { path: null, kind: null, cleanup: null, view: null, data: null, rotation: 0, selected: null });
  closeFind();
  window.api.watchFile(null);
  docEl.replaceChildren();
  clearRemarks();
  showCount(0);
  docEl.style.paddingTop = '';
  endAskPage(false);
  updatePageIndicator();
  updateInfo();
  $('text-bar').hidden = true;
  showMarkBar(false);
  setDocLoaded(false);
  showTitle();
  syncEditor();
  renderList();
  if (alone.on) return alone.from ? void leaveAlone() : endAlone();
  if (state.root && !browsing()) showFolder(folder);
}

// The open file was saved by another program. With nothing placed on it, it reloads in
// place; with unsaved items, reloading would lose them, so it only says so.
let changedTimer;
function onFileChanged(path, gone) {
  if (path !== state.path) return;
  clearTimeout(changedTimer);
  // Editors often write a file in steps; wait for them to finish.
  changedTimer = setTimeout(() => {
    if (path !== state.path) return;
    if (gone) return toast('This file was moved or deleted.', 5000);
    window.api.editChanged(path);
    if (document.body.classList.contains('previewing')) return;  // it shows the editor's text
    if (notSaved()) return toast('This file changed on disk. Save your changes, then press F5 to see the new version.', 7000);
    openPath(path, true);
  }, 400);
}

// One collator for every sort: localeCompare with options builds a new one per call,
// which made sorting 27,000 names take most of a second.
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

// The files in a folder, without those in a folder hidden while it was being read.
async function listDocs(dir, deep) {
  const hidden = localStorage.getItem('hiddenFolders');
  const r = await window.api.listDocs(dir, deep, hiddenFolders());
  if (r && hidden !== localStorage.getItem('hiddenFolders')) r.files = r.files.filter((f) => !isHiddenFile(f, hiddenFolders()));
  return r;
}

const listDone = () => state.listing === 'done';

// true when listed, false if dir is not a folder, null if a newer listing replaced this one.
async function loadFiles(dir, deep) {
  const seq = ++listSeq;
  state.listing = 'reading';
  const r = await busy(listDocs(dir, deep)).catch(() => null);
  if (seq !== listSeq) return null;
  state.listing = 'done';
  if (!r) return false;
  state.files = r.files;
  state.repos = r.repos;
  askRepos();
  state.stubs = [];
  pdfText.clear();
  if (r.truncated) toast('This folder is very large; only part of it is listed.', 5000);
  if (state.sort === 'date') await loadTimes();
  if (seq !== listSeq) return null;
  // Get ready in the background for slides and sheets that are one click away.
  if (state.files.some((f) => extOf(f) === 'pptx')) requestIdleCallback(() => loadPptx().catch(() => {}));
  if (state.files.some((f) => kindOf(f) === 'sheet')) requestIdleCallback(readySheets);
  return true;
}

async function refreshList() {
  if (isDeleted(state.path)) return renderList();
  // A file opened while browsing outside the listed folder leaves the list as it is. ← and →
  // then go through the files beside it.
  state.beside = [];
  if (state.path && (!state.root || !isInside(state.path, state.root))) {
    const dir = dirName(state.path), open = state.path;
    const r = await window.api.listFolder(dir).catch(() => null);
    if (open !== state.path) return;
    state.beside = (r?.files || []).sort(byName).map((n) => trimSep(dir) + SEP + n);
  } else if (state.root && state.path && !state.files.includes(state.path) && !isLeftOut(state.path)) {
    if (state.listing !== 'top') state.files = [...state.files, state.path];  // e.g. a copy just saved under the folder
  }
  renderList();
}

// Reads the listed folder once more, out of sight, and draws the list only if something came,
// went or changed. The rows in view stay where they are, and new folders come folded.
let freshAt = 0;
async function freshenList() {
  const dir = listDir(), seq = listSeq;
  if (!state.root || !listDone() || Date.now() - freshAt < 2000) return;
  const r = await listDocs(dir, Boolean(state.root)).catch(() => null);
  freshAt = Date.now();
  await afterPress();
  if (!r || seq !== listSeq || dir !== listDir()) return;
  const known = new Set(state.files);
  const same = r.files.length === known.size && r.files.every((f) => known.has(f));
  if (!same) {
    const had = foldersOf(state.files), now = foldersOf(r.files);
    for (const key of now) if (!had.has(key)) state.collapsed.add(key);
    state.files = r.files;
    pdfText.clear();
  }
  state.repos = r.repos;
  const before = state.times;
  if (state.sort === 'date' && (!same || timesTook < 1000)) await loadTimes(true);
  if (seq !== listSeq) return;
  if (!same || (state.times !== before && state.files.some((f) => state.times[f] !== before[f]))) keepingPlace(renderList);
  else state.times = before;
  if (browsing()) readCardFolder(cards.dir);
}

// F5: read the open file and the folder again.
async function rereadFolder() {
  cards.listing = null;
  if (editActive()) window.api.editChanged(state.path);
  else if (state.path) await openPath(state.path, true);
  if (!state.root || !(await loadFiles(state.root, true))) return;
  renderList();
  followChanges(true);
  toast('Refreshed.', 1500);
}
