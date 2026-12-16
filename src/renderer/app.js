const $ = (id) => document.getElementById(id);
const docEl = $('doc');
const viewer = $('viewer');

const state = {
  path: null,
  kind: null,       // 'docx' | 'pptx' | 'image'
  cleanup: null,    // frees what the open file's renderer holds (blob URLs, slide viewer)
  root: null,       // folder opened with "Open folder"; the sidebar lists everything under it
  files: [],        // the paths the sidebar lists
  collapsed: new Set(), // folders folded shut in the sidebar, as paths relative to root
  data: null,       // original file bytes
  zoom: 1,
  stamps: [],       // { el, page, kind, x, y, w, h, png?, textEl? }
  selected: null,
};

// ---------- small helpers ----------

const baseName = (p) => p.split(/[\\/]/).pop();
// A drive root keeps its separator ("C:\\"): on Windows "C:" alone means C's current folder.
const dirName = (p) => {
  const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  if (i < 0) return p;
  return i === 0 || /^[A-Za-z]:$/.test(p.slice(0, i)) ? p.slice(0, i + 1) : p.slice(0, i);
};
// A drive root comes with its separator ("C:\\"); other folders come without one.
const trimSep = (dir) => dir.replace(/[\\/]+$/, '');
const isInside = (p, dir) => p.startsWith(trimSep(dir)) && /^[\\/]/.test(p.slice(trimSep(dir).length));
const { extOf, kindOf } = FileTypes;
const withoutExt = (p) => p.replace(/\.[^.\\/]+$/, '');

let toastTimer;
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

function setDocLoaded(loaded) {
  document.querySelectorAll('.needs-doc').forEach((b) => (b.disabled = !loaded));
  $('empty').hidden = loaded;
}

// Every renderer marks its pages (DOCX pages, slides, the image) with .pv-page.
const pages = () => Array.from(docEl.querySelectorAll('.pv-page'));
// Rendered size / layout size; robust to however the browser reports CSS zoom.
const scaleOf = (page) => page.getBoundingClientRect().width / page.offsetWidth || 1;

// ---------- opening documents ----------

async function renderDocx(bytes, host) {
  const options = { inWrapper: true, ignoreLastRenderedPageBreak: false, experimental: true };
  const parsed = await docx.parseAsync(bytes, options);
  DocxEdit.tagParagraphs(parsed);
  host.append(...(await docx.renderDocument(parsed, options)));
  host.querySelectorAll('.docx-wrapper > section.docx').forEach((p) => p.classList.add('pv-page'));
}

let pptxModule;
const loadPptx = () =>
  (pptxModule ||= import('../../node_modules/@aiden0z/pptx-renderer/dist/aiden0z-pptx-renderer.browser.es.js')
    .catch((e) => { pptxModule = null; throw e; }));

async function renderPptx(bytes, host) {
  const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await loadPptx();
  host.classList.add('pv-slides');
  const viewer = await PptxViewer.open(bytes, host, {
    fitMode: 'none',
    zoomPercent: 100,
    zipLimits: RECOMMENDED_ZIP_LIMITS,
    pdfjs: false,
    listOptions: { windowed: false },  // every slide in the DOM, so PDF export gets them all
  });
  host.querySelectorAll('[data-slide-index] > div').forEach((p) => p.classList.add('pv-page'));
  if (!host.querySelector('.pv-page')) {
    viewer.destroy();
    throw new Error('No slides found');
  }
  return () => viewer.destroy();
}

// Large photos are shown at most this wide; saving writes them back at full size.
const MAX_IMAGE_WIDTH = 1000;
async function renderImage(bytes, host) {
  const url = URL.createObjectURL(new Blob([bytes]));
  const img = new Image();
  img.draggable = false;
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  const k = Math.min(1, MAX_IMAGE_WIDTH / img.naturalWidth);
  const page = document.createElement('div');
  page.className = 'pv-page pv-image';
  page.style.width = Math.round(img.naturalWidth * k) + 'px';
  page.style.height = Math.round(img.naturalHeight * k) + 'px';
  page.append(img);
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  host.append(stack);
  return () => URL.revokeObjectURL(url);
}

const RENDERERS = { docx: renderDocx, pptx: renderPptx, image: renderImage };
const OPEN_FAILED = {
  docx: 'This file could not be opened. Only .docx files are supported (not old .doc).',
  pptx: 'This presentation could not be opened. Only .pptx files are supported (not old .ppt).',
  image: 'This image could not be opened.',
};

// Each open, folder listing and close bumps these, so a slow open or listing that
// finishes after a newer one is dropped instead of replacing it.
let openSeq = 0;
let listSeq = 0;

async function openPath(path) {
  if (!path || !confirmDiscard()) return;
  const kind = kindOf(path);
  if (!kind) return toast('Only .docx, .pptx and image files can be opened.', 4000);
  const seq = ++openSeq;
  const discarded = new Set(state.stamps);
  let bytes;
  try {
    bytes = await window.api.readFile(path);
  } catch (e) {
    return toast('Could not read the file: ' + e.message, 4000);
  }
  if (seq !== openSeq) return;
  // Render off to the side so a file that fails to open leaves the current one in place.
  const stage = document.createElement('div');
  stage.className = 'stage';
  docEl.append(stage);
  let cleanup;
  try {
    cleanup = await RENDERERS[kind](bytes, stage);
  } catch (e) {
    console.error(e);
    stage.remove();
    if (seq === openSeq) toast(OPEN_FAILED[kind], 5000);
    return;
  }
  const placedMeanwhile = state.stamps.some((s) => !discarded.has(s));
  if (seq !== openSeq || (placedMeanwhile && !confirmDiscard())) {
    stage.remove();
    cleanup?.();
    return;
  }
  state.cleanup?.();
  state.cleanup = cleanup || null;
  stage.classList.remove('stage');
  docEl.replaceChildren(stage);
  window.api.clearCache();  // drop the previous file's decoded pictures

  state.path = path;
  state.kind = kind;
  state.data = bytes;
  state.stamps = [];
  state.selected = null;
  document.title = baseName(path) + ' — Paperview';
  setDocLoaded(true);
  $('btn-save').hidden = kind === 'pptx';
  $('btn-save').textContent = kind === 'image' ? 'Save image' : 'Save DOCX';
  $('btn-save').title = (kind === 'image' ? 'Save image' : 'Save DOCX') + ' (Ctrl+S)';
  fitWidth();
  viewer.scrollTop = 0;
  refreshList();
}

const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

// true when listed, false if dir is not a folder, null if a newer listing replaced this one.
async function loadFiles(dir, deep) {
  const seq = ++listSeq;
  const r = await window.api.listDocs(dir, deep);
  if (seq !== listSeq) return null;
  if (!r) return false;
  state.files = r.files;
  if (r.truncated) toast('This folder is very large; only part of it is listed.', 5000);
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

const ICONS = {
  docx: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
  pptx: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
};
const icon = (name, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// The sidebar: a folder tree under the opened folder (or the open file's own folder).
// Folders come first, then files, both in natural order. A folder holding the open file
// always shows; the filter shows only folders with matches, all expanded.
function renderList() {
  const filter = $('doc-filter');
  filter.hidden = !state.root;
  $('side-title').textContent = state.root ? `${baseName(state.root)} (${state.files.length})` : 'This folder';
  $('side-title').title = state.root || '';

  const root = trimSep(state.root || (state.path && dirName(state.path)) || '');
  const query = state.root ? filter.value.trim().toLowerCase() : '';
  const tree = { dirs: new Map(), files: [], count: 0 };
  for (const f of state.files) {
    const rel = f.slice(root.length + 1);
    if (query && !rel.toLowerCase().includes(query)) continue;
    let node = tree;
    node.count++;
    for (const part of rel.split(/[\\/]/).slice(0, -1)) {
      if (!node.dirs.has(part)) node.dirs.set(part, { dirs: new Map(), files: [], count: 0 });
      node = node.dirs.get(part);
      node.count++;
    }
    node.files.push(f);
  }
  const currentDir = state.path ? state.path.slice(root.length + 1).split(/[\\/]/).slice(0, -1) : [];
  const holdsCurrent = (key) => (currentDir.join('/') + '/').startsWith(key + '/');

  const items = [];
  (function walk(node, depth, prefix) {
    for (const name of [...node.dirs.keys()].sort(byName)) {
      const key = prefix ? prefix + '/' + name : name;
      const child = node.dirs.get(name);
      const open = Boolean(query) || !state.collapsed.has(key) || holdsCurrent(key);
      const li = document.createElement('li');
      li.className = 'folder';
      li.style.setProperty('--depth', depth);
      li.setAttribute('aria-expanded', open);
      li.title = key;
      li.innerHTML = `${icon('chevron', 'chev')}<span class="name"></span><span class="count">${child.count}</span>`;
      li.querySelector('.name').textContent = name;
      li.onclick = () => {
        if (state.collapsed.has(key)) state.collapsed.delete(key);
        else state.collapsed.add(key);
        renderList();
      };
      items.push(li);
      if (open) walk(child, depth + 1, key);
    }
    for (const f of node.files.sort((a, b) => byName(baseName(a), baseName(b)))) {
      const name = baseName(f);
      const dot = name.lastIndexOf('.');
      const li = document.createElement('li');
      li.className = 'file';
      li.style.setProperty('--depth', depth);
      li.title = f;
      li.dataset.path = f;
      li.innerHTML = `${icon(kindOf(f))}<span class="label"><span class="name"></span><span class="ext"></span></span>`;
      li.querySelector('.name').textContent = dot > 0 ? name.slice(0, dot) : name;
      li.querySelector('.ext').textContent = dot > 0 ? name.slice(dot) : '';
      if (f === state.path) li.classList.add('current');
      li.onclick = () => f !== state.path && openPath(f);
      items.push(li);
    }
  })(tree, 0, '');

  if (!items.length && state.root) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = query ? 'No matches.' : 'No documents or images here.';
    items.push(li);
  }
  $('doc-list').replaceChildren(...items);
  $('doc-list').querySelector('.current')?.scrollIntoView({ block: 'nearest' });
  updateStepButtons();
}

// The files before and after the open one, in the order the sidebar shows them (filter included).
function neighbours() {
  const paths = [...$('doc-list').querySelectorAll('li[data-path]')].map((li) => li.dataset.path);
  const i = paths.indexOf(state.path);
  return { prev: i > 0 ? paths[i - 1] : null, next: paths[i + 1] ?? null };
}

function updateStepButtons() {
  const { prev, next } = neighbours();
  $('btn-prev').disabled = !prev;
  $('btn-next').disabled = !next;
}

function stepFile(delta) {
  const target = neighbours()[delta < 0 ? 'prev' : 'next'];
  if (target) openPath(target);
}

async function openFolder(dir) {
  if (!dir) return;
  const listed = await loadFiles(dir, true);
  if (listed === null) return;
  if (!listed) return toast('Drop a document, an image or a folder.');
  state.root = dir;
  state.collapsed = new Set();
  $('doc-filter').value = '';
  renderList();
  if (!state.path) {
    $('empty-msg').textContent = state.files.length
      ? 'Pick a file from the list on the left.'
      : 'There are no documents or images in this folder or its subfolders.';
  }
}

const openAny = (p) => (kindOf(p) ? openPath(p) : openFolder(p));

function confirmDiscard() {
  return !state.stamps.length || confirm('You have added items that are not saved. Discard them?');
}

async function openDialog() {
  const p = await window.api.openDialog();
  if (p) openPath(p);
}

async function openFolderDialog() {
  openFolder(await window.api.openFolderDialog());
}

// ---------- zoom ----------

function applyZoom() {
  docEl.style.zoom = state.zoom;
  $('zoom-label').textContent = Math.round(state.zoom * 100) + '%';
}
// Zooms out, never in, until the widest page fits the window.
function fitWidth() {
  const widest = Math.max(...pages().map((p) => p.offsetWidth));
  const room = (viewer.clientWidth - 48) / widest;
  if (room < state.zoom) state.zoom = Math.max(0.3, Math.floor(room * 10) / 10);
  applyZoom();
}

function zoomBy(step) {
  state.zoom = Math.min(3, Math.max(0.3, Math.round((state.zoom + step) * 10) / 10));
  applyZoom();
}

// ---------- stamps ----------

function visiblePage() {
  const mid = viewer.getBoundingClientRect().top + viewer.clientHeight / 2;
  return pages().find((p) => p.getBoundingClientRect().bottom > mid) || pages()[0];
}

function select(stamp) {
  if (state.selected && state.selected !== stamp) {
    state.selected.el.classList.remove('selected');
    stopEditing(state.selected);
  }
  state.selected = stamp;
  if (stamp) stamp.el.classList.add('selected');
  $('text-bar').hidden = !(stamp && stamp.kind === 'text');
  if (stamp && stamp.kind === 'text') {
    $('text-size').value = stamp.fontSize;
    $('text-color').value = stamp.color;
  }
}

function place(stamp) {
  const el = stamp.el;
  el.style.left = stamp.x + 'px';
  el.style.top = stamp.y + 'px';
  if (stamp.kind === 'image') {
    el.style.width = stamp.w + 'px';
    el.style.height = stamp.h + 'px';
  }
}

function addStamp(stamp) {
  const page = visiblePage();
  const el = document.createElement('div');
  el.className = 'stamp';
  stamp.el = el;
  stamp.page = page;

  if (stamp.kind === 'image') {
    const img = document.createElement('img');
    img.src = stamp.png;
    el.append(img);
  } else {
    const t = document.createElement('div');
    t.className = 'text';
    t.textContent = stamp.text;
    t.style.fontSize = stamp.fontSize + 'pt';
    t.style.color = stamp.color;
    stamp.textEl = t;
    el.append(t);
  }

  const del = document.createElement('button');
  del.className = 'del';
  del.textContent = '×';
  del.title = 'Remove';
  del.onpointerdown = (e) => e.stopPropagation();
  del.onclick = () => removeStamp(stamp);
  el.append(del);

  if (stamp.kind === 'image') {
    const handle = document.createElement('div');
    handle.className = 'resize';
    el.append(handle);
    handle.addEventListener('pointerdown', (e) => startResize(e, stamp));
  }

  el.addEventListener('pointerdown', (e) => startDrag(e, stamp));
  if (stamp.kind === 'text') el.addEventListener('dblclick', () => startEditing(stamp));

  // Centre it in the visible part of the page.
  const scale = scaleOf(page);
  const r = page.getBoundingClientRect();
  const vr = viewer.getBoundingClientRect();
  const visTop = Math.max(r.top, vr.top), visBottom = Math.min(r.bottom, vr.bottom);
  const w = stamp.w || 120, h = stamp.h || 24;
  stamp.x = Math.round(page.offsetWidth / 2 - w / 2);
  stamp.y = Math.round(((visTop + visBottom) / 2 - r.top) / scale - h / 2);

  page.append(el);
  place(stamp);
  state.stamps.push(stamp);
  select(stamp);
  return stamp;
}

function removeStamp(stamp) {
  stamp.el.remove();
  state.stamps = state.stamps.filter((s) => s !== stamp);
  if (state.selected === stamp) select(null);
}

function startDrag(e, stamp) {
  if (e.button !== 0 || stamp.el.querySelector('[contenteditable]')) return;
  e.preventDefault();
  select(stamp);
  const scale = scaleOf(stamp.page);
  const sx = e.clientX, sy = e.clientY, ox = stamp.x, oy = stamp.y;
  const el = stamp.el;
  el.setPointerCapture(e.pointerId);
  const move = (ev) => {
    stamp.x = Math.round(ox + (ev.clientX - sx) / scale);
    stamp.y = Math.round(oy + (ev.clientY - sy) / scale);
    place(stamp);
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    movePageIfNeeded(stamp);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
}

// Dragging past a page edge moves the stamp onto the neighbouring page.
function movePageIfNeeded(stamp) {
  const rect = stamp.el.getBoundingClientRect();
  const cy = rect.top + rect.height / 2;
  const target = pages().find((p) => {
    const r = p.getBoundingClientRect();
    return cy >= r.top && cy <= r.bottom;
  });
  if (!target || target === stamp.page) return;
  const scale = scaleOf(target);
  const tr = target.getBoundingClientRect();
  stamp.x = Math.round((rect.left - tr.left) / scale);
  stamp.y = Math.round((rect.top - tr.top) / scale);
  stamp.page = target;
  target.append(stamp.el);
  place(stamp);
}

function startResize(e, stamp) {
  e.preventDefault();
  e.stopPropagation();
  const scale = scaleOf(stamp.page);
  const sx = e.clientX, ow = stamp.w, ratio = stamp.h / stamp.w;
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId);
  const move = (ev) => {
    stamp.w = Math.max(20, Math.round(ow + (ev.clientX - sx) / scale));
    stamp.h = Math.round(stamp.w * ratio);
    place(stamp);
  };
  const up = () => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', up);
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', up);
}

function startEditing(stamp) {
  const t = stamp.textEl;
  t.contentEditable = 'plaintext-only';
  t.focus();
  getSelection().selectAllChildren(t);
}

function stopEditing(stamp) {
  if (!stamp.textEl || !stamp.textEl.isContentEditable) return;
  stamp.textEl.removeAttribute('contenteditable');
  stamp.text = stamp.textEl.innerText.replace(/\n$/, '');
  if (!stamp.text.trim()) removeStamp(stamp);
}

function addText() {
  const stamp = addStamp({ kind: 'text', text: 'Text', fontSize: Number($('text-size').value) || 12, color: $('text-color').value });
  startEditing(stamp);
}

$('text-size').addEventListener('input', () => {
  const s = state.selected;
  if (!s || s.kind !== 'text') return;
  s.fontSize = Math.min(72, Math.max(6, Number($('text-size').value) || 12));
  s.textEl.style.fontSize = s.fontSize + 'pt';
});
$('text-color').addEventListener('input', () => {
  const s = state.selected;
  if (!s || s.kind !== 'text') return;
  s.color = $('text-color').value;
  s.textEl.style.color = s.color;
});

// Draws a text stamp to a PNG at 4x so it stays sharp when printed.
function textToPng(stamp) {
  const t = stamp.textEl;
  const style = getComputedStyle(t);
  const w = t.offsetWidth, h = t.offsetHeight;
  const k = 4;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(h * k);
  const ctx = c.getContext('2d');
  ctx.scale(k, k);
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.fillStyle = stamp.color;
  ctx.textBaseline = 'middle';
  const lineH = parseFloat(style.lineHeight);
  const padL = parseFloat(style.paddingLeft), padT = parseFloat(style.paddingTop);
  stamp.text.split('\n').forEach((line, i) => ctx.fillText(line, padL, padT + lineH * (i + 0.5)));
  return { png: c.toDataURL('image/png'), w, h };
}

// ---------- signature pad ----------

const pad = $('sign-pad');
const padCtx = pad.getContext('2d');
let padDirty = false;

// The remembered signature while the pad still shows it untouched. Placing it then uses
// this exact image, so reusing a signature never redraws (and softens) it.
let padSaved = null;

function clearPad() {
  padCtx.clearRect(0, 0, pad.width, pad.height);
  padDirty = false;
  padSaved = null;
}

function drawImageOnPad(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      clearPad();
      // Only pictures bigger than the pad are scaled down.
      const s = Math.min((pad.width * 0.95) / img.width, (pad.height * 0.95) / img.height, 1);
      const w = Math.round(img.width * s), h = Math.round(img.height * s);
      padCtx.drawImage(img, Math.round((pad.width - w) / 2), Math.round((pad.height - h) / 2), w, h);
      padDirty = true;
      resolve();
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

(function setupPad() {
  let last = null, mid = null;
  const pos = (e) => {
    const r = pad.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) };
  };
  padCtx.lineCap = 'round';
  padCtx.lineJoin = 'round';
  pad.addEventListener('pointerdown', (e) => {
    padSaved = null;
    pad.setPointerCapture(e.pointerId);
    last = mid = pos(e);
    padCtx.strokeStyle = '#1a2b6d';
    padCtx.lineWidth = 5;
    padCtx.beginPath();
    padCtx.arc(last.x, last.y, 2.5, 0, Math.PI * 2);
    padCtx.fillStyle = '#1a2b6d';
    padCtx.fill();
    padDirty = true;
  });
  pad.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = pos(e);
    const m = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
    padCtx.beginPath();
    padCtx.moveTo(mid.x, mid.y);
    padCtx.quadraticCurveTo(last.x, last.y, m.x, m.y);
    padCtx.stroke();
    last = p;
    mid = m;
  });
  const end = () => (last = null);
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
})();

// Crops the pad to the drawn area.
function trimmedPad() {
  const { width, height } = pad;
  const px = padCtx.getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const m = 6;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
  x1 = Math.min(width - 1, x1 + m); y1 = Math.min(height - 1, y1 + m);
  const c = document.createElement('canvas');
  c.width = x1 - x0 + 1;
  c.height = y1 - y0 + 1;
  c.getContext('2d').drawImage(pad, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  return { png: c.toDataURL('image/png'), w: c.width, h: c.height };
}

async function openSignature() {
  clearPad();
  const saved = await window.api.loadSignature();
  if (saved) {
    await drawImageOnPad(saved);
    const img = await loadImage(saved);
    padSaved = { png: saved, w: img.width, h: img.height };
  }
  $('sign-dialog').showModal();
}

$('sign-clear').onclick = clearPad;
$('sign-load').onclick = () => $('sign-file').click();
$('sign-file').onchange = () => {
  const f = $('sign-file').files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => drawImageOnPad(reader.result).then(() => (padSaved = null));
  reader.readAsDataURL(f);
  $('sign-file').value = '';
};
$('sign-dialog').addEventListener('close', async () => {
  if ($('sign-dialog').returnValue !== 'place') return;
  const sig = padSaved || (padDirty && trimmedPad());
  if (!sig) return toast('Draw or load a signature first.');
  if (!$('sign-remember').checked) window.api.storeSignature(null);
  else if (sig !== padSaved) window.api.storeSignature(sig.png);
  const w = 180;
  addStamp({ kind: 'image', png: sig.png, w, h: Math.round((w * sig.h) / sig.w) });
});

// ---------- saving ----------

const paraIndexOf = (p) => Number([...p.classList].map((c) => c.match(/^pv-para-(\d+)$/)).find(Boolean)[1]);

// Finds the body paragraph a stamp should hang from: the last one that starts on the
// stamp's page above the stamp (outside tables if possible), else the first on the page.
// A paragraph carried over from the previous page is skipped, since Word measures from
// where it starts.
function anchorFor(stamp) {
  const page = stamp.page;
  const scale = scaleOf(page);
  const pr = page.getBoundingClientRect();
  const article = page.querySelector('article');
  const colLeft = article ? (article.getBoundingClientRect().left - pr.left) / scale : 0;
  const all = Array.from(page.querySelectorAll('article p.pv-para'))
    .filter((p) => !p.closest('svg') && docEl.querySelector('p.pv-para-' + paraIndexOf(p)) === p);
  const plain = all.filter((p) => !p.closest('table'));
  const candidates = plain.length ? plain : all;
  if (!candidates.length) return null;
  const tops = candidates.map((p) => (p.getBoundingClientRect().top - pr.top) / scale);
  let k = 0;
  tops.forEach((t, i) => { if (t <= stamp.y) k = i; });
  return { paraIndex: paraIndexOf(candidates[k]), x: stamp.x - colLeft, y: stamp.y - tops[k] };
}

function collectStamps() {
  if (state.selected) stopEditing(state.selected);
  return state.stamps.map((s) => {
    const img = s.kind === 'text' ? textToPng(s) : { png: s.png, w: s.w, h: s.h };
    const a = anchorFor(s);
    if (!a) throw new Error('Could not find a paragraph to attach an item to on one of the pages.');
    return { ...a, ...img };
  });
}

async function saveDocx() {
  if (!state.path) return;
  let stamps;
  try {
    stamps = collectStamps();
  } catch (e) {
    return toast(e.message, 5000);
  }
  if (!stamps.length) return toast('Nothing to save yet. Add a signature or text first.');
  const target = await window.api.saveDialog(withoutExt(state.path) + ' (signed).docx', 'docx');
  if (!target) return;
  try {
    const out = await DocxEdit.applyStamps(state.data, stamps, { JSZip, DOMParser, XMLSerializer });
    await window.api.writeFile(target, out);
  } catch (e) {
    console.error(e);
    return toast('Saving failed: ' + e.message, 5000);
  }
  state.stamps = [];
  await openPath(target);
  toast('Saved ' + baseName(target));
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// Draws the items onto the picture at its full resolution.
async function saveImage() {
  if (state.selected) stopEditing(state.selected);
  if (!state.stamps.length) return toast('Nothing to save yet. Add a signature or text first.');
  const page = pages()[0];
  const ext = ['jpg', 'jpeg', 'webp'].includes(extOf(state.path)) ? extOf(state.path) : 'png';
  const target = await window.api.saveDialog(withoutExt(state.path) + ' (signed).' + ext, ext);
  if (!target) return;
  try {
    const img = await createImageBitmap(new Blob([state.data]));
    const k = img.width / page.offsetWidth;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    img.close();
    for (const s of state.stamps) {
      const { png, w, h } = s.kind === 'text' ? textToPng(s) : s;
      ctx.drawImage(await loadImage(png), s.x * k, s.y * k, w * k, h * k);
    }
    const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise((resolve) => c.toBlob(resolve, type, 0.95));
    await window.api.writeFile(target, new Uint8Array(await blob.arrayBuffer()));
  } catch (e) {
    console.error(e);
    return toast('Saving failed: ' + e.message, 5000);
  }
  state.stamps = [];
  await openPath(target);
  toast('Saved ' + baseName(target));
}

function save() {
  if (state.kind === 'docx') saveDocx();
  else if (state.kind === 'image') saveImage();
  else if (state.kind === 'pptx') toast('Presentations can be saved with Export PDF.');
}

async function exportPdf() {
  if (!state.path) return;
  const target = await window.api.saveDialog(withoutExt(state.path) + '.pdf', 'pdf');
  if (!target) return;
  if (state.selected) stopEditing(state.selected);
  select(null);
  const zoom = state.zoom;
  state.zoom = 1;
  applyZoom();
  const first = pages()[0];
  const height = parseFloat(getComputedStyle(first).minHeight) || first.offsetHeight;
  try {
    await window.api.printPdf(target, { width: first.offsetWidth / 96, height: height / 96 });
    toast('Exported ' + baseName(target));
  } catch (e) {
    toast('PDF export failed: ' + e.message, 5000);
  } finally {
    state.zoom = zoom;
    applyZoom();
  }
}

// ---------- wiring ----------

$('btn-open').onclick = openDialog;
$('btn-open-empty').onclick = openDialog;
$('btn-open-folder').onclick = openFolderDialog;
$('btn-open-folder-empty').onclick = openFolderDialog;
$('doc-filter').addEventListener('input', renderList);
$('btn-prev').onclick = () => stepFile(-1);
$('btn-next').onclick = () => stepFile(1);
$('btn-sign').onclick = openSignature;
$('btn-text').onclick = addText;
$('btn-save').onclick = save;
$('btn-pdf').onclick = exportPdf;
$('btn-zoom-in').onclick = () => zoomBy(0.1);
$('btn-zoom-out').onclick = () => zoomBy(-0.1);

viewer.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.stamp')) select(null);
});

viewer.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || !state.path) return;
  e.preventDefault();
  zoomBy(e.deltaY < 0 ? 0.1 : -0.1);
}, { passive: false });

document.addEventListener('keydown', (e) => {
  const el = document.activeElement;
  const editing = el && (el.isContentEditable || el.matches('input, textarea, select'));
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); openFolderDialog(); }
  else if (mod && e.key === 'o') { e.preventDefault(); openDialog(); }
  else if (mod && e.key === 's') { e.preventDefault(); save(); }
  else if (mod && e.key === 'p') { e.preventDefault(); exportPdf(); }
  else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(0.1); }
  else if (mod && e.key === '-') { e.preventDefault(); zoomBy(-0.1); }
  else if (mod && e.key === '0') { e.preventDefault(); state.zoom = 1; applyZoom(); }
  else if (e.key === 'Escape' && state.selected) { stopEditing(state.selected); select(null); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected && !editing) removeStamp(state.selected);
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.altKey && !editing && !state.selected && !$('sign-dialog').open) {
    e.preventDefault();
    stepFile(e.key === 'ArrowLeft' ? -1 : 1);
  }
});

// Links in documents: in-page anchors scroll, web and mail links open in the browser
// (via the main process), and anything else does nothing.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || a.getAttribute('href').startsWith('#')) return;
  e.preventDefault();
  if (/^(https?|mailto):/i.test(a.href)) window.open(a.href);
});

document.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
document.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  const files = Array.from(e.dataTransfer.files);
  const f = files.find((x) => kindOf(x.name)) || files[0];
  if (f) openAny(window.api.pathForFile(f));
});

window.addEventListener('beforeunload', (e) => {
  if (state.stamps.length) e.preventDefault();
});

window.api.onOpenPath(openAny);
setDocLoaded(false);
window.api.initialFile().then((p) => p && openAny(p));
