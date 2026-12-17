const $ = (id) => document.getElementById(id);
const docEl = $('doc');
const viewer = $('viewer');

const state = {
  path: null,
  kind: null,       // a key of FileTypes.KINDS
  cleanup: null,    // frees what the open file's renderer holds (blob URLs, slide viewer)
  view: null,       // hooks a renderer may give: onZoom() after zooming, beforePrint()
  root: null,       // folder opened with "Open folder"; the sidebar lists everything under it
  files: [],        // the paths the sidebar lists
  collapsed: new Set(), // folders folded shut in the sidebar, as paths relative to root
  data: null,       // original file bytes
  zoom: 1,
  fit: true,        // zoom follows the window until the user zooms by hand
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

function setDocLoaded(loaded) {
  document.querySelectorAll('.needs-doc').forEach((b) => (b.disabled = !loaded));
  $('empty').hidden = loaded;
  if (!loaded) {
    $('tools-sign').hidden = $('tools-save').hidden = false;
    $('tools-browser').hidden = true;
  }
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
async function renderImage(bytes, host, path) {
  // SVG needs its type to load; the other formats are recognised from their bytes.
  const svg = extOf(path) === 'svg';
  const url = URL.createObjectURL(new Blob([bytes], svg ? { type: 'image/svg+xml' } : {}));
  const img = new Image();
  img.draggable = false;
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  let w = img.naturalWidth || 800, h = img.naturalHeight || 600;
  // An SVG with only a viewBox reports a stand-in size; its viewBox is the real one.
  if (svg) {
    const root = new DOMParser().parseFromString(decodeText(bytes), 'image/svg+xml').documentElement;
    const box = root.viewBox?.baseVal;
    if (!root.hasAttribute('width') && box?.width) [w, h] = [box.width, box.height];
  }
  const k = Math.min(1, MAX_IMAGE_WIDTH / w);
  const page = document.createElement('div');
  page.className = 'pv-page pv-image';
  page.style.width = Math.round(w * k) + 'px';
  page.style.height = Math.round(h * k) + 'px';
  // Fitting never enlarges a picture past its own pixels. Drawings scale cleanly.
  page.dataset.maxZoom = svg ? 2 : 1 / k;
  page.append(img);
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  host.append(stack);
  return () => URL.revokeObjectURL(url);
}

// ---------- PDF ----------

const NODE_MODULES = new URL('../../node_modules/', location.href).href;
let pdfModule;
const loadPdf = () =>
  (pdfModule ||= import(NODE_MODULES + 'pdfjs-dist/build/pdf.min.mjs')
    .then((m) => {
      m.GlobalWorkerOptions.workerSrc = NODE_MODULES + 'pdfjs-dist/build/pdf.worker.min.mjs';
      return m;
    })
    .catch((e) => { pdfModule = null; throw e; }));

const PT = 96 / 72;  // CSS pixels per PDF point at 100%
const MAX_CANVAS_PIXELS = 16e6;

// Pages are laid out at once from their sizes, and drawn as they scroll near, so a
// 300-page file opens as fast as a 3-page one. Drawn pages are redrawn sharper after a
// zoom in. The text layer on top makes the text selectable.
async function renderPdf(bytes, host) {
  const pdfjs = await loadPdf();
  const task = pdfjs.getDocument({
    data: bytes.slice(),  // the worker takes ownership of what it's given; state.data is saved later
    cMapUrl: NODE_MODULES + 'pdfjs-dist/cmaps/',
    standardFontDataUrl: NODE_MODULES + 'pdfjs-dist/standard_fonts/',
    wasmUrl: NODE_MODULES + 'pdfjs-dist/wasm/',
    iccUrl: NODE_MODULES + 'pdfjs-dist/iccs/',
    isEvalSupported: false,
    enableXfa: false,
  });
  const doc = await task.promise;
  const stack = document.createElement('div');
  stack.className = 'pv-stack pv-pdf';
  const views = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: PT });
    const el = document.createElement('div');
    el.className = 'pv-page pv-pdf-page';
    el.style.width = Math.floor(viewport.width) + 'px';
    el.style.height = Math.floor(viewport.height) + 'px';
    el.style.setProperty('--total-scale-factor', PT);
    const canvas = document.createElement('canvas');
    el.append(canvas);
    stack.append(el);
    views.push({ page, viewport, el, canvas, res: 0, task: null, text: false });
    el.pdfView = views.at(-1);
  }
  host.append(stack);

  const sharpness = () => Math.min(4, devicePixelRatio * Math.max(1, state.zoom));
  async function draw(v, res = sharpness()) {
    res = Math.min(res, Math.sqrt(MAX_CANVAS_PIXELS / (v.viewport.width * v.viewport.height)));
    if (v.res >= res - 0.01) return;
    v.task?.cancel();
    const vp = v.page.getViewport({ scale: PT * res });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    v.res = res;
    v.task = v.page.render({ canvas, viewport: vp });
    try {
      await v.task.promise;
      v.canvas.replaceWith(canvas);  // swapped in whole, so a redraw never flashes blank
      v.canvas = canvas;
    } catch (e) {
      if (!(e instanceof pdfjs.RenderingCancelledException)) throw e;
    }
    if (!v.text) {
      v.text = true;
      const layer = document.createElement('div');
      layer.className = 'textLayer';
      v.el.append(layer);
      new pdfjs.TextLayer({ textContentSource: v.page.streamTextContent(), container: layer, viewport: v.viewport })
        .render().catch(() => layer.remove());
    }
  }

  const near = new Set();
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = e.target.pdfView;
      if (e.isIntersecting) { near.add(v); draw(v).catch(console.error); }
      else near.delete(v);
    }
  }, { root: viewer, rootMargin: '1200px 0px' });
  views.forEach((v) => seen.observe(v.el));

  return {
    cleanup: () => { seen.disconnect(); views.forEach((v) => v.task?.cancel()); task.destroy(); },
    onZoom: () => near.forEach((v) => draw(v).catch(console.error)),
    // Export PDF prints every page, so all of them must be drawn first.
    beforePrint: () => Promise.all(views.map((v) => draw(v, 2))),
  };
}

// Writes the items onto the original PDF, so its own text stays text. Each item goes in
// as a picture at the spot it was shown, turned to match a rotated page.
async function savePdf() {
  if (state.selected) stopEditing(state.selected);
  if (!state.stamps.length) return toast('Nothing to save yet. Add a signature or text first.');
  const target = await window.api.saveDialog(withoutExt(state.path) + ' (signed).pdf', 'pdf');
  if (!target) return;
  try {
    const { PDFDocument, degrees } = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
    const doc = await PDFDocument.load(state.data, { updateMetadata: false });
    for (const s of state.stamps) {
      const { page, viewport } = s.page.pdfView;
      const { png, w, h } = s.kind === 'text' ? textToPng(s) : s;
      const image = await doc.embedPng(dataUrlBytes(png));
      const [x, y] = viewport.convertToPdfPoint(s.x, s.y + h);  // the item's lower left corner
      doc.getPage(page.pageNumber - 1).drawImage(image, {
        x, y, width: w / PT, height: h / PT, rotate: degrees(viewport.rotation),
      });
    }
    await window.api.writeFile(target, await doc.save());
  } catch (e) {
    console.error(e);
    const locked = e.name === 'EncryptedPDFError' || /encrypt/i.test(e.message);
    return toast(locked
      ? 'This PDF is locked against changes. Use Export PDF to save a copy with your items.'
      : 'Saving failed: ' + e.message, 6000);
  }
  state.stamps = [];
  await openPath(target);
  toast('Saved ' + baseName(target));
}

const dataUrlBytes = (url) => Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));

// ---------- spreadsheets ----------

let xlsxModule;
const loadXlsx = () =>
  (xlsxModule ||= Promise.all([import(NODE_MODULES + 'xlsx/xlsx.mjs'), import(NODE_MODULES + 'xlsx/dist/cpexcel.full.mjs')])
    .then(([XLSX, cp]) => { XLSX.set_cptable(cp); return XLSX; })
    .catch((e) => { xlsxModule = null; throw e; }));

// A sheet this big is shown in part: a table of a million cells would freeze the window.
const MAX_CELLS = 250000;
const MAX_ROWS = 5000;

// View only: each sheet as a table, with the column letters and row numbers Excel shows,
// merged cells, column widths, and numbers formatted as the file says.
async function renderSheet(bytes, host, path) {
  const XLSX = await loadXlsx();
  const ext = extOf(path);
  // cellStyles is what makes SheetJS read column widths.
  const opts = { sheetRows: MAX_ROWS + 1, cellDates: true, cellStyles: true };
  const wb = ext === 'csv' || ext === 'tsv'
    ? XLSX.read(decodeText(bytes), { ...opts, type: 'string', FS: ext === 'tsv' ? '\t' : undefined })
    : XLSX.read(bytes, { ...opts, type: 'array' });
  if (!wb.SheetNames.length) throw new Error('No sheets');

  const view = document.createElement('div');
  view.className = 'pv-sheets';
  const tabs = document.createElement('div');
  tabs.className = 'sheet-tabs';
  tabs.role = 'tablist';
  const page = document.createElement('div');
  page.className = 'pv-page pv-sheet';
  const note = document.createElement('p');
  note.className = 'sheet-note';

  function show(name) {
    [...tabs.children].forEach((t) => t.setAttribute('aria-selected', t.dataset.name === name));
    const ws = wb.Sheets[name];
    const table = document.createElement('table');
    note.hidden = true;
    if (!ws['!ref']) {
      page.replaceChildren(Object.assign(document.createElement('p'), { className: 'sheet-empty', textContent: 'This sheet is empty.' }));
      return;
    }
    const range = XLSX.utils.decode_range(ws['!ref']);
    const cols = range.e.c - range.s.c + 1;
    const lastRow = Math.min(range.e.r, range.s.r + Math.floor(MAX_CELLS / cols) - 1, range.s.r + MAX_ROWS - 1);
    if (lastRow < range.e.r || (ws['!fullref'] && ws['!fullref'] !== ws['!ref'])) {
      note.hidden = false;
      note.textContent = `Showing the first ${(lastRow - range.s.r + 1).toLocaleString()} rows.`;
    }
    const covered = new Set();
    const spans = new Map();
    for (const m of ws['!merges'] || []) {
      spans.set(m.s.r + ',' + m.s.c, [m.e.r - m.s.r + 1, m.e.c - m.s.c + 1]);
      for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) covered.add(r + ',' + c);
    }
    const colgroup = document.createElement('colgroup');
    colgroup.append(document.createElement('col'));
    const head = document.createElement('tr');
    head.append(document.createElement('th'));
    for (let c = range.s.c; c <= range.e.c; c++) {
      const info = ws['!cols']?.[c];
      const col = document.createElement('col');
      // Files give widths in pixels, characters, or Excel's own units (about 7px each).
      const px = info?.wpx || (info?.wch && info.wch * 7 + 10) || (info?.width && info.width * 7 + 5) || 80;
      col.style.width = Math.max(40, Math.min(400, px)) + 'px';
      colgroup.append(col);
      const th = document.createElement('th');
      th.textContent = XLSX.utils.encode_col(c);
      head.append(th);
    }
    const rows = [head];
    for (let r = range.s.r; r <= lastRow; r++) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = r + 1;
      tr.append(th);
      for (let c = range.s.c; c <= range.e.c; c++) {
        if (covered.has(r + ',' + c)) continue;
        const td = document.createElement('td');
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell) {
          td.textContent = XLSX.utils.format_cell(cell);
          if (cell.t === 'n' || cell.t === 'd') td.className = 'num';
          if (cell.t === 'e') td.className = 'err';
        }
        const span = spans.get(r + ',' + c);
        if (span) [td.rowSpan, td.colSpan] = span;
        tr.append(td);
      }
      rows.push(tr);
    }
    table.append(colgroup, ...rows);
    page.replaceChildren(table);
  }

  for (const name of wb.SheetNames) {
    const tab = document.createElement('button');
    tab.role = 'tab';
    tab.dataset.name = name;
    tab.textContent = name;
    tab.onclick = () => show(name);
    tabs.append(tab);
  }
  tabs.hidden = wb.SheetNames.length < 2;
  view.append(tabs, note, page);
  host.append(view);
  show(wb.SheetNames[0]);
}

// ---------- text and Markdown ----------

const MAX_TEXT = 5 * 1024 * 1024;

// UTF-8 unless the file starts with a UTF-16 byte-order mark.
function decodeText(bytes) {
  const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(enc).decode(bytes);
}

let markdownIt;
async function renderText(bytes, host, path) {
  let text = decodeText(bytes.subarray(0, MAX_TEXT));
  if (bytes.length > MAX_TEXT) text += '\n\n[Only the first 5 MB is shown.]';
  const page = document.createElement('div');
  page.className = 'pv-page pv-text';
  // Web pages show as source: drawing them would run their scripts. Open in browser runs them.
  if (extOf(path) === 'txt' || kindOf(path) === 'html') {
    const pre = document.createElement('pre');
    pre.textContent = text;
    page.append(pre);
  } else {
    markdownIt ||= import(NODE_MODULES + 'markdown-it/dist/browser/markdown-it.esm.min.mjs')
      .then(({ default: MarkdownIt }) => new MarkdownIt({ html: false, linkify: true }));
    // html: false shows any HTML in the file as text, so a file can't add its own markup.
    page.innerHTML = (await markdownIt).render(text);
    page.classList.add('markdown');
    // Pictures would load from the app's own folder, not the file's; show their alt text.
    page.querySelectorAll('img').forEach((img) => img.replaceWith(`[${img.alt || 'image'}]`));
  }
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  host.append(stack);
}

const RENDERERS = { docx: renderDocx, pdf: renderPdf, pptx: renderPptx, sheet: renderSheet, image: renderImage, text: renderText, html: renderText };
const OPEN_FAILED = {
  docx: 'This file could not be opened. Only .docx files are supported (not old .doc).',
  pdf: 'This PDF could not be opened. It may be damaged or need a password.',
  pptx: 'This presentation could not be opened. Only .pptx files are supported (not old .ppt).',
  sheet: 'This spreadsheet could not be opened.',
  image: 'This image could not be opened.',
  text: 'This file could not be opened.',
  html: 'This file could not be opened.',
};

// What each kind of file can do. Spreadsheets and text are for reading only.
const CAN = {
  docx: { sign: true, save: 'Save DOCX', print: true },
  pdf: { sign: true, save: 'Save PDF', print: true },
  pptx: { sign: true, save: null, print: true },
  image: { sign: true, save: 'Save image', print: true },
  sheet: { sign: false, save: null, print: false },
  text: { sign: false, save: null, print: false },
  html: { sign: false, save: null, print: false },
};

// Each open, folder listing and close bumps these, so a slow open or listing that
// finishes after a newer one is dropped instead of replacing it.
let openSeq = 0;
let listSeq = 0;

// reload: the open file changed on disk; draw it again where the user was looking.
async function openPath(path, reload = false) {
  if (!path || !confirmDiscard()) return;
  const kind = kindOf(path);
  if (!kind) return toast('Paperview opens documents, PDFs, slides, spreadsheets, images and text files.', 4000);
  const seq = ++openSeq;
  const discarded = new Set(state.stamps);
  let bytes;
  try {
    bytes = await busy(window.api.readFile(path));
  } catch (e) {
    if (reload && /ENOENT|no such file/i.test(e.message)) return toast('This file was moved or deleted.', 5000);
    return toast('Could not read the file: ' + e.message, 4000);
  }
  if (seq !== openSeq) return;
  // Render off to the side so a file that fails to open leaves the current one in place.
  const stage = document.createElement('div');
  stage.className = 'stage';
  docEl.append(stage);
  let cleanup, view;
  try {
    // A renderer returns nothing, a cleanup function, or { cleanup, onZoom, beforePrint }.
    const r = await busy(RENDERERS[kind](bytes, stage, path));
    cleanup = typeof r === 'function' ? r : r?.cleanup;
    view = typeof r === 'object' ? r : null;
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
  state.view = view;
  stage.classList.remove('stage');
  if (!reload) stage.classList.add('arrived');
  const keep = { zoom: state.zoom, fit: state.fit, top: viewer.scrollTop, left: viewer.scrollLeft };
  docEl.replaceChildren(stage);
  window.api.clearCache();  // drop the previous file's decoded pictures

  state.path = path;
  state.kind = kind;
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
  } else {
    fit();
  }
  window.api.watchFile(path);
  if (!reload) reveal(path);
  refreshList();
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

// The sidebar: a folder tree under the opened folder (or the open file's own folder).
// Folders come first, then files, both in natural order. Any folder can be folded; opening
// a file unfolds the folders above it, as VS Code does. The filter shows only folders with
// matches, all expanded.
//
// A folder can hold tens of thousands of files, so the tree is kept as data (tree.rows)
// and only the rows in view are drawn, each 28px high. Laying out every row made each
// resize and each rebuild take hundreds of milliseconds.
const ROW = 28;
const tree = { rows: [], focus: -1 };

function renderList() {
  const filter = $('doc-filter');
  filter.hidden = !state.root;
  $('side-title').textContent = state.root ? `${baseName(state.root)} (${state.files.length})` : 'This folder';
  $('side-title').title = state.root || '';

  const root = trimSep(state.root || (state.path && dirName(state.path)) || '');
  const query = state.root ? filter.value.trim().toLowerCase() : '';
  const top = folderTree(state.files, root, query);

  // Only open folders are walked, so folding a big folder makes this cheap.
  const rows = [];
  (function walk(node, depth, prefix) {
    for (const [name, child] of node.dirs) {
      const key = prefix ? prefix + '/' + name : name;
      const open = Boolean(query) || !state.collapsed.has(key);
      rows.push({ folder: true, depth, key, name, count: child.count, open });
      if (open) walk(child, depth + 1, key);
    }
    for (const f of node.files) rows.push(f);
  })(top, 0, '');

  const list = $('doc-list');
  const hadFocus = list.contains(document.activeElement);
  const focused = tree.rows[tree.focus];
  tree.rows = rows;
  const current = rows.findIndex((r) => r.path === state.path);
  // The row that takes Tab focus: a folder that had it, else the open file, else the
  // row that had it, else the first. Focus on a file moves with the open file, so
  // stepping with ← → carries it along.
  const same = focused ? rows.findIndex((r) => r.key === focused.key) : -1;
  tree.focus = focused?.folder && same >= 0 ? same : current >= 0 ? current : same >= 0 ? same : rows.length ? 0 : -1;
  list.dataset.empty = rows.length ? '' : state.root ? (query ? 'No matches.' : 'No documents or images here.') : '';
  list.style.height = (rows.length || (list.dataset.empty ? 1 : 0)) * ROW + 'px';
  if (current >= 0) scrollRowIntoView(current);
  drawRows(true);
  if (hadFocus && tree.focus >= 0) focusRow(tree.focus);
  fillHiddenList();
  updateStepButtons();
}

// The files as a tree of folders, each sorted once. Rebuilt only when the files, the
// opened folder or the filter change; folding and opening files reuse it.
let treeCache = {};
function folderTree(files, root, query) {
  if (treeCache.files === files && treeCache.root === root && treeCache.query === query) return treeCache.top;
  const top = { dirs: new Map(), files: [], count: 0 };
  for (const f of files) {
    const rel = f.slice(root.length + 1);
    if (query && !rel.toLowerCase().includes(query)) continue;
    const parts = rel.split(/[\\/]/);
    let node = top;
    node.count++;
    for (let i = 0; i < parts.length - 1; i++) {
      let child = node.dirs.get(parts[i]);
      if (!child) node.dirs.set(parts[i], (child = { dirs: new Map(), files: [], count: 0 }));
      node = child;
      node.count++;
    }
    const name = parts.at(-1);
    const dot = name.lastIndexOf('.');
    node.files.push({ folder: false, key: f, path: f, name: dot > 0 ? name.slice(0, dot) : name, ext: dot > 0 ? name.slice(dot) : '', full: name });
  }
  // order: every file in the order the tree shows them with all folders open.
  const order = [];
  (function sort(node, depth) {
    node.dirs = new Map([...node.dirs].sort((a, b) => byName(a[0], b[0])));
    node.files.sort((a, b) => byName(a.full, b.full));
    for (const child of node.dirs.values()) sort(child, depth + 1);
    for (const f of node.files) { f.depth = depth; order.push(f.path); }
  })(top, 0);
  treeCache = { files, root, query, top, order };
  return top;
}

function rowElement(r, i) {
  const li = document.createElement('li');
  li.className = r.folder ? 'folder' : 'file';
  li.style.setProperty('--depth', r.depth);
  li.style.top = i * ROW + 'px';
  li.dataset.index = i;
  li.role = 'treeitem';
  li.setAttribute('aria-level', r.depth + 1);
  li.tabIndex = i === tree.focus ? 0 : -1;
  li.title = r.folder ? r.key : r.path;
  if (r.folder) {
    li.setAttribute('aria-expanded', r.open);
    li.innerHTML = `${icon('chevron', 'chev')}<span class="name"></span><span class="count">${r.count}</span>`;
    li.querySelector('.name').textContent = r.name;
  } else {
    li.innerHTML = `${icon(kindOf(r.path))}<span class="label"><span class="name"></span><span class="ext"></span></span>`;
    li.querySelector('.name').textContent = r.name;
    li.querySelector('.ext').textContent = r.ext;
    if (r.path === state.path) li.classList.add('current');
  }
  return li;
}

// Draws the rows in view plus a screen's worth either side, and the focused row wherever
// it is, so Tab always has a row to land on. As in VS Code's list, scrolling only adds the
// rows coming into view and removes the ones leaving; rebuild redraws all after a change.
const drawn = new Map();  // row index -> its <li>
function drawRows(rebuild = false) {
  const side = $('sidebar');
  const list = $('doc-list');
  if (rebuild) {
    drawn.clear();
    list.replaceChildren();
  }
  const from = Math.max(0, Math.floor((side.scrollTop - list.offsetTop) / ROW) - 30);
  const to = Math.min(tree.rows.length, Math.ceil((side.scrollTop + side.clientHeight - list.offsetTop) / ROW) + 30);
  const want = (i) => (i >= from && i < to) || i === tree.focus;
  for (const [i, li] of drawn) if (!want(i)) { li.remove(); drawn.delete(i); }
  const add = [];
  for (let i = from; i < to; i++) if (!drawn.has(i)) add.push(i);
  if (tree.focus >= 0 && !drawn.has(tree.focus) && !add.includes(tree.focus)) add.push(tree.focus);
  for (const i of add) {
    const li = rowElement(tree.rows[i], i);
    drawn.set(i, li);
    list.append(li);
  }
  for (const [i, li] of drawn) li.tabIndex = i === tree.focus ? 0 : -1;
}

function scrollRowIntoView(i) {
  const side = $('sidebar');
  const y = $('doc-list').offsetTop + i * ROW;
  if (y < side.scrollTop + ROW) side.scrollTop = y - ROW;
  else if (y + ROW > side.scrollTop + side.clientHeight - ROW) side.scrollTop = y + 2 * ROW - side.clientHeight;
}

function focusRow(i) {
  if (!tree.rows[i]) return;
  tree.focus = i;
  scrollRowIntoView(i);
  drawRows();
  $('doc-list').querySelector(`[data-index="${i}"]`)?.focus({ preventScroll: true });
}

// A click, Enter or Space on a row: a folder folds or unfolds, a file opens.
function activateRow(i) {
  const r = tree.rows[i];
  if (!r) return;
  tree.focus = i;
  if (r.folder) {
    if (state.collapsed.has(r.key)) state.collapsed.delete(r.key);
    else state.collapsed.add(r.key);
    renderList();
  } else if (r.path !== state.path) {
    openPath(r.path);
  }
}

// Arrow keys in the file list: up and down move, Enter opens. On a folder, right and left
// unfold and fold it; on a file they step to the next or previous file, as everywhere
// else. Typing a letter jumps to the next row starting with it.
function onTreeKey(e) {
  const li = e.target.closest('[role=treeitem]');
  if (!li || e.ctrlKey || e.metaKey || e.altKey) return;
  const rows = tree.rows;
  const i = Number(li.dataset.index);
  const r = rows[i];
  switch (e.key) {
    case 'ArrowDown': focusRow(i + 1); break;
    case 'ArrowUp': i === 0 && state.root ? focusFilter() : focusRow(i - 1); break;
    case 'Home': focusRow(0); break;
    case 'End': focusRow(rows.length - 1); break;
    case 'PageDown': focusRow(Math.min(rows.length - 1, i + 10)); break;
    case 'PageUp': focusRow(Math.max(0, i - 10)); break;
    case 'Enter':
    case ' ': activateRow(i); break;
    case 'ContextMenu': showFolderMenu(r, li); break;
    case 'F10': if (!e.shiftKey) return; showFolderMenu(r, li); break;
    case 'ArrowRight':
      if (!r.folder) return;
      if (!r.open) activateRow(i);
      else if (rows[i + 1]?.depth > r.depth) focusRow(i + 1);
      break;
    case 'ArrowLeft': {
      if (!r.folder) return;
      // While filtering, every folder with a match stays open.
      if (r.open && !$('doc-filter').value) activateRow(i);
      else focusRow(rows.slice(0, i).findLastIndex((x) => x.depth < r.depth));
      break;
    }
    default: {
      if (e.key.length !== 1 || !/\S/.test(e.key)) return;
      const k = e.key.toLowerCase();
      const order = [...rows.keys()].slice(i + 1).concat([...rows.keys()].slice(0, i));
      const hit = order.find((j) => rows[j].name.toLowerCase().startsWith(k));
      if (hit !== undefined) focusRow(hit);
    }
  }
  e.preventDefault();
  e.stopPropagation();
}

// ---------- card view ----------

// A full-window grid of one folder at a time, like Explorer's large icons: subfolders as
// cards with their file counts, files as cards with a preview. Showing one level keeps it
// quick in a tree of tens of thousands of files; search looks through all of them.
const cards = { key: '', items: [], focus: 0 };
const MAX_CARDS = 1500;

const cardsRoot = () => trimSep(state.root || (state.path && dirName(state.path)) || '');

function openCards() {
  if (!state.root && !state.path) return toast('Open a folder first.');
  const root = cardsRoot();
  // Start in the open file's folder.
  cards.key = state.path && isInside(state.path, root)
    ? state.path.slice(root.length + 1).split(/[\\/]/).slice(0, -1).join('/')
    : '';
  $('cards-search').value = '';
  $('cards-dialog').showModal();
  drawCards();
  $('cards-grid').querySelector('.card.current, .card')?.focus();
}

function drawCards() {
  const root = cardsRoot();
  const top = folderTree(state.files, root, '');
  const query = $('cards-search').value.trim().toLowerCase();
  let node = top;
  for (const part of cards.key ? cards.key.split('/') : []) node = node?.dirs.get(part);
  if (!node) [node, cards.key] = [top, ''];

  // The path: the opened folder, then each folder down to this one, each one clickable.
  const crumbs = [['', baseName(root) || root], ...cards.key.split('/').filter(Boolean)
    .map((part, i, all) => [all.slice(0, i + 1).join('/'), part])];
  $('cards-path').replaceChildren(...crumbs.flatMap(([key, name], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.onclick = () => enterCardFolder(key);
    return i ? [Object.assign(document.createElement('span'), { textContent: '›', className: 'sep' }), b] : [b];
  }));
  $('cards-path').hidden = Boolean(query);

  let items;
  if (query) {
    items = (treeCache.order || [])
      .filter((p) => p.slice(root.length + 1).toLowerCase().includes(query))
      .map((p) => ({ folder: false, path: p, name: baseName(p), where: dirName(p).slice(root.length + 1) || baseName(root) }));
  } else {
    items = [
      ...[...node.dirs].map(([name, child]) => ({ folder: true, name, key: cards.key ? cards.key + '/' + name : name, count: child.count })),
      ...node.files.map((f) => ({ folder: false, path: f.path, name: f.full })),
    ];
  }
  $('cards-note').hidden = items.length <= MAX_CARDS && items.length > 0;
  $('cards-note').textContent = !items.length ? (query ? 'No files match.' : 'This folder is empty.')
    : `Showing ${MAX_CARDS.toLocaleString()} of ${items.length.toLocaleString()}. Search to narrow them down.`;
  cards.items = items.slice(0, MAX_CARDS);
  cards.focus = Math.max(0, cards.items.findIndex((it) => it.path === state.path));
  thumbsSeen.disconnect();
  $('cards-grid').replaceChildren(...cards.items.map(cardElement));
  $('cards-grid').scrollTop = 0;
}

function cardElement(it, i) {
  const card = document.createElement('div');
  card.className = 'card ' + (it.folder ? 'folder' : 'file kind-' + kindOf(it.path));
  card.tabIndex = i === cards.focus ? 0 : -1;
  card.dataset.index = i;
  card.role = 'button';
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  thumb.innerHTML = icon(it.folder ? 'folder' : kindOf(it.path));
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = it.name;
  const sub = document.createElement('div');
  sub.className = 'sub';
  sub.textContent = it.folder ? (it.count === 1 ? '1 file' : `${it.count.toLocaleString()} files`) : it.where || extOf(it.path).toUpperCase();
  card.append(thumb, name, sub);
  card.title = it.folder ? it.key : it.path;
  if (it.folder) {
    const hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'hide';
    hide.tabIndex = -1;
    hide.title = 'Hide this folder (Ctrl+H)';
    hide.setAttribute('aria-label', 'Hide ' + it.name);
    hide.innerHTML = icon('eyeOff');
    card.append(hide);
  } else {
    if (it.path === state.path) card.classList.add('current');
    if (THUMB_KINDS.has(kindOf(it.path))) {
      card.thumbPath = it.path;
      thumbsSeen.observe(card);
    }
  }
  return card;
}

function enterCardFolder(key) {
  $('cards-search').value = '';
  cards.key = key;
  drawCards();
  $('cards-grid').querySelector('.card')?.focus();
}

function activateCard(i) {
  const it = cards.items[i];
  if (!it) return;
  if (it.folder) return enterCardFolder(it.key);
  $('cards-dialog').close();
  if (it.path !== state.path) openPath(it.path);
}

function hideCardFolder(i, how) {
  const it = cards.items[i];
  if (!it?.folder) return;
  hideFolder(how, it);
  drawCards();
  $('cards-grid').querySelector(`[data-index="${Math.min(i, cards.items.length - 1)}"]`)?.focus();
}

// Arrow keys move through the grid by its columns; Enter opens; Backspace goes up a folder.
function onCardsKey(e) {
  const card = e.target.closest('.card');
  const grid = $('cards-grid');
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'h') {
    e.preventDefault();
    if (card) hideCardFolder(Number(card.dataset.index), e.shiftKey ? 'name' : 'path');
    return;
  }
  if (e.target === $('cards-search')) {
    if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); grid.querySelector('.card')?.focus(); }
    return;
  }
  if (!card) return;
  const i = Number(card.dataset.index);
  const all = [...grid.children];
  const cols = Math.max(1, all.filter((c) => c.offsetTop === all[0].offsetTop).length);
  const go = (j) => {
    const next = grid.querySelector(`[data-index="${j}"]`);
    if (!next) return;
    card.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  };
  switch (e.key) {
    case 'ArrowRight': go(i + 1); break;
    case 'ArrowLeft': go(i - 1); break;
    case 'ArrowDown': go(Math.min(cards.items.length - 1, i + cols)); break;
    case 'ArrowUp': i < cols ? $('cards-search').focus() : go(i - cols); break;
    case 'Home': go(0); break;
    case 'End': go(cards.items.length - 1); break;
    case 'Enter':
    case ' ': activateCard(i); break;
    case 'Backspace': if (cards.key) enterCardFolder(cards.key.split('/').slice(0, -1).join('/')); break;
    case 'ContextMenu': showFolderMenu(cards.items[i], card); break;
    case 'F10': if (!e.shiftKey) return; showFolderMenu(cards.items[i], card); break;
    default:
      // Typing searches.
      if (e.key.length !== 1 || mod || e.altKey) return;
      $('cards-search').focus();
      return;
  }
  e.preventDefault();
}

// Previews: a picture's own pixels, or the first page of a PDF, shrunk to 320px. Made
// as cards scroll into view, three at a time, and kept for the session.
const THUMB_KINDS = new Set(['image', 'pdf']);
const thumbCache = new Map();
const thumbQueue = [];
let thumbsRunning = 0;
const thumbsSeen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    thumbsSeen.unobserve(e.target);
    thumbQueue.push(e.target);
  }
  pumpThumbs();
}, { root: $('cards-grid'), rootMargin: '400px 0px' });

function pumpThumbs() {
  while (thumbsRunning < 3 && thumbQueue.length) {
    const card = thumbQueue.shift();
    if (!card.isConnected) continue;
    thumbsRunning++;
    thumbFor(card.thumbPath)
      .then((url) => {
        if (!url || !card.isConnected) return;
        const img = new Image();
        img.src = url;
        img.alt = '';
        card.querySelector('.thumb').replaceChildren(img);
        card.classList.add('has-thumb');
      })
      .catch(() => {})
      .finally(() => { thumbsRunning--; pumpThumbs(); });
  }
}

async function thumbFor(path) {
  if (thumbCache.has(path)) return thumbCache.get(path);
  const bytes = await window.api.readPreview(path);
  if (!bytes) return null;
  const c = document.createElement('canvas');
  const W = 320;
  if (kindOf(path) === 'pdf') {
    const pdfjs = await loadPdf();
    const task = pdfjs.getDocument({
      data: bytes, isEvalSupported: false, enableXfa: false,
      cMapUrl: NODE_MODULES + 'pdfjs-dist/cmaps/', standardFontDataUrl: NODE_MODULES + 'pdfjs-dist/standard_fonts/',
      wasmUrl: NODE_MODULES + 'pdfjs-dist/wasm/', iccUrl: NODE_MODULES + 'pdfjs-dist/iccs/',
    });
    const doc = await task.promise;
    try {
      const page = await doc.getPage(1);
      const vp = page.getViewport({ scale: W / page.getViewport({ scale: 1 }).width });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      await page.render({ canvas: c, viewport: vp }).promise;
    } finally {
      task.destroy();
    }
  } else {
    const url = URL.createObjectURL(new Blob([bytes], extOf(path) === 'svg' ? { type: 'image/svg+xml' } : {}));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 320, h = img.naturalHeight || 240;
      const k = Math.min(1, W / w, W / h);
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85));
  const url = URL.createObjectURL(blob);
  thumbCache.set(path, url);
  // Keep the newest 600.
  if (thumbCache.size > 600) {
    const [old, oldUrl] = thumbCache.entries().next().value;
    URL.revokeObjectURL(oldUrl);
    thumbCache.delete(old);
  }
  return url;
}

// ---------- hiding folders ----------

// Folders the user hid from the file list: every folder with a name ("dist", "venv"), or
// one folder by its full path. They're skipped when a folder is read, so hiding a big
// one also makes opening its parent faster.
function hiddenFolders() {
  try {
    const h = JSON.parse(localStorage.getItem('hiddenFolders'));
    return { names: h?.names || [], paths: h?.paths || [] };
  } catch {
    return { names: [], paths: [] };
  }
}

const saveHidden = (h) => localStorage.setItem('hiddenFolders', JSON.stringify(h));

// The path of a folder row, from the opened folder and the row's key ("a/b").
const folderPath = (key) => trimSep(state.root) + '\\' + key.split('/').join('\\');

function isHiddenFile(f, h) {
  const lower = f.toLowerCase();
  if (h.paths.some((p) => lower.startsWith(p.toLowerCase() + '\\'))) return true;
  const dirs = f.slice(trimSep(state.root || '').length + 1).split(/[\\/]/).slice(0, -1);
  return dirs.some((d) => h.names.some((n) => n.toLowerCase() === d.toLowerCase()));
}

function hideFolder(how, r) {
  const h = hiddenFolders();
  if (how === 'name' && !h.names.some((n) => n.toLowerCase() === r.name.toLowerCase())) h.names.push(r.name);
  if (how === 'path') h.paths.push(folderPath(r.key));
  saveHidden(h);
  state.files = state.files.filter((f) => !isHiddenFile(f, h));
  if (state.path && state.root && isHiddenFile(state.path, h)) closeFile();
  renderList();
  toast(how === 'name' ? `Folders named "${r.name}" are hidden.` : `"${r.name}" is hidden.`);
}

async function showHiddenAgain(kind, value) {
  const h = hiddenFolders();
  h[kind] = h[kind].filter((x) => x !== value);
  saveHidden(h);
  fillHiddenList();
  if (state.root && (await loadFiles(state.root, true))) renderList();
}

// The hide menu for a folder ({ name, key }), from the file list or the card view. Inside
// the card view it has to live in that dialog: a modal dialog blocks everything outside.
let menuReturn = null;
function showFolderMenu(r, anchor, x, y) {
  if (!r?.folder || !state.root) return;
  const menu = $('folder-menu');
  menuReturn = document.activeElement;
  (anchor.closest('dialog') || document.body).append(menu);
  menu.querySelector('[data-how="path"]').textContent = `Hide "${r.name}"`;
  menu.querySelector('[data-how="name"]').textContent = `Hide every folder named "${r.name}"`;
  menu.onclick = (e) => {
    const how = e.target.closest('button')?.dataset.how;
    if (!how) return;
    closeMenu();
    hideFolder(how, r);
    if ($('cards-dialog').open) drawCards();
  };
  menu.hidden = false;
  const box = anchor.getBoundingClientRect();
  menu.style.left = Math.min(x ?? box.left + 24, innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = Math.min(y ?? box.bottom, innerHeight - menu.offsetHeight - 8) + 'px';
  menu.querySelector('button').focus();
}

const closeMenu = () => ($('folder-menu').hidden = true);

function fillHiddenList() {
  const h = hiddenFolders();
  const items = [
    ...h.names.map((n) => ['names', n, `Every folder named "${n}"`]),
    ...h.paths.map((p) => ['paths', p, p]),
  ].map(([kind, value, text]) => {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = text;
    const show = document.createElement('button');
    show.type = 'button';
    show.textContent = 'Show again';
    show.onclick = () => showHiddenAgain(kind, value);
    li.append(label, show);
    return li;
  });
  $('hidden-items').replaceChildren(...items);
  $('hidden-empty').hidden = items.length > 0;
  const count = items.length;
  $('hidden-note').hidden = !count || !state.root;
  $('hidden-note').textContent = count === 1 ? '1 hidden folder' : `${count} hidden folders`;
}

function focusFilter() {
  if (!state.root) return focusRow(Math.max(0, tree.focus));
  setSidebar(true);
  $('doc-filter').focus();
  $('doc-filter').select();
}

// In the filter: Down goes into the list, Enter opens the first match, Esc clears.
function onFilterKey(e) {
  const filter = $('doc-filter');
  if (e.key === 'ArrowDown' && tree.rows.length) focusRow(0);
  else if (e.key === 'Enter') activateRow(tree.rows.findIndex((r) => !r.folder));
  else if (e.key === 'Escape' && filter.value) { filter.value = ''; renderList(); }
  else if (e.key === 'Escape') tree.rows.length ? focusRow(Math.max(0, tree.focus)) : filter.blur();
  else return;
  e.preventDefault();
  e.stopPropagation();
}

// The files before and after the open one, in the order the sidebar shows them (filter
// included). Files in folded folders are skipped, even when the open file is one of them.
function neighbours() {
  const shown = new Set(tree.rows.filter((r) => !r.folder).map((r) => r.path));
  const order = treeCache.order || [];
  const i = order.indexOf(state.path);
  if (i < 0) return { prev: null, next: null };
  let prev = null, next = null;
  for (let j = i - 1; j >= 0 && !prev; j--) if (shown.has(order[j])) prev = order[j];
  for (let j = i + 1; j < order.length && !next; j++) if (shown.has(order[j])) next = order[j];
  return { prev, next };
}

// Unfolds the folders above a file, so opening it shows it in the list.
function reveal(path) {
  if (!state.root || !isInside(path, state.root)) return;
  const parts = path.slice(trimSep(state.root).length + 1).split(/[\\/]/).slice(0, -1);
  for (let n = 1; n <= parts.length; n++) state.collapsed.delete(parts.slice(0, n).join('/'));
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
  if (!listed) return toast('That folder could not be read.');
  state.root = dir;
  setSidebar(true);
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

// ---------- WSL folders ----------

// A picker like an editor's: the Linux path is typed, with the folders under it listed to
// pick from. The chosen folder opens through \\wsl.localhost, as any Windows folder would.
const wsl = { distros: [], distro: null, home: '/', dirs: new Map(), choices: [], pick: 0 };
const wslUnc = (distro, linux) => `\\\\wsl.localhost\\${distro}` + (linux.replace(/\/+$/, '') || '/').replace(/\//g, '\\');

async function findWsl() {
  wsl.distros = await window.api.wslDistros();
  $('btn-wsl').hidden = $('btn-wsl-empty').hidden = !wsl.distros.length;
}

async function openWslPicker() {
  if (!wsl.distros.length) return toast('No WSL distributions are installed.');
  wsl.dirs.clear();
  const saved = localStorage.getItem('wslDistro');
  $('wsl-dialog').showModal();
  if (wsl.distros.length > 1 && !wsl.distros.includes(saved)) return showDistros();
  pickDistro(wsl.distros.includes(saved) ? saved : wsl.distros[0]);
}

function showDistros() {
  wsl.distro = null;
  $('wsl-distro').hidden = true;
  $('wsl-path').value = '';
  $('wsl-path').placeholder = 'Pick a distribution';
  $('wsl-path').focus();
  listWsl(wsl.distros.map((name) => ({ name, label: name, distro: true })));
}

async function pickDistro(name) {
  wsl.distro = name;
  localStorage.setItem('wslDistro', name);
  $('wsl-distro').hidden = false;
  $('wsl-distro').textContent = name;
  $('wsl-distro').disabled = wsl.distros.length < 2;
  const input = $('wsl-path');
  input.placeholder = 'Starting ' + name + '…';
  input.value = '';
  input.focus();
  const home = await busy(window.api.wslHome(name));
  if (wsl.distro !== name) return;
  wsl.home = home;
  input.placeholder = home;
  input.value = (localStorage.getItem('wslPath:' + name) || home).replace(/\/?$/, '/');
  updateWsl();
}

// The typed path splits into the folder to list and the start of a name to match.
async function updateWsl() {
  const input = $('wsl-path');
  const distro = wsl.distro;
  if (!distro) {
    const q = input.value.trim().toLowerCase();
    return listWsl(wsl.distros.filter((n) => n.toLowerCase().includes(q)).map((name) => ({ name, label: name, distro: true })));
  }
  const typed = input.value;
  let value = typed.replace(/^~(?=\/|$)/, wsl.home);
  if (!value.startsWith('/')) value = '/' + value;
  const cut = value.lastIndexOf('/') + 1;
  const dir = value.slice(0, cut);
  const part = value.slice(cut).toLowerCase();
  if (!wsl.dirs.has(distro + dir)) {
    wsl.dirs.set(distro + dir, busy(window.api.listDirs(wslUnc(distro, dir))));
  }
  const names = await wsl.dirs.get(distro + dir);
  if (wsl.distro !== distro || input.value !== typed) return;  // typed on meanwhile
  const hidden = part.startsWith('.');
  const matches = (names || [])
    .filter((n) => (hidden || !n.startsWith('.')) && n.toLowerCase().startsWith(part))
    .sort(byName)
    .map((n) => ({ path: dir + n, label: n + '/' }));
  const here = { path: dir, label: 'Open ' + (dir.replace(/\/$/, '') || '/'), here: true };
  const empty = !names ? `There is no folder ${dir}` : `No folder in ${dir} starts with "${value.slice(cut)}"`;
  listWsl(names ? (part ? matches : [here, ...matches]) : [], empty);
}

function listWsl(choices, empty = '') {
  wsl.choices = choices;
  wsl.pick = 0;
  const items = choices.map((c, i) => {
    const li = document.createElement('li');
    li.role = 'option';
    li.className = c.here ? 'here' : '';
    li.textContent = c.label;
    li.onpointerdown = (e) => e.preventDefault();  // keep focus in the input
    li.onclick = () => (c.distro || c.here ? chooseWsl(i) : enterWsl(i));
    li.ondblclick = () => chooseWsl(i);
    return li;
  });
  if (!items.length && empty) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = empty;
    items.push(li);
  }
  $('wsl-list').replaceChildren(...items);
  markWsl();
}

function markWsl() {
  [...$('wsl-list').children].forEach((li, i) => li.setAttribute('aria-selected', i === wsl.pick && !li.classList.contains('none')));
  $('wsl-list').children[wsl.pick]?.scrollIntoView({ block: 'nearest' });
}

// Tab, or a click on a folder: go into it and list what's inside.
function enterWsl(i = wsl.pick) {
  const c = wsl.choices[i];
  if (!c) return;
  if (c.distro) return pickDistro(c.name);
  $('wsl-path').value = c.path.replace(/\/?$/, '/');
  updateWsl();
}

// Enter, or a double-click: open the folder.
function chooseWsl(i = wsl.pick) {
  const c = wsl.choices[i];
  if (c?.distro) return pickDistro(c.name);
  const path = c ? c.path : $('wsl-path').value;
  const distro = wsl.distro;
  if (!distro || !path) return;
  localStorage.setItem('wslPath:' + distro, path.replace(/\/?$/, '/'));
  $('wsl-dialog').close();
  openFolder(wslUnc(distro, path));
}

$('wsl-path').addEventListener('input', updateWsl);
$('wsl-path').addEventListener('keydown', (e) => {
  const n = wsl.choices.length;
  if (e.key === 'ArrowDown' && n) wsl.pick = (wsl.pick + 1) % n;
  else if (e.key === 'ArrowUp' && n) wsl.pick = (wsl.pick - 1 + n) % n;
  else if (e.key === 'Tab' && !e.shiftKey) enterWsl();
  else if (e.key === 'Enter') chooseWsl();
  else if (e.key === 'Backspace' && !$('wsl-path').value && wsl.distros.length > 1) showDistros();
  else return;
  e.preventDefault();
  markWsl();
});
$('wsl-distro').onclick = showDistros;
$('wsl-dialog').addEventListener('click', (e) => e.target === $('wsl-dialog') && $('wsl-dialog').close());

function closeFile() {
  if (!state.path || !confirmDiscard()) return;
  openSeq++;
  state.cleanup?.();
  Object.assign(state, { path: null, kind: null, cleanup: null, view: null, data: null, stamps: [], selected: null });
  window.api.watchFile(null);
  docEl.replaceChildren();
  docEl.style.paddingTop = '';
  document.title = 'Paperview';
  $('text-bar').hidden = true;
  $('empty-msg').textContent = state.root && state.files.length
    ? 'Pick a file from the list on the left.'
    : 'Open a document, slides, an image or a folder, or drop one here.';
  setDocLoaded(false);
  renderList();
}

// F5: read the open file and the folder again.
async function rereadFolder() {
  if (state.path) await openPath(state.path, true);
  const dir = state.root || (state.path && dirName(state.path));
  if (!dir || !(await loadFiles(dir, Boolean(state.root)))) return;
  renderList();
  toast('Read again.', 1500);
}

// ---------- the file list: showing, hiding, resizing ----------

const SIDEBAR_WIDTH = 250;
function setSidebar(shown) {
  document.body.classList.toggle('side-hidden', !shown);
  $('btn-sidebar').setAttribute('aria-pressed', shown);
  localStorage.setItem('sidebarHidden', shown ? '' : '1');
}
const sidebarShown = () => !document.body.classList.contains('side-hidden');

// Set on the sidebar itself: a variable on <body> would restyle the whole page each move.
function setSidebarWidth(w, keep = true) {
  w = Math.round(Math.min(Math.max(w, 180), Math.min(560, innerWidth - 320)));
  $('sidebar').style.setProperty('--side-w', w + 'px');
  if (keep) localStorage.setItem('sidebarWidth', w);
}

(function setupSidebar() {
  setSidebarWidth(Number(localStorage.getItem('sidebarWidth')) || SIDEBAR_WIDTH);
  setSidebar(!localStorage.getItem('sidebarHidden'));
  // No animation on the first paint, only when toggled.
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('animate')));
  const edge = $('sidebar-edge');
  edge.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    edge.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const left = $('sidebar').getBoundingClientRect().left;
    const move = (ev) => setSidebarWidth(ev.clientX - left, false);
    edge.addEventListener('pointermove', move);
    edge.addEventListener('pointerup', (ev) => {
      edge.removeEventListener('pointermove', move);
      document.body.classList.remove('resizing');
      setSidebarWidth(ev.clientX - left);
    }, { once: true });
  });
  edge.addEventListener('dblclick', () => setSidebarWidth(SIDEBAR_WIDTH));
  edge.tabIndex = 0;
  edge.addEventListener('keydown', (e) => {
    const w = $('sidebar').offsetWidth;
    if (e.key === 'ArrowLeft') setSidebarWidth(w - 20);
    else if (e.key === 'ArrowRight') setSidebarWidth(w + 20);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
})();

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

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 4;
// Fitting stops here, so a short document doesn't turn into poster-size text.
const FIT_LIMIT = { docx: 1.5, pdf: 1.5, pptx: 2 };

// Zooms to z, keeping the content under (x, y) in the viewer where it was.
function applyZoom(z = state.zoom, x = viewer.clientWidth / 2, y = 0) {
  const old = state.zoom;
  const left = (viewer.scrollLeft + x) / old;
  const top = (viewer.scrollTop + y - centerPad()) / old;
  state.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  docEl.style.zoom = state.zoom;
  $('btn-fit').textContent = Math.round(state.zoom * 100) + '%';
  $('btn-fit').classList.toggle('fitted', state.fit);
  centre();
  viewer.scrollLeft = left * state.zoom - x;
  viewer.scrollTop = top * state.zoom + centerPad() - y;
  clearTimeout(zoomedTimer);
  zoomedTimer = setTimeout(() => state.view?.onZoom?.(), 150);
}
let zoomedTimer;

// A file shorter than the window sits in its middle instead of at the top.
const centerPad = () => (parseFloat(docEl.style.paddingTop) || 0) * state.zoom;
function centre() {
  docEl.style.paddingTop = '';
  if (!CAN[state.kind]?.sign) return;  // spreadsheets and text read from the top
  const room = viewer.clientHeight - docEl.getBoundingClientRect().height;
  if (room > 0) docEl.style.paddingTop = room / 2 / state.zoom + 'px';
}

// A single page of paper-like shape fits whole in the window; anything longer fits its
// width. (A Word file without page breaks can come out as one very tall page.)
function fitZoom() {
  const all = pages();
  if (!all.length || state.kind === 'sheet') return 1;
  const widest = Math.max(...all.map((p) => p.offsetWidth));
  let z = (viewer.clientWidth - 48) / widest;
  if (state.kind === 'text') return Math.max(MIN_ZOOM, Math.min(1, z));
  const [only] = all;
  if (all.length === 1 && only.offsetHeight <= only.offsetWidth * 1.6) {
    z = Math.min(z, (viewer.clientHeight - 64) / only.offsetHeight);
  }
  const limit = Number(all[0].dataset.maxZoom) || FIT_LIMIT[state.kind] || 1;
  return Math.max(MIN_ZOOM, Math.min(limit, z));
}

function fit() {
  state.fit = true;
  applyZoom(fitZoom());
  viewer.scrollTop = 0;
}

function zoomTo(z, x, y) {
  state.fit = false;
  applyZoom(z, x, y);
}

// Buttons and keys step by 10%, landing on round numbers.
const zoomBy = (step) => zoomTo(Math.round((state.zoom + step) * 10) / 10);

// Ctrl + wheel and touchpad pinches (which arrive as Ctrl + wheel). A pinch sends many
// small deltas and a mouse wheel a few big ones; capping each delta keeps both smooth.
let pinch = null;
function onZoomWheel(e) {
  const r = viewer.getBoundingClientRect();
  const d = Math.max(-12, Math.min(12, e.deltaY));
  if (!pinch) {
    pinch = { factor: 1 };
    requestAnimationFrame(() => {
      zoomTo(state.zoom * pinch.factor, pinch.x, pinch.y);
      pinch = null;
    });
  }
  pinch.factor *= Math.exp(-d / 100);
  pinch.x = e.clientX - r.left;
  pinch.y = e.clientY - r.top;
}

// Hiding the file list or resizing the window refits a file that is still fitted, once
// the size settles: refitting a long document every frame of the slide would stutter.
let refitTimer;
new ResizeObserver(() => {
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => {
    if (!state.path) return;
    if (state.fit) applyZoom(fitZoom());
    else centre();
  }, 120);
}).observe(viewer);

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
    // Drawn from the picture on screen, which holds its full pixels. A drawing (SVG) has
    // none of its own, so it's saved at twice the size shown.
    const img = page.querySelector('img');
    const svg = extOf(state.path) === 'svg';
    const width = svg ? page.offsetWidth * 2 : img.naturalWidth;
    const height = svg ? page.offsetHeight * 2 : img.naturalHeight;
    const k = width / page.offsetWidth;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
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
  else if (state.kind === 'pdf') savePdf();
  else if (state.kind === 'image') saveImage();
  else if (state.kind === 'pptx') toast('Presentations can be saved with Export PDF.');
  else if (state.path) toast('Spreadsheets, text files and web pages are for reading only.');
}

async function exportPdf() {
  if (!state.path || !CAN[state.kind].print) return;
  const name = withoutExt(state.path) + (state.kind === 'pdf' ? ' (copy).pdf' : '.pdf');
  const target = await window.api.saveDialog(name, 'pdf');
  if (!target) return;
  if (state.selected) stopEditing(state.selected);
  select(null);
  const zoom = state.zoom;
  const scroll = viewer.scrollTop;
  applyZoom(1);
  const first = pages()[0];
  const height = parseFloat(getComputedStyle(first).minHeight) || first.offsetHeight;
  try {
    await state.view?.beforePrint?.();
    await window.api.printPdf(target, { width: first.offsetWidth / 96, height: height / 96 });
    toast('Exported ' + baseName(target));
  } catch (e) {
    toast('PDF export failed: ' + e.message, 5000);
  } finally {
    applyZoom(zoom);
    viewer.scrollTop = scroll;
  }
}

// ---------- wiring ----------

$('btn-open').onclick = openDialog;
$('btn-open-empty').onclick = openDialog;
$('btn-open-folder').onclick = openFolderDialog;
$('btn-open-folder-empty').onclick = openFolderDialog;
$('doc-filter').addEventListener('input', renderList);
$('doc-filter').addEventListener('keydown', onFilterKey);
$('doc-list').addEventListener('keydown', onTreeKey);
$('doc-list').addEventListener('click', (e) => {
  const li = e.target.closest('[role=treeitem]');
  if (li) activateRow(Number(li.dataset.index));
});
$('doc-list').addEventListener('contextmenu', (e) => {
  const li = e.target.closest('[role=treeitem]');
  if (!li) return;
  e.preventDefault();
  tree.focus = Number(li.dataset.index);
  showFolderMenu(tree.rows[tree.focus], li, e.clientX, e.clientY);
});
$('folder-menu').addEventListener('keydown', (e) => {
  const items = [...$('folder-menu').querySelectorAll('button')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  else if (e.key === 'Escape' || e.key === 'Tab') { closeMenu(); menuReturn?.focus(); }
  else return;
  e.preventDefault();
  e.stopPropagation();
});
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#folder-menu')) closeMenu(); });
$('hidden-note').onclick = () => { fillHiddenList(); $('hidden-dialog').showModal(); };
$('btn-cards').onclick = openCards;
$('cards-close').onclick = () => $('cards-dialog').close();
$('cards-search').addEventListener('input', drawCards);
$('cards-dialog').addEventListener('keydown', onCardsKey);
// Esc first clears the search, then closes.
$('cards-dialog').addEventListener('cancel', (e) => {
  if (!$('cards-search').value) return;
  e.preventDefault();
  $('cards-search').value = '';
  drawCards();
});
$('cards-dialog').addEventListener('close', () => { closeMenu(); $('folder-menu').isConnected && document.body.append($('folder-menu')); });
$('cards-grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const i = Number(card.dataset.index);
  if (e.target.closest('.hide')) {
    const r = e.target.closest('.hide').getBoundingClientRect();
    return showFolderMenu(cards.items[i], card, r.left, r.bottom + 4);
  }
  activateCard(i);
});
$('cards-grid').addEventListener('contextmenu', (e) => {
  const card = e.target.closest('.card.folder');
  if (!card) return;
  e.preventDefault();
  showFolderMenu(cards.items[Number(card.dataset.index)], card, e.clientX, e.clientY);
});
let drawFrame;
const drawSoon = () => { cancelAnimationFrame(drawFrame); drawFrame = requestAnimationFrame(() => drawRows()); };
$('sidebar').addEventListener('scroll', drawSoon, { passive: true });
new ResizeObserver(drawSoon).observe($('sidebar'));
$('btn-prev').onclick = () => stepFile(-1);
$('btn-next').onclick = () => stepFile(1);
$('btn-sign').onclick = openSignature;
$('btn-text').onclick = addText;
$('btn-save').onclick = save;
$('btn-pdf').onclick = exportPdf;
$('btn-browser').onclick = () => window.api.openInBrowser(state.path).catch((e) => toast(e.message, 5000));
$('btn-zoom-in').onclick = () => zoomBy(0.1);
$('btn-zoom-out').onclick = () => zoomBy(-0.1);
$('btn-fit').onclick = () => (state.fit ? zoomTo(1) : fit());
$('btn-sidebar').onclick = () => setSidebar(!sidebarShown());
$('btn-keys').onclick = () => $('keys-dialog').showModal();
$('btn-wsl').onclick = openWslPicker;
$('btn-wsl-empty').onclick = openWslPicker;

viewer.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.stamp')) select(null);
});

viewer.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || !state.path) return;
  e.preventDefault();
  onZoomWheel(e);
}, { passive: false });

document.addEventListener('keydown', (e) => {
  const el = document.activeElement;
  const editing = el && (el.isContentEditable || el.matches('input, textarea, select'));
  const mod = e.ctrlKey || e.metaKey;
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (mod && e.shiftKey && k === 'o') { e.preventDefault(); openFolderDialog(); }
  else if (mod && k === 'o') { e.preventDefault(); openDialog(); }
  else if (mod && k === 'l') { e.preventDefault(); openWslPicker(); }
  else if (mod && k === 'w') { e.preventDefault(); closeFile(); }
  else if (mod && k === 'b') { e.preventDefault(); setSidebar(!sidebarShown()); }
  else if (mod && k === 'g') { e.preventDefault(); openCards(); }
  else if (mod && k === 'h') {
    e.preventDefault();
    const r = $('doc-list').contains(document.activeElement) ? tree.rows[tree.focus] : null;
    if (r?.folder) hideFolder(e.shiftKey ? 'name' : 'path', r);
    else toast('Select a folder in the file list or the card view, then press Ctrl+H.');
  }
  else if (mod && k === 'f') { e.preventDefault(); focusFilter(); }
  else if (e.key === 'F5') { e.preventDefault(); rereadFolder(); }
  else if (e.key === 'F1' || (mod && e.key === '/')) { e.preventDefault(); $('keys-dialog').showModal(); }
  else if (e.key === 'F11') {
    e.preventDefault();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }
  else if (mod && e.key === '1') { e.preventDefault(); zoomTo(1); }
  else if (mod && k === 's') { e.preventDefault(); save(); }
  else if (mod && k === 'p') { e.preventDefault(); exportPdf(); }
  else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(0.1); }
  else if (mod && e.key === '-') { e.preventDefault(); zoomBy(-0.1); }
  else if (mod && e.key === '0') { e.preventDefault(); fit(); }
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
  saveSession();
  if (state.stamps.length) e.preventDefault();
});

// Paperview reopens where it was closed: the folder, its folded folders, the open file,
// and the zoom and scroll on it. Closing to update it costs a second, not your place.
function saveSession() {
  localStorage.setItem('session', JSON.stringify({
    root: state.root, path: state.path, zoom: state.zoom, fit: state.fit,
    top: viewer.scrollTop, left: viewer.scrollLeft, collapsed: [...state.collapsed],
  }));
}

async function restoreSession() {
  let s;
  try { s = JSON.parse(localStorage.getItem('session')); } catch { return; }
  if (!s) return;
  if (s.root) await openFolder(s.root);
  if (s.root && state.root === s.root && Array.isArray(s.collapsed)) {
    state.collapsed = new Set(s.collapsed);
    renderList();
  }
  if (!s.path) return;
  // Opened as a reload, which keeps the zoom set here, then scrolled to the old spot.
  state.zoom = s.zoom || 1;
  state.fit = s.fit !== false;
  await openPath(s.path, true);
  if (state.path === s.path) {
    viewer.scrollTop = s.top || 0;
    viewer.scrollLeft = s.left || 0;
  }
}

window.api.onOpenPath(openAny);
window.api.onFileChanged(onFileChanged);
findWsl();
setDocLoaded(false);
// A file or folder Paperview was started with wins over the last session.
window.api.initialFile().then((p) => (p ? openAny(p) : restoreSession()));
