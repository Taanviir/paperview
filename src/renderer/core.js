// Shared state and small helpers. Loaded first; the other scripts use these.

const $ = (id) => document.getElementById(id);
for (const b of document.querySelectorAll('[data-icon]')) b.innerHTML = icon(b.dataset.icon);
const docEl = $('doc');
const viewer = $('viewer');
const NODE_MODULES = new URL('../../node_modules/', location.href).href;

const state = {
  path: null,
  kind: null,       // a key of FileTypes.KINDS
  cleanup: null,    // frees what the open file's renderer holds (blob URLs, slide viewer)
  view: null,       // what the open file's renderer returned: hooks and data for the other scripts, each optional
  root: null,       // folder opened with "Open folder"; the sidebar lists everything under it
  rootOpen: true,   // whether what's in it shows, or only its name
  files: [],        // the paths the sidebar lists
  beside: [],       // the files beside an open file that isn't under root
  repos: [],        // the Git repositories under root
  listing: 'done',  // how far the listed folder is read: 'done', 'reading', or 'top' while files holds only its top level
  stubs: [],        // and these are the folders in it
  collapsed: new Set(), // folders folded shut in the sidebar, as paths relative to root
  data: null,       // original file bytes
  zoom: 1,
  fit: true,        // zoom follows the window until the user zooms by hand
  sort: localStorage.getItem('sort') === 'date' ? 'date' : 'name',
  times: {},        // file -> modified time, read when sorting by date
  rotation: 0,      // extra turn of the open picture or PDF, in degrees
  presenting: false,
  stamps: [],       // { el, page, kind, x, y, w, h, png?, textEl? }
  exported: false,  // whether slides were exported since the last change to those
  selected: null,
};

// ---------- Windows or Linux ----------

const onLinux = window.api.linux;
const SEP = onLinux ? '/' : '\\';
// The page is written for Windows. data-windows marks what only works there, and data-linux says what
// Linux calls something.
if (onLinux) {
  document.documentElement.classList.add('linux');
  for (const el of document.querySelectorAll('[data-windows]')) el.hidden = true;
  for (const el of document.querySelectorAll('[data-linux]')) {
    if (el.title) el.title = el.dataset.linux;
    else el.lastChild.data = el.dataset.linux;
  }
}

// ---------- small helpers ----------

const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;

const baseName = (p) => p.split(/[\\/]/).pop();
// A drive root keeps its separator ("C:\\"): on Windows "C:" alone means C's current folder.
const dirName = (p) => {
  const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  if (i < 0) return p;
  return i === 0 || /^[A-Za-z]:$/.test(p.slice(0, i)) ? p.slice(0, i + 1) : p.slice(0, i);
};
// A drive root comes with its separator ("C:\\"); other folders come without one.
const trimSep = (dir) => dir.replace(/[\\/]+$/, '');
// The folder the file list shows: the opened one, else the open file's own.
const listDir = () => state.root || (state.path && dirName(state.path)) || '';
const listRoot = () => trimSep(listDir());
const isInside = (p, dir) => p.startsWith(trimSep(dir)) && /^[\\/]/.test(p.slice(trimSep(dir).length));
const { extOf, kindOf, iconOf, decodeText } = FileTypes;
const withoutExt = (p) => p.replace(/\.[^.\\/]+$/, '');

// A picture's or PDF's bytes, to show it small, in a document or in a search. Nothing for other files, or too large ones.
const readPreview = async (p) => (['image', 'pdf'].includes(kindOf(p)) ? (await window.api.readAhead(p, 40 * 1024 * 1024))?.data : null);

// When a file last changed, to tell whether what's kept of it still holds.
const timeOf = (p) => window.api.fileTimes([p]).then(([time]) => time, () => 0);

// Resolves once no mouse button is down. A list drawn again under a press loses the click, and
// the click that brings the user back to the window is also what makes the lists look for news.
let pressing = false;
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'dragend']) window.addEventListener(type, () => (pressing = type === 'pointerdown'), true);
async function afterPress() {
  while (pressing) await new Promise((r) => setTimeout(r, 30));
}

// Nothing moves for a key: what one opens is there at once. by-key is for the styles, until the pointer is used again.
const byKey = () => document.body.classList.contains('by-key');
window.addEventListener('keydown', () => document.body.classList.add('by-key'), true);
window.addEventListener('pointerdown', () => document.body.classList.remove('by-key'), true);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastTimer;
function toast(msg, ms = 2600) {
  if (editActive()) window.api.editDo('say', msg);  // the editor would cover it
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('over-media', Boolean(state.view?.media));
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

// What stands in for a file or a folder's files when there's nothing to show: a sign, what's the matter, and
// what can be done about it.
function quiet(el, sign, title, text = '', buttons = []) {
  const parts = [Object.assign(document.createElement('h2'), { textContent: title })];
  if (text) parts.push(Object.assign(document.createElement('p'), { textContent: text }));
  if (buttons.length) {
    const row = Object.assign(document.createElement('div'), { className: 'quiet-row' });
    row.append(...buttons.map(([textContent, onclick]) => Object.assign(document.createElement('button'), { type: 'button', className: 'action', textContent, onclick })));
    parts.push(row);
  }
  el.classList.add('quiet');
  el.innerHTML = icon(sign);
  el.append(...parts);
  return el;
}

// A thin bar along the top of the viewer while a file or folder takes a moment to read.
// It waits 150ms, so quick opens don't flash it.
let busyCount = 0;
let busyTimer;
async function busy(work) {
  if (busyCount++ === 0) busyTimer = setTimeout(() => ($('busy').hidden = false), 150);
  try {
    return await work;
  } finally {
    if (--busyCount === 0) {
      clearTimeout(busyTimer);
      $('busy').hidden = true;
    }
  }
}

// There's something to see, so the window can show once it's drawn. The pages of a PDF come a moment after the file.
async function windowReady() {
  window.api.windowReady();
  const frame = () => new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 50); });
  await frame();
  while (state.kind === 'pdf' && !state.view?.broken && !docEl.querySelector('.pv-pdf-page > canvas[style]')) await frame();
  for (let n = 0; n < 2; n++) await frame();
  window.api.windowReady(true);
}

// Asks where to save a copy of the open file. Nothing if the user cancels, or if another file took its
// place while the question was up: what's written would be that one, under this one's name.
async function askWhere(name, ext) {
  const { data } = state;
  const target = await window.api.saveDialog(name, ext);
  if (!target || state.data === data) return target;
  toast('Another file was opened meanwhile, so nothing was saved.', 5000);
}

// Writes a copy with work(). What the user changed meanwhile wouldn't be in it, so until it's done nothing
// takes a key or a click. Resolves with whether the file it's a copy of is still the open one.
async function writeCopy(work) {
  const main = document.querySelector('.main'), was = document.activeElement, { data } = state;
  const hold = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  main.inert = true;
  window.addEventListener('keydown', hold, true);
  try {
    await busy(work());
  } finally {
    main.inert = false;
    window.removeEventListener('keydown', hold, true);
    was.focus({ preventScroll: true });
  }
  return state.data === data;
}

function stored(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

// Text as it was before it went into an address. Not all that files hold can be turned back.
function plainAddress(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

function setDocLoaded(loaded) {
  $('empty').hidden = loaded;
  const playing = Boolean(state.view?.media);
  viewer.classList.toggle('playing', playing);
  $('spot-zoom').hidden = !loaded || playing || (window.api.looking && !window.api.isBeside) || Boolean(docEl.querySelector('.pv-cannot'));
  updateTools();
}

// Every renderer marks its pages (DOCX pages, slides, the image) with .pv-page.
// Not those of a file still being drawn off to the side.
// In Compare, only the open file's: the other is there to look at.
const pages = () => Array.from(docEl.querySelectorAll('.pv-page:not(.stage *, .pv-other *)'));
// A page's size on screen / its own size.
const scaleOf = (page) => page.getBoundingClientRect().width / page.offsetWidth || 1;
