// Opening a file: reading it, drawing it off to the side, then swapping it in.

// Each open, folder listing and close bumps these, so a slow open or listing that
// finishes after a newer one is dropped instead of replacing it.
let openSeq = 0;
let listSeq = 0;

// reload: the open file changed on disk; draw it again where the user was looking.
// rotation: a turn belongs to the file it was made on, so another file opens unturned.
// Returns true once open, false if the file can't be opened, and nothing if the user kept
// the current file or a newer open took over.
async function openPath(path, reload = false, rotation = path === state.path ? state.rotation : 0) {
  if (!path || !confirmDiscard()) return;
  const kind = kindOf(path);
  if (!kind) {
    toast('Paperview opens documents, PDFs, slides, spreadsheets, images and text files.', 4000);
    return false;
  }
  const seq = ++openSeq;
  const discarded = new Set(state.stamps);
  let bytes;
  try {
    bytes = await busy(window.api.readFile(path));
  } catch (e) {
    if (seq !== openSeq) return;
    if (/ENOENT|no such file/i.test(e.message)) toast(`"${baseName(path)}" was moved or deleted.`, 5000);
    else toast('Could not read the file: ' + e.message, 4000);
    return false;
  }
  if (seq !== openSeq) return;
  // Render off to the side so a file that fails to open leaves the current one in place.
  const stage = document.createElement('div');
  stage.className = 'stage';
  docEl.append(stage);
  let cleanup, view;
  try {
    // A renderer returns nothing, a cleanup function, or { cleanup, onZoom, beforePrint }.
    const r = await busy(RENDERERS[kind](bytes, stage, path, rotation));
    cleanup = typeof r === 'function' ? r : r?.cleanup;
    view = typeof r === 'object' ? r : null;
  } catch (e) {
    console.error(e);
    stage.remove();
    if (seq !== openSeq) return;
    toast(OPEN_FAILED[kind], 5000);
    return false;
  }
  const placedMeanwhile = state.stamps.some((s) => !discarded.has(s));
  if (seq !== openSeq || (placedMeanwhile && !confirmDiscard())) {
    stage.remove();
    cleanup?.();
    return;
  }
  if (!reload) savePlace();
  state.cleanup?.();
  state.cleanup = cleanup || null;
  state.view = view;
  stage.classList.remove('stage');
  if (!reload) stage.classList.add('arrived');
  const keep = { zoom: state.zoom, fit: state.fit, top: viewer.scrollTop, left: viewer.scrollLeft };
  docEl.replaceChildren(stage);
  window.api.clearCache();  // drop the previous file's decoded pictures

  state.path = path;
  state.kind = kind;
  state.rotation = rotation;
  state.data = bytes;
  state.stamps = [];
  state.selected = null;
  $('text-bar').hidden = true;
  document.title = baseName(path) + ' — Paperview';
  setDocLoaded(true);
  const can = CAN[kind];
  $('btn-save').hidden = !can.save;
  $('btn-save').textContent = can.save || 'Save';
  $('btn-save').title = can.save + ' (Ctrl+S)';
  $('btn-pdf').hidden = !can.print;
  $('tools-sign').hidden = !can.sign;
  $('tools-save').hidden = !can.save && !can.print;
  $('tools-browser').hidden = kind !== 'html';
  if (reload) {
    state.fit = keep.fit;
    applyZoom(keep.fit ? fitZoom() : keep.zoom);
    viewer.scrollTop = keep.top;
    viewer.scrollLeft = keep.left;
  } else if (!restorePlace(path)) {
    fit();
  }
  window.api.watchFile(path);
  if (!reload) {
    reveal(path);
    rememberVisit(path);
  }
  updatePageIndicator();
  refreshList();
  updateInfo();
  if (state.presenting) showWhole(pages()[0]);
  if (findOpen()) Promise.resolve(state.view?.ensureText?.()).then(runFind);
  return true;
}

function closeFile() {
  if (!state.path || !confirmDiscard()) return;
  endPresent();
  savePlace();
  openSeq++;
  state.cleanup?.();
  Object.assign(state, { path: null, kind: null, cleanup: null, view: null, data: null, rotation: 0, stamps: [], selected: null });
  closeFind();
  window.api.watchFile(null);
  docEl.replaceChildren();
  docEl.style.paddingTop = '';
  endAskPage(false);
  updatePageIndicator();
  updateInfo();
  document.title = 'Paperview';
  $('text-bar').hidden = true;
  $('empty-msg').textContent = state.root && state.files.length
    ? 'Pick a file from the list on the left.'
    : 'Open a document, slides, an image or a folder, or drop one here.';
  setDocLoaded(false);
  renderList();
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
    if (state.stamps.length) return toast('This file changed on disk. Save your items, then press F5 to see the new version.', 7000);
    openPath(path, true);
  }, 400);
}

// One collator for every sort: localeCompare with options builds a new one per call,
// which made sorting 27,000 names take most of a second.
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

// true when listed, false if dir is not a folder, null if a newer listing replaced this one.
async function loadFiles(dir, deep) {
  const seq = ++listSeq;
  const r = await busy(window.api.listDocs(dir, deep, hiddenFolders()));
  if (seq !== listSeq) return null;
  if (!r) return false;
  state.files = r.files;
  if (r.truncated) toast('This folder is very large; only part of it is listed.', 5000);
  if (state.sort === 'date') await loadTimes();
  // Load the slide renderer in the background when slides are one click away.
  if (state.files.some((f) => extOf(f) === 'pptx')) requestIdleCallback(() => loadPptx().catch(() => {}));
  return true;
}

async function refreshList() {
  if (state.root && state.path && !isInside(state.path, state.root)) state.root = null;
  if (!state.root) {
    if (!state.path || (await loadFiles(dirName(state.path), false)) === null) return;
  } else if (state.path && !state.files.includes(state.path)) {
    if ((await loadFiles(state.root, true)) === null) return;  // e.g. a copy just saved under the folder
  }
  renderList();
}

// F5: read the open file and the folder again.
async function rereadFolder() {
  if (state.path) await openPath(state.path, true);
  if (!listDir() || !(await loadFiles(listDir(), Boolean(state.root)))) return;
  renderList();
  toast('Read again.', 1500);
}

const ICONS = {
  docx: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
  pptx: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 18v-5h1.5a1.5 1.5 0 0 1 0 3H8"/><path d="M14 13v5"/>',
  sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
  text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/><path d="M8 9h2"/>',
  html: '<path d="m8 8-5 4 5 4"/><path d="m16 8 5 4-5 4"/><path d="m14 4-4 16"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  eyeOff: '<path d="M10.7 5.1A10.7 10.7 0 0 1 22 12a14 14 0 0 1-1.9 2.9"/><path d="M14.1 14.2a3 3 0 0 1-4.2-4.2"/><path d="M17.5 17.5A10.7 10.7 0 0 1 2 12a14 14 0 0 1 4.4-5.4"/><path d="m2 2 20 20"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
};
const icon = (name, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
