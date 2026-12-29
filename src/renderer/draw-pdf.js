// Drawing PDFs into the page, and saving signatures, text and notes into them.

let pdfModule;
const loadPdf = () =>
  (pdfModule ||= import(NODE_MODULES + 'pdfjs-dist/build/pdf.min.mjs')
    .then((m) => {
      m.GlobalWorkerOptions.workerSrc = NODE_MODULES + 'pdfjs-dist/build/pdf.worker.min.mjs';
      // Draws the pages, so that scrolling doesn't wait for it.
      m.GlobalWorkerOptions.rendererSrc = NODE_MODULES + 'pdfjs-dist/build/pdf.renderer.min.mjs';
      return m;
    }));

const PT = 96 / 72;  // CSS pixels per PDF point at 100%
const MARK_COLOR = '#e5242a';  // of lines under and through text

// A highlight or note as a real PDF annotation, so other PDF readers show it and its note.
// Corners are turned into PDF points through the page's viewport, which handles turned pages.
function annotation({ PDFHexString, PDFString }, doc, s, viewport) {
  const pt = (x, y) => viewport.convertToPdfPoint(x, y);
  const color = hexRgb(s.color || (s.kind === 'highlight' || s.kind === 'note' || s.kind === 'area' ? '#ffd633' : MARK_COLOR));
  const common = { Type: 'Annot', F: 4, C: color, ...(s.by && { T: PDFHexString.fromText(s.by) }), M: PDFString.fromDate(new Date()), Contents: PDFHexString.fromText(s.note || '') };
  if (s.kind === 'note') {
    const [x, y] = pt(s.x, s.y);
    return doc.context.obj({ ...common, Subtype: 'Text', Name: 'Comment', Open: false, Rect: [x, y - 18, x + 18, y] });
  }
  const quads = s.rects.flatMap((r) => [pt(r.x, r.y), pt(r.x + r.w, r.y), pt(r.x, r.y + r.h), pt(r.x + r.w, r.y + r.h)].flat());
  const xs = quads.filter((_v, i) => i % 2 === 0), ys = quads.filter((_v, i) => i % 2 === 1);
  const Rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  if (s.kind === 'area') return doc.context.obj({ ...common, Subtype: 'Square', BS: { W: 2 }, Rect });
  return doc.context.obj({ ...common, Subtype: { underline: 'Underline', strike: 'StrikeOut' }[s.kind] || 'Highlight', QuadPoints: quads, CA: s.by ? 0.4 : 1, Rect });
}
// Any CSS colour as three numbers from 0 to 1.
function hexRgb(color) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = color;
  return [1, 3, 5].map((i) => parseInt(ctx.fillStyle.slice(i, i + 2), 16) / 255);
}
const MAX_CANVAS_PIXELS = 24e6;  // an A4 page at 400% on a 125% screen
// On the screen a whole page takes at most so many. Zoomed in further, only the part in view is drawn sharp, over it:
// handing 20 million of them to the graphics card held up the next scroll for a tenth of a second.
const PAGE_PIXELS = 4e6;

// Pages are laid out at once from their sizes, and drawn as they scroll near, so a
// 300-page file opens as fast as a 3-page one. Each is drawn at exactly the size it's shown,
// and again after a zoom: scaled either way, small text goes soft and thin lines vanish.
// Out of view, the last few stay drawn, as in PDF.js's own viewer.
// The text layer on top makes the text selectable.
const KEPT_PAGES = 10, KEPT_PIXELS = 40e6;
const startPdf = (pdfjs, bytes, more = {}) =>
  pdfjs.getDocument({
    data: bytes.slice(),  // the worker takes ownership of what it's given; state.data is saved later
    cMapUrl: NODE_MODULES + 'pdfjs-dist/cmaps/',
    standardFontDataUrl: NODE_MODULES + 'pdfjs-dist/standard_fonts/',
    wasmUrl: NODE_MODULES + 'pdfjs-dist/wasm/',
    iccUrl: NODE_MODULES + 'pdfjs-dist/iccs/',
    enableXfa: false,
    ...more,
  });

// The passwords typed for PDFs, until Paperview closes. They're only here.
const pdfPasswords = new Map();
const passwordFor = (path) => (pdfPasswords.has(path) ? { password: pdfPasswords.get(path) } : {});

async function renderPdf(bytes, host, path, rotation) {
  const pdfjs = await loadPdf();
  const password = passwordFor(path), task = startPdf(pdfjs, bytes, password);
  try {
    return await drawPdf(pdfjs, task, host, rotation, bytes, password);
  } catch (e) {
    task.destroy();
    throw e;
  }
}

// A page as a small PNG that fits in width by height, for the Pages view.
async function smallPage(page, viewport, width, height) {
  const k = Math.min(width / viewport.width, height / viewport.height);
  const vp = page.getViewport({ scale: PT * k, rotation: viewport.rotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  await page.render({ canvas, viewport: vp }).promise;
  const blob = await new Promise((r) => canvas.toBlob(r));
  canvas.width = canvas.height = 0;  // frees its memory now
  return blob;
}

// Whether a PDF is locked, which pdf-lib can't write to. doc: PDF.js's.
const lockedPdf = (doc) => doc.getMetadata().then(({ info }) => Boolean(info.EncryptFilterName));

// The pages of a PDF that isn't open, for the Pages view.
async function readPages(bytes) {
  const task = startPdf(await loadPdf(), bytes);
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      pages.push({ page, viewport: page.getViewport({ scale: PT }) });
    }
    return {
      locked: await lockedPdf(doc),
      sizes: pages.map(({ viewport }) => [viewport.width, viewport.height]),
      thumb: async (i, width, height) => {
        const blob = await smallPage(pages[i].page, pages[i].viewport, width, height);
        pages[i].page.cleanup();
        return blob;
      },
      close: () => task.destroy(),
    };
  } catch (e) {
    task.destroy();
    throw e;
  }
}

async function drawPdf(pdfjs, task, host, rotation, bytes, password) {
  const doc = await task.promise;
  const form = pdfForm(pdfjs, doc);
  const stack = document.createElement('div');
  stack.className = 'pv-stack pv-pdf';
  const views = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    // Ctrl+R turns pages on top of any turn the PDF gives them.
    const viewport = page.getViewport({ scale: PT, rotation: (page.rotate + rotation) % 360 });
    const el = document.createElement('div');
    el.className = 'pv-page pv-pdf-page';
    el.style.width = Math.floor(viewport.width) + 'px';
    el.style.height = Math.floor(viewport.height) + 'px';
    el.style.setProperty('--total-scale-factor', PT);
    const canvas = document.createElement('canvas');
    el.append(canvas);
    stack.append(el);
    views.push({ page, viewport, el, shown: canvas, url: null, res: 0, task: null, text: false });
    el.pdfView = views.at(-1);
  }
  host.append(stack);

  // Frees a canvas's memory now; otherwise it waits for the garbage collector, and a long
  // export piles up gigabytes first.
  const free = (canvas) => (canvas.width = canvas.height = 0);

  // Swapped in whole, so a redraw never flashes blank.
  function show(v, el, url = null) {
    v.shown.replaceWith(el);
    if (!v.url) free(v.shown);
    if (v.url) URL.revokeObjectURL(v.url);
    Object.assign(v, { shown: el, url });
  }

  // Notes already in the PDF show when the pointer rests on them.
  async function addNoteTips(v) {
    v.tips = true;
    for (const a of await v.page.getAnnotations({ intent: 'display' }).catch(() => [])) {
      const note = a.contentsObj?.str?.trim();
      if (!note || !a.rect) continue;
      const [x1, y1] = v.viewport.convertToViewportPoint(a.rect[0], a.rect[1]);
      const [x2, y2] = v.viewport.convertToViewportPoint(a.rect[2], a.rect[3]);
      // Over a highlight, the text stays selectable: its tip sits under the text layer.
      const tip = Object.assign(document.createElement('div'), { className: 'pv-annot-tip' + (a.subtype === 'Text' ? ' icon' : ''), title: note });
      Object.assign(tip.style, { left: Math.min(x1, x2) + 'px', top: Math.min(y1, y2) + 'px', width: Math.abs(x2 - x1) + 'px', height: Math.abs(y2 - y1) + 'px' });
      v.el.append(tip);
    }
  }

  function addTextLayer(v) {
    const layer = document.createElement('div');
    layer.className = 'textLayer';
    v.words = new pdfjs.TextLayer({ textContentSource: v.page.streamTextContent(), container: layer, viewport: v.viewport });
    // Put on the page once it's whole: added to there, it would be laid out again and again.
    return (v.text = v.words.render().then(() => {
      if (closed) return;
      layer.append(Object.assign(document.createElement('div'), { className: 'gaps' }));
      v.el.append(layer);
      v.layer = layer;
      hideWords(v);
      if (state.view === view) findOnPage(views.indexOf(v));
    }, () => {}));
  }

  // A canvas of the page at res pixels per CSS pixel, or null if a newer drawing of it
  // took over.
  // apart: takes the drawings of the fields, which then aren't on the page's.
  // patient: it stops while the user scrolls or zooms, which would otherwise wait for it.
  async function paint(v, res, apart, patient) {
    v.task?.cancel();
    const vp = v.page.getViewport({ scale: PT * res, rotation: v.viewport.rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    v.res = res;
    v.painting = true;
    const { hidden } = v, watch = hidden?.length && watchText(canvas, canvas.width / v.viewport.width, hidden);
    // The fields on the page are inputs over the drawing. On paper they're drawn, filled in.
    const { ENABLE, ENABLE_FORMS, ENABLE_STORAGE } = pdfjs.AnnotationMode;
    const annotationMode = !(await form.ready) ? ENABLE : apart ? ENABLE_FORMS : ENABLE_STORAGE;
    if (v.res !== res || closed) return null;
    const task = (v.task = v.page.render({ ...where(canvas, watch), viewport: vp, annotationMode, annotationCanvasMap: annotationMode === ENABLE_FORMS ? apart : null }));
    if (patient) task.onContinue = (go) => (resting() ? go() : void rest().then(go));
    try {
      await task.promise;
      if (apart) await v.fields;
      if (v.task !== task) return null;
      if (apart) form.dress(canvas, vp, apart);
      if (watch) watch.finish();
      return canvas;
    } catch (e) {
      if (e instanceof pdfjs.RenderingCancelledException) return null;
      if (v.task === task) v.res = 0;  // so it's tried again
      throw e;
    }
  }
  const atMost = (v, res, most = MAX_CANVAS_PIXELS) => Math.min(res, Math.sqrt(most / (v.viewport.width * v.viewport.height)));
  const sharpRes = () => devicePixelRatio * state.zoom;
  const inView = (v) => { const r = v.el.getBoundingClientRect(), port = viewer.getBoundingClientRect(); return r.bottom > port.top && r.top < port.bottom; };

  async function thumb(i, width, height) {
    const v = views[i];
    const blob = await smallPage(v.page, v.viewport, width, height);
    if (!closed && !near.has(v) && !drawn.has(v)) v.page.cleanup();
    return blob;
  }

  const near = new Set();
  const drawn = new Set();  // oldest first
  let printing = false;
  let closed = false;

  // again: at another size. The drawing that's there will do until the user pauses.
  async function draw(v, again = false) {
    if (printing) return;
    const patient = again && drawn.has(v), turn = (v.turn = {});
    // Out of view, or with its part in view sharp already, there's no hurry.
    const pause = !patient || (inView(v) && atMost(v, sharpRes(), PAGE_PIXELS) === sharpRes()) ? 250 : 800;
    if (patient && !resting(pause)) {
      await rest(pause);
      if (closed || printing || turn !== v.turn || !near.has(v)) return;
    }
    const res = atMost(v, sharpRes(), PAGE_PIXELS);
    if (Math.abs(v.res - res) < 0.001) {
      line(v);
      return sharpenSoon();
    }
    v.fields ||= form.addTo(v).catch(console.error);
    const canvas = await paint(v, res, new Map(), patient).finally(() => { if (v.res === res) v.painting = false; });
    if (closed) return;
    if (canvas) {
      show(v, canvas);
      line(v);
      sharpenSoon();
    }
    if (!v.text) addTextLayer(v);
    if (!v.tips) addNoteTips(v);
    drawn.delete(v);
    drawn.add(v);
    if (!printing) blankFar();
  }

  // After a zoom, the pages in view come first. Another step of the zoom stops the rest.
  let round = 0;
  async function drawNear() {
    const run = ++round;
    await sharpen();
    const port = viewer.getBoundingClientRect(), middle = port.top + port.height / 2;
    const away = new Map([...near].map((v) => { const r = v.el.getBoundingClientRect(); return [v, Math.max(r.top - middle, middle - r.bottom, 0)]; }));
    for (const [v] of [...away].sort((a, b) => a[1] - b[1])) {
      if (run !== round || closed) return;
      if (near.has(v)) await draw(v, true).catch(console.error);
    }
  }
  // A page that has a drawing makes do with it, scaled, until the zoom ends.
  function pauseDrawing() {
    round++;
    clearTimeout(sharpening);
    for (const v of near) {
      v.partTask?.cancel();
      if (!v.painting || !drawn.has(v)) continue;
      v.task?.cancel();
      v.res = 0;
      v.painting = false;
    }
  }

  // Lines the drawing up with the screen's pixels, one for one. Between two of them, each
  // letter would be smeared over both. The browser rounds a box's place and size to whole
  // screen pixels before it applies the zoom, so the drawing gets a box that's whole then,
  // and is moved by what the zoom leaves over.
  function line(v) {
    if (v.url || !v.res) return;
    place(v, v.shown, v.res);
    if (v.part?.res === sharpRes()) place(v, v.part.canvas, v.part.res, v.part.x, v.part.y);
  }
  // x, y: where on the whole page's drawing this one starts.
  function place(v, canvas, res, x = 0, y = 0) {
    const dpr = devicePixelRatio, { zoom } = state, { style } = canvas;
    const at = v.el.getBoundingClientRect(), doc = docEl.getBoundingClientRect(), port = viewer.getBoundingClientRect();
    const off = (page, from, corner) => {
      // Halves go up; the 0.01 is for ones measured a hair under.
      const at = (from - corner) * dpr + Math.round(((page - from) * dpr) / zoom + 0.01) * zoom;
      return (Math.round(at) - at) / (dpr * zoom);
    };
    style.width = canvas.width / dpr + 'px';
    style.height = canvas.height / dpr + 'px';
    style.transformOrigin = '0 0';
    style.transform = `translate(${off(at.left, doc.left, port.left) + x / res}px, ${off(at.top, doc.top, port.top) + y / res}px) scale(${dpr / res})`;
  }

  // ---------- the part in view, zoomed in ----------

  let sharpening;
  const PAUSE = 120;
  function sharpenSoon() {
    clearTimeout(sharpening);
    sharpening = setTimeout(() => {
      if (closed) return;
      if (performance.now() - ahead.input < PAUSE) return sharpenSoon();
      sharpen().catch(console.error);
    }, PAUSE);
  }
  function onScroll() {
    for (const v of near) v.partTask?.cancel();
    sharpenSoon();
  }
  viewer.addEventListener('scroll', onScroll, { passive: true });

  async function sharpen() {
    for (const v of near) if (!closed && !printing && state.view === view) await drawPart(v);
  }
  function dropPart(v) {
    v.partTask?.cancel();
    if (!v.part) return;
    v.part.canvas.remove();
    free(v.part.canvas);
    v.part = null;
  }
  async function drawPart(v) {
    const res = sharpRes();
    // Enough by itself. Until it is, after zooming out, the last part stays over it.
    if (atMost(v, res, PAGE_PIXELS) === res) return v.res >= res - 0.001 ? dropPart(v) : undefined;
    const page = v.el.getBoundingClientRect(), port = viewer.getBoundingClientRect(), dpr = devicePixelRatio;
    const width = Math.round(v.viewport.width * res), height = Math.round(v.viewport.height * res);
    // In the drawing's pixels, with more on each side for the next bit of scrolling.
    const span = (from, to, start, size, more) => [Math.max(0, Math.floor((from - start) * dpr - more)), Math.min(size, Math.ceil((to - start) * dpr + more))];
    const seen = [span(port.left, port.right, page.left, width, 0), span(port.top, port.bottom, page.top, height, 0)];
    if (seen.some(([a, b]) => a >= b)) return;
    if (v.part?.res === res && v.part.x <= seen[0][0] && v.part.y <= seen[1][0] && v.part.x + v.part.canvas.width >= seen[0][1] && v.part.y + v.part.canvas.height >= seen[1][1]) return;
    const [[x, right], [y, bottom]] = [span(port.left, port.right, page.left, width, 60), span(port.top, port.bottom, page.top, height, port.height * dpr * 0.3)];
    v.partTask?.cancel();
    const viewport = v.page.getViewport({ scale: PT * res, rotation: v.viewport.rotation, offsetX: -x, offsetY: -y });
    const canvas = document.createElement('canvas'), fields = new Map(), { hiddenKey } = v;
    canvas.className = 'part';
    canvas.width = right - x;
    canvas.height = bottom - y;
    const watch = v.hidden?.length && watchText(canvas, res, v.hidden, x, y);
    const { ENABLE, ENABLE_FORMS } = pdfjs.AnnotationMode, forms = await form.ready;
    if (closed || printing || res !== sharpRes()) return;
    const task = (v.partTask = v.page.render({ ...where(canvas, watch), viewport, annotationMode: forms ? ENABLE_FORMS : ENABLE, annotationCanvasMap: forms ? fields : null }));
    try {
      await task.promise;
    } catch (e) {
      free(canvas);
      if (e instanceof pdfjs.RenderingCancelledException) return;
      throw e;
    }
    if (closed || printing || v.partTask !== task || res !== sharpRes() || hiddenKey !== v.hiddenKey) return free(canvas);
    form.dress(canvas, viewport, fields);
    if (watch) watch.finish();
    dropPart(v);
    v.part = { canvas, res, x, y };
    v.shown.after(canvas);
    place(v, canvas, res, x, y);
  }

  // Frees the drawings that have been out of view longest, down to so many.
  function blankFar(keep = KEPT_PAGES) {
    const far = [...drawn].filter((v) => !near.has(v));
    let left = far.length, all = far.reduce((n, v) => n + v.shown.width * v.shown.height, 0);
    for (const v of far) {
      if (left <= keep && all <= KEPT_PIXELS) return;
      left--;
      all -= v.shown.width * v.shown.height;
      v.task?.cancel();
      v.task = null;
      v.res = 0;
      dropPart(v);
      show(v, document.createElement('canvas'));
      drawn.delete(v);
      v.page.cleanup();  // and what PDF.js worked out to draw it
    }
  }

  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = e.target.pdfView;
      if (e.isIntersecting) { near.add(v); draw(v, true).catch(console.error); }
      else near.delete(v);
    }
  }, { root: viewer, rootMargin: '1200px 0px' });
  views.forEach((v) => seen.observe(v.el));

  // Printing needs every page in the document at once. As canvases, 300 pages would take
  // 4 GB, so each is drawn, packed as a PNG and shown as a picture instead.
  async function beforePrint() {
    printing = true;
    views.forEach(dropPart);
    const left = [...views];
    const work = async () => {
      for (let v = left.shift(); v; v = left.shift()) {
        let canvas = null;
        while (!canvas) {
          if (closed) throw new Error('the file was closed.');
          canvas = await paint(v, atMost(v, 2));
        }
        const url = URL.createObjectURL(await new Promise((r) => canvas.toBlob(r)));
        free(canvas);
        show(v, await loadImage(url), url);
        drawn.add(v);
      }
    };
    await Promise.all([work(), work(), work(), work()]);
  }
  function afterPrint() {
    printing = false;
    blankFar(0);
    sharpenSoon();
    // Those still there have the fields drawn on them.
    form.ready.then((any) => any && !closed && near.forEach((v) => { v.res = 0; draw(v).catch(console.error); }));
  }

  // Compare and reading aloud need the text of every page in place, not just the drawn ones, and
  // to its end: a page being drawn may have its text still coming.
  async function ensureText() {
    for (const v of views) {
      if (closed) return;
      await (v.text || addTextLayer(v));
    }
  }

  // Find reads the text of every page, but only puts in place that of pages it goes to. The
  // letters are the ones the text layer has, in the same order.
  let reading = null;
  const texts = () => (reading ||= Promise.all(views.map((v) => v.page.getTextContent().then((t) => t.items.map((i) => i.str || '').join(''), () => ''))));

  const pdfDate = (s) => {
    const d = s && pdfjs.PDFDateString.toDateObject(s);
    return d ? fmtDate(d.getTime()) : '';
  };
  async function info() {
    const { info: m = {} } = await doc.getMetadata().catch(() => ({}));
    return [['Title', m.Title], ['Author', m.Author], ['Subject', m.Subject], ['Made in', m.Creator],
      ['Made by', m.Producer], ['Created', pdfDate(m.CreationDate)], ['Saved', pdfDate(m.ModDate)]];
  }
  // The PDF's bookmarks, three levels deep.
  async function outline() {
    const out = [];
    (function walk(items, level) {
      for (const it of items || []) {
        if (out.length >= 500) return;
        out.push({ title: it.title, level, dest: it.dest });
        if (level < 3) walk(it.items, level + 1);
      }
    })(await doc.getOutline().catch(() => null), 1);
    return out.map((o) => ({
      ...o,
      go: async () => {
        const dest = typeof o.dest === 'string' ? await doc.getDestination(o.dest) : o.dest;
        if (!Array.isArray(dest)) return;
        const i = typeof dest[0] === 'object' ? await doc.getPageIndex(dest[0]) : dest[0];
        goToPage(i + 1);
      },
    }));
  }

  // Text that was changed or taken out doesn't show, nor can it be selected.
  function hideText() {
    for (const v of views) {
      const hidden = state.view === view ? state.stamps.filter((s) => s.replaces?.page === v.el).flatMap((s) => s.replaces.rects) : [];
      const key = JSON.stringify(hidden);
      if (key === (v.hiddenKey || '[]')) continue;
      Object.assign(v, { hidden, hiddenKey: key, res: 0 });
      dropPart(v);
      hideWords(v);
      if (near.has(v)) draw(v).catch(console.error);
    }
  }
  function hideWords(v) {
    if (!v.layer || !(v.hidden?.length || v.wordsHidden)) return;
    v.wordsHidden = true;
    const page = v.el.getBoundingClientRect(), k = page.width / v.el.offsetWidth;
    for (const span of v.layer.querySelectorAll('span:not(.markedContent)')) {
      const r = span.getBoundingClientRect(), y = (r.top + r.height / 2 - page.top) / k, x = (r.left - page.left) / k;
      span.style.visibility = v.hidden.some((h) => y > h.y && y < h.y + h.h && x + 1 >= h.x && x < h.x + h.w) ? 'hidden' : '';
    }
  }

  // The fonts of a page as they are in the PDF, by the name PDF.js has for each: { name, data, bold, italic }.
  // PDF.js only keeps their bytes when it's asked to from the start.
  let fontTask = null;
  const fontsOn = (v) => (v.fonts ||= (async () => {
    fontTask ||= startPdf(pdfjs, bytes, { fontExtraProperties: true, disableWorkerRendering: true, ...password });
    const page = await (await fontTask.promise).getPage(v.page.pageNumber);
    await page.getOperatorList();
    const [ours, theirs] = await Promise.all([v.page.getTextContent(), page.getTextContent()]);
    const fonts = new Map();
    ours.items.forEach((item, i) => {
      const id = theirs.items[i]?.fontName;
      if (!id || fonts.has(item.fontName) || !page.commonObjs.has(id)) return;
      const { name, data, bold, black, italic, missingFile, isType3Font } = page.commonObjs.get(id);
      fonts.set(item.fontName, { name, data: missingFile || isType3Font ? null : data, bold: bold || black, italic });
    });
    return fonts;
  })());

  // Each letter's place and colour, from drawing the page once more, small and out of sight.
  const lettersOn = (v) => (v.letters ||= (async () => {
    const canvas = document.createElement('canvas'), k = Math.min(1, Math.sqrt(1e6 / (v.viewport.width * v.viewport.height)));
    const viewport = v.page.getViewport({ scale: PT * k, rotation: v.viewport.rotation });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const watch = watchText(canvas, k, []);
    // As for printing, which doesn't wait for the screen between steps.
    await v.page.render({ ...where(canvas, watch), viewport, intent: 'print', annotationMode: pdfjs.AnnotationMode.DISABLE }).promise;
    free(canvas);
    return watch.seen;
  })());

  const view = {
    ensureText,
    hideText,
    fontsOn,
    lettersOn,
    pdfjs,
    thumb,
    locked: () => lockedPdf(doc),
    texts,
    parts: () => views.map((v) => v.el),
    layerOf: (i) => views[i].layer,
    layOut: (i) => views[i].text || addTextLayer(views[i]),
    info,
    outline,
    form,
    cleanup: () => {
      closed = true;
      seen.disconnect();
      viewer.removeEventListener('scroll', onScroll);
      clearTimeout(sharpening);
      for (const v of views) {
        v.task?.cancel();
        v.partTask?.cancel();
        v.words?.cancel();  // PDF.js keeps a page for good while its text is loading
        if (v.url) URL.revokeObjectURL(v.url);
      }
      task.destroy();
      fontTask?.destroy();
    },
    away: () => { if (!printing) blankFar(0); },
    onZooming: pauseDrawing,
    onZoom: drawNear,
    beforePrint,
    afterPrint,
  };
  return view;
}

// Where a page is drawn. A canvas that's watched has to be drawn on right here, which giving its context does.
const where = (canvas, watch) => (watch ? { canvasContext: canvas.getContext('2d', { alpha: false }), canvas: null } : { canvas });
// Watches the text that's drawn on a canvas. rects: areas of the page, in its pixels, in which none is drawn;
// k: canvas pixels for each of those. left, top: where on the page's drawing the canvas starts.
// seen: the letters drawn: { x, y, color }.
function watchText(canvas, k, rects, left = 0, top = 0) {
  const ctx = canvas.getContext('2d', { alpha: false }), seen = [], hit = new Set();
  for (const how of ['fillText', 'strokeText']) {
    ctx[how] = function (ch, x, y, ...more) {
      const m = this.getTransform(), size = parseFloat(/([\d.]+)px/.exec(this.font)?.[1]) || 1;
      const px = x + size * 0.05, py = y - size * 0.25;
      const at = { x: (m.a * px + m.c * py + m.e + left) / k, y: (m.b * px + m.d * py + m.f + top) / k, color: how === 'fillText' ? this.fillStyle : this.strokeStyle };
      const i = rects.findIndex((r) => at.x >= r.x && at.x < r.x + r.w && at.y >= r.y && at.y < r.y + r.h);
      if (i >= 0) return void hit.add(i);
      if (!rects.length) seen.push(at);
      CanvasRenderingContext2D.prototype[how].call(this, ch, x, y, ...more);
    };
  }
  // Letters that are drawings can't be told from others, so a patch in the colour around them covers those.
  function finish() {
    rects.forEach((r, i) => {
      if (hit.has(i)) return;
      const [x0, y0, x1, y1] = [r.x * k - left, r.y * k - top - r.h * k * 0.35, (r.x + r.w) * k - left, r.y * k - top + r.h * k * 1.45].map(Math.round);
      const x = Math.max(0, x0), y = Math.max(0, y0), w = Math.min(canvas.width, x1) - x, h = Math.min(canvas.height, y1) - y;
      if (w <= 0 || h <= 0) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = colorsIn(ctx, x, y, w, h)[0];
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    });
  }
  return { seen, finish };
}
// The most usual colour of an area of a canvas, and the one that's least like it: paper and ink.
function colorsIn(ctx, x, y, w, h) {
  const { data } = ctx.getImageData(x, y, Math.max(1, w), Math.max(1, h)), counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const c = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  const paper = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0], parts = (c) => [c >> 16, (c >> 8) & 255, c & 255];
  const far = (c) => parts(c).reduce((n, v, i) => n + Math.abs(v - parts(paper)[i]), 0);
  const ink = [...counts.keys()].reduce((a, b) => (far(b) > far(a) ? b : a));
  return [paper, ink].map((c) => '#' + c.toString(16).padStart(6, '0'));
}

const isLocked = (e) => /encrypt/i.test(e.message);

// Writes the items onto the original PDF, so its own text stays text, with its fields filled in.
// comments: saves these instead, into a copy.
async function savePdf(comments = null, { leaving } = {}) {
  if (state.selected) stopEditing(state.selected);
  const { data, rotation, view: { form } } = state;
  const items = comments || state.stamps, filled = !comments && form?.changed();
  const loose = items.find((s) => s.kind === 'link' && !s.url && !s.toPage);
  if (loose) {
    await startPdfEdit('text');
    select(loose);
    loose.el.scrollIntoView({ block: 'nearest' });
    $('link-to').focus();
    return toast('Say where this link goes first, or delete it.', 5000);
  }
  if (!items.length && !filled && (comments || !rotation)) return toast('Nothing to save yet. Add a signature or text, or fill in a field first.');
  const signed = items.some((s) => s.kind === 'image') && items.every((s) => ['text', 'image'].includes(s.kind) && !s.replaces);
  const what = comments ? 'comments' : signed ? 'signed' : items.length ? 'edited' : filled ? 'filled' : 'turned';
  const target = await askWhere(`${withoutExt(state.path)} (${what}).pdf`, 'pdf');
  if (!target) return;
  let still;
  try {
    still = await writeCopy(async () => {
      const bytes = filled ? await form.save(data) : data;
      await window.api.writeFile(target, items.length || rotation ? await withItems(bytes, items, rotation) : bytes);
    });
  } catch (e) {
    console.error(e);
    return toast(isLocked(e)
      ? 'This PDF is locked against changes. Use Export PDF to save a copy with your items.'
      : 'Saving failed: ' + plainError(e), 6000);
  }
  if (still) {
    if (!comments) {
      clearItems();
      form?.saved();
    }
    updateTools();
    // With its fields filled in, a locked one keeps its password.
    if (pdfPasswords.has(state.path)) pdfPasswords.set(target, pdfPasswords.get(state.path));
    if (!leaving) await openPath(target, false, 0);  // the turn is saved in the file now
  }
  saySaved(target, madePictures ? ' White out covered part of a picture, so that page is all one picture now.' : '');
}

// Each item goes in at the spot it was shown, turned to match a rotated page. Text that was replaced
// goes out first, and covered text just before its cover.
let madePictures = 0;  // how many pages, the last time
async function withItems(bytes, items, rotation) {
  const lib = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
  const { PDFDocument, degrees } = lib;
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const spots = new Map();  // by page
  for (const s of items) {
    if (!s.replaces) continue;
    const { page, rects } = s.replaces;
    const { viewport, page: { pageNumber } } = page.pdfView;
    spots.set(pageNumber, [...(spots.get(pageNumber) || []), ...rects.map((r) => PdfWrite.corners(r, viewport))]);
  }
  for (const [number, quads] of spots) PdfText.eraseText(lib, doc, number - 1, quads);

  const texts = items.filter((s) => s.kind === 'text' && s.text.trim());
  const sheets = new Map();
  for (const plain of [true, false]) {
    const kind = texts.filter((s) => PdfWrite.isPlain(s.text) === plain);
    // In parts, as a word replaced in a long book can be thousands of lines.
    for (let i = 0; i < kind.length; i += 1000) {
      const part = kind.slice(i, i + 1000), set = await PDFDocument.load(await typesetItems(part));
      (await doc.embedPages(set.getPages())).forEach((sheet, at) => sheets.set(part[at], sheet));
    }
  }
  const write = PdfWrite.writer(lib, doc), gone = new Set(), cover = {}, flat = new Set();
  for (const s of items) {
    if (s.kind === 'gone' || (s.kind === 'text' && !s.text.trim())) continue;
    const { page, viewport } = s.page.pdfView, to = doc.getPage(page.pageNumber - 1);
    if (['note', 'area', ...MARKS].includes(s.kind)) to.node.addAnnot(doc.context.register(annotation(lib, doc, s, viewport)));
    else if (s.kind === 'text') await write.text(to, viewport, { ...s, ...layoutOf(s), size: sizeOf(s), margin: marginOf(s) }, sheets.get(s));
    else if (s.kind === 'image') await write.picture(to, viewport, { ...s, bytes: DocxEdit.dataUrlBytes(s.png) });
    else if (s.kind === 'link') write.link(to, viewport, s);
    else if (s.kind === 'field') write.field(to, viewport, s);
    else {
      // Also what was put there before it: only what comes later is on top.
      if (s.shape === 'cover') {
        const spot = [PdfWrite.corners(s, viewport)];
        cover.partly = false;
        PdfText.eraseText(lib, doc, page.pageNumber - 1, spot, cover);
        PdfPages.eraseNotes(lib, doc, page.pageNumber - 1, spot, gone);
        if (cover.partly) flat.add(page.pageNumber);
      }
      write.shape(to, viewport, s);
    }
  }
  for (const p of rotation ? doc.getPages() : []) {
    p.setRotation(degrees((p.getRotation().angle + rotation + 360) % 360));
  }
  await PdfPages.dropUnused(lib, doc, gone);  // or what was erased would still be in the file
  const out = await doc.save({ updateFieldAppearances: false });
  madePictures = flat.size;
  return flat.size ? pagesAsPictures(out, flat) : out;
}

// What's under a cover on a part of a picture is still in that picture, so the page becomes one picture, cover and all.
// Fields, links and notes stay as they are. numbers: the pages, from 1.
async function pagesAsPictures(bytes, numbers) {
  const { PDFDocument, PDFName } = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false }), pdfjs = await loadPdf(), task = startPdf(pdfjs, bytes);
  try {
    const pdf = await task.promise;
    for (const n of numbers) {
      const page = await pdf.getPage(n), whole = page.getViewport({ scale: 1, rotation: 0 }), [x1, y1, x2, y2] = page.view;
      const viewport = page.getViewport({ scale: Math.min(300 / 72, Math.sqrt(MAX_CANVAS_PIXELS / (whole.width * whole.height))), rotation: 0 });
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
      await page.render({ canvas, viewport, annotationMode: pdfjs.AnnotationMode.DISABLE }).promise;
      const picture = await doc.embedJpg(await (await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer());
      canvas.width = canvas.height = 0;
      const { node } = doc.getPage(n - 1), { context } = doc;
      node.set(PDFName.of('Contents'), context.register(context.flateStream(`q ${x2 - x1} 0 0 ${y2 - y1} ${x1} ${y1} cm /Page Do Q`)));
      node.set(PDFName.of('Resources'), context.obj({ XObject: { Page: picture.ref } }));
      for (const key of ['Group', 'Thumb', 'PieceInfo']) node.delete(PDFName.of(key));
    }
  } finally {
    task.destroy();
  }
  await PdfPages.dropUnused(await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js'), doc);
  return doc.save({ updateFieldAppearances: false });
}

// Letters can reach out of their box: slanted ones, and some of other scripts.
const marginOf = (s) => Math.ceil(sizeOf(s));
// The text of items as a PDF with a page for each, as it looks here.
async function typesetItems(texts) {
  const fonts = {};
  const pieces = texts.map((s) => {
    const { w, h, lines } = layoutOf(s), out = marginOf(s);
    if (usesOwn(s)) fonts[s.own.family] = s.own.data;
    return {
      w: w + 2 * out, h: h + 2 * out, size: sizeOf(s), line: leadOf(s), fonts: fontsOf(s), bold: isBold(s), italic: isItalic(s), color: s.color, space: (usesOwn(s) && s.space) || 0,
      lines: lines.map((l) => ({ text: l.text, x: l.x + out, y: l.y + out, w: l.w, rtl: l.rtl })),
    };
  });
  return window.api.typeset(pieces, fonts);
}
