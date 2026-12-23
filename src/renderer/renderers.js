// Drawing each kind of file into the page: Word, PDF, slides, sheets, images, text.

// ---------- opening documents ----------

let docxCount = 0;
async function renderDocx(bytes, host) {
  // docx-preview measures tab stops on screen; the patch in patches/ hands that step over,
  // to run once the fixes below have settled the text.
  let layTabs;
  const options = { inWrapper: true, ignoreLastRenderedPageBreak: false, experimental: true, whenLaidOut: (fn) => (layTabs = fn) };
  const parsed = await docx.parseAsync(await prepareWordXml(bytes), options);
  DocxEdit.tagParagraphs(parsed);
  const drawn = await docx.renderDocument(parsed, options);
  keepStylesInside(drawn, host);
  host.append(...drawn);
  host.querySelectorAll('.docx-wrapper > section.docx').forEach((p) => p.classList.add('pv-page'));
  numberSplitParagraphsOnce(host);
  dropSplitOnlyPages(host);
  fillPageNumbers(host);
  keepBlankLines(host);
  sizeNumbersLikeText(host);
  anchorFromParagraphTop(host);
  if (host.querySelector('[class$="-tab-stop"]')) {
    // A font that came with the file changes how wide the text is.
    host.getBoundingClientRect();
    await document.fonts.ready;
    // It measures on screen but converts with an unzoomed scale, so at any zoom but 100%
    // tabs came out the wrong width (a right-aligned "Page 2 of 4" sat next to the text).
    if (docEl.contains(host)) host.style.transform = `scale(${1 / state.zoom})`;
    layTabs?.();
    host.style.transform = '';
  }
  // docx-preview makes a blob URL for each picture and font and never frees them.
  return () => new Set(host.innerHTML.match(/blob:[^"')&\s]+/g)).forEach((url) => URL.revokeObjectURL(url));
}

// docx-preview's styles use the same class names for every file, so a second one drawn
// beside or ahead of the open one would restyle it.
function keepStylesInside(nodes, host) {
  const name = 'pv-docx-' + ++docxCount;
  host.classList.add(name);
  for (const style of nodes) {
    if (style.tagName === 'STYLE' && !style.textContent.includes('@font-face')) style.textContent = `@scope (.${name}) {\n${style.textContent}\n}`;
  }
}

// A picture anchored to a paragraph is placed from the top of that paragraph, and Word
// counts the space before the paragraph as part of it. docx-preview places it from the
// top of the text instead, so a picture under a heading with space before sat that much
// lower than in Word, over the next heading. Checked against Word's own PDF of a report.
function anchorFromParagraphTop(host) {
  for (const holder of host.querySelectorAll('section.docx p div[style*="width: 0px"][style*="height: 0px"]')) {
    const p = holder.closest('p');
    const before = parseFloat(getComputedStyle(p).marginTop) || 0;
    if (before && holder.style.top) holder.style.top = `calc(${holder.style.top} - ${before}px)`;
  }
}

// When a document has its own page break before a heading and Word's page-break mark
// also opens that heading, the empty first half of the cut ends up alone on a page: a
// blank page Word never shows. Such a page goes. A page left blank on purpose has no cut
// paragraph on it, so it stays.
function dropSplitOnlyPages(host) {
  for (const page of host.querySelectorAll('.docx-wrapper > section.docx')) {
    const blank = !page.textContent.trim() && !page.querySelector('img, svg, canvas, table');
    if (blank && page.querySelector('.pv-cont')) page.remove();
  }
}

// Word-only details are rewritten in the copy being drawn, before docx-preview reads it;
// saving still uses the original file.
//
// Shading can be a pattern: "15% of black over white", which Word draws as light grey.
// docx-preview uses only the white, so shaded table headers came out white. Patterns
// become the colour Word draws.
//
// Page numbers are fields Word works out as it lays out pages; files written by other
// tools often store no result, and docx-preview shows only the stored result, so footers
// read "Page  of". PAGE and NUMPAGES fields become markers that fillPageNumbers fills in
// once the pages exist.
const PAGE_MARK = '⁣PAGE⁣';
const PAGES_MARK = '⁣NUMPAGES⁣';

// A tab typed straight into the text is a real tab to Word, moving to the next tab stop
// ("PUBLIC" to the right margin of a header). docx-preview kept it as text, which a page
// shows as a single space. Each one becomes Word's own tab element.
function realTabs(xml) {
  return xml.replace(/<w:t(\s[^>]*)?>([^<]*\t[^<]*)<\/w:t>/g, (_m, _attrs, text) =>
    text.split('\t').map((part) => (part ? `<w:t xml:space="preserve">${part}</w:t>` : '')).join('<w:tab/>'));
}

function blendShading(xml) {
  const hex = (v, fallback) => (/^[0-9a-f]{6}$/i.test(v || '') ? v : fallback);
  return xml.replace(/<w:shd ([^>]*)\/>/g, (tag, attrs) => {
    const get = (name) => new RegExp(`w:${name}="([^"]*)"`).exec(attrs)?.[1];
    const val = get('val');
    const share = val === 'solid' ? 1 : /^pct(\d+)$/.test(val || '') ? Number(val.slice(3)) / 100 : null;
    if (share === null) return tag;
    const fill = hex(get('fill'), 'FFFFFF');
    const ink = hex(get('color'), '000000');  // "auto" pattern colour is black
    const mix = [0, 2, 4].map((i) => {
      const f = parseInt(fill.slice(i, i + 2), 16), c = parseInt(ink.slice(i, i + 2), 16);
      return Math.round(f * (1 - share) + c * share).toString(16).padStart(2, '0');
    }).join('');
    return `<w:shd w:val="clear" w:color="auto" w:fill="${mix.toUpperCase()}"/>`;
  });
}

function markPageFields(xml) {
  const mark = (code) => (/^NUMPAGES|^SECTIONPAGES/.test(code) ? PAGES_MARK : PAGE_MARK);
  // A field in runs: begin, the instruction, separate, any stored result, end. (?<!\/)
  // passes over an empty <w:r/>, which has no end tag to stop at.
  xml = xml.replace(
    /<w:r\b[^>]*(?<!\/)>(?:(?!<\/w:r>)[\s\S])*?<w:fldChar w:fldCharType="begin"[^>]*\/>(?:(?!<\/w:r>)[\s\S])*<\/w:r>\s*<w:r\b[^>]*(?<!\/)>((?:(?!<\/w:r>)[\s\S])*?)<w:instrText[^>]*>\s*(PAGE|NUMPAGES|SECTIONPAGES)\b[^<]*<\/w:instrText>(?:(?!<\/w:r>)[\s\S])*<\/w:r>[\s\S]*?<w:fldChar w:fldCharType="end"[^>]*\/>(?:(?!<\/w:r>)[\s\S])*<\/w:r>/g,
    (_m, before, code) => `<w:r>${/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(before)?.[0] || ''}<w:t>${mark(code)}</w:t></w:r>`,
  );
  // A simple field: <w:fldSimple w:instr="PAGE">…</w:fldSimple>, or with no result, "/>".
  return xml.replace(/<w:fldSimple [^>]*w:instr="\s*(PAGE|NUMPAGES|SECTIONPAGES)\b[^"]*"[^>]*?(?:\/>|>[\s\S]*?<\/w:fldSimple>)/g,
    (_m, code) => `<w:r><w:t>${mark(code)}</w:t></w:r>`);
}

async function prepareWordXml(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  for (const file of zip.file(/^word\/(document|header\d*|footer\d*)\.xml$/)) {
    const xml = await file.async('string');
    const out = realTabs(markPageFields(xml));
    zip.file(file.name, file.name === 'word/document.xml' ? blendShading(out) : out);
  }
  return zip;  // the patch in patches/ lets docx-preview take it as it is
}

// Fills the page-number markers: each page's own number, and the page count.
function fillPageNumbers(host) {
  const all = [...host.querySelectorAll('.docx-wrapper > section.docx')];
  all.forEach((page, i) => {
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.data.includes('⁣')) n.data = n.data.replaceAll(PAGE_MARK, String(i + 1)).replaceAll(PAGES_MARK, String(all.length));
    }
  });
}

// Word gives an empty paragraph a line of its own height; a web page collapses it to
// nothing. Documents use runs of empty lines to leave room, for example under a picture
// set in front of the text, so without them the next heading slides under the picture.
// The line comes from an invisible character after the last run (in CSS, so the text of
// the page stays the same for find and the outline).
function keepBlankLines(host) {
  for (const p of host.querySelectorAll('section.docx p')) {
    if (p.classList.contains('pv-cont') || p.textContent.trim() || p.querySelector('img, svg, canvas, table')) continue;
    // A paragraph with no runs at all still has its style's font in Word; an empty run
    // picks up the style's run formatting, which docx-preview applies to spans.
    const spans = p.querySelectorAll('span');
    if (spans.length) spans[spans.length - 1].classList.add('pv-blank');
    else p.append(Object.assign(document.createElement('span'), { className: 'pv-blank' }));
  }
}

// Word draws a list number in the font of the paragraph's text unless the list sets its
// own. docx-preview puts the text's size and font on the runs, so the number came out at
// the page's default size, small beside a large heading. Lifting the first run's font
// onto the paragraph lets the number take it; a font the list sets itself still wins.
function sizeNumbersLikeText(host) {
  for (const p of host.querySelectorAll('section.docx p[class*="docx-num-"]')) {
    const run = [...p.querySelectorAll('span')].find((s) => s.textContent.trim());
    if (!run) continue;
    const f = getComputedStyle(run);
    Object.assign(p.style, { fontSize: f.fontSize, fontFamily: f.fontFamily, fontWeight: f.fontWeight, color: f.color });
  }
}

// Word marks where it last broke the pages, and docx-preview cuts a paragraph in two at
// such a mark to match. When the mark opens a numbered heading, both halves would show
// and count its number: a lone "1." at the foot of one page, and every later heading one
// too high. Only the first half with text keeps the number.
function numberSplitParagraphsOnce(host) {
  const parts = new Map();
  for (const p of host.querySelectorAll('[class*="pv-para-"]')) {
    const n = /pv-para-(\d+)/.exec(p.className)?.[1];
    if (n) parts.set(n, [...(parts.get(n) || []), p]);
  }
  for (const halves of parts.values()) {
    if (halves.length < 2) continue;
    const keep = halves.find((p) => p.textContent.trim()) || halves[0];
    for (const p of halves) if (p !== keep) p.classList.add('pv-cont');
  }
}

let pptxModule;
const loadPptx = () =>
  (pptxModule ||= import('../../node_modules/@aiden0z/pptx-renderer/dist/aiden0z-pptx-renderer.browser.es.js')
    .catch((e) => { pptxModule = null; throw e; }));

// Every slide has its place from the start. The first two are drawn before the deck shows,
// the ones that come into view right away, and the rest between the user's actions.
async function renderPptx(bytes, host) {
  const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await loadPptx();
  host.classList.add('pv-slides');
  let mount;
  const deck = await PptxViewer.open(bytes, host, {
    fitMode: 'none',
    zoomPercent: 100,
    zipLimits: RECOMMENDED_ZIP_LIMITS,
    // Slides and pictures are read when they're drawn.
    lazySlides: true,
    lazyMedia: true,
    pdfjs: false,
    // The library's own way takes slides away again once out of view, along with anything
    // placed on them. mountLater, from the patch in patches/, hands over the drawing instead.
    listOptions: { windowed: true, initialSlides: 2, batchSize: 1000, mountLater: (fn) => (mount = fn) },
  });
  const slides = [...host.querySelectorAll('[data-slide-index] > div')];
  if (!slides.length) {
    deck.destroy();
    throw new Error('No slides found');
  }
  slides.forEach((p) => p.classList.add('pv-page'));
  const left = new Set(slides.slice(2));
  const draw = (p) => {
    if (!left.delete(p)) return;
    seen.unobserve(p);
    const placed = [...p.querySelectorAll('.stamp')];  // drawing a slide empties its box
    mount(slides.indexOf(p));
    p.append(...placed);
  };
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && draw(e.target)), { root: viewer, rootMargin: '600px 0px' });
  left.forEach((p) => seen.observe(p));

  const rest = drawRest(left, draw);
  return {
    cleanup: () => { rest.stop(); seen.disconnect(); deck.destroy(); },
    ensureText: rest.now,
    beforePrint: rest.now,
    outline: () => rest.now().then(headingOutline),
  };
}

// Does work(item) for everything in the set, a little at a time while the user pauses.
// now() goes on without waiting for a pause; both end when the set is empty.
function drawRest(left, work) {
  let stopped = false, hurry = false;
  const done = (async () => {
    let since = 0;
    while (left.size && !stopped) {
      if (!hurry && !resting()) { await new Promise((r) => setTimeout(r, 60)); continue; }
      if (performance.now() - since > 10) {
        await new Promise((r) => setTimeout(r));
        since = performance.now();
        if (stopped) return;
      }
      const [next] = left;
      if (next) work(next);
    }
  })();
  return { stop: () => (stopped = true), now: () => { hurry = true; return done; } };
}

// Large photos are shown at most this wide; saving writes them back at full size.
const MAX_IMAGE_WIDTH = 1000;
async function renderImage(bytes, host, path, rotation) {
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
  // Turned with Ctrl+R: the picture is redrawn turned, so saving keeps the turn.
  let turned = null;
  if (rotation) {
    const c = document.createElement('canvas');
    const side = rotation % 180 !== 0;
    c.width = side ? h : w;
    c.height = side ? w : h;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    turned = URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/png')));
    img.src = turned;
    await img.decode();
    [w, h] = [c.width, c.height];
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
  return () => { URL.revokeObjectURL(url); if (turned) URL.revokeObjectURL(turned); };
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

// A highlight or note as a real PDF annotation, so other PDF readers show it and its note.
// Corners are turned into PDF points through the page's viewport, which handles turned pages.
function annotation({ PDFHexString, PDFString }, doc, s, viewport) {
  const pt = (x, y) => viewport.convertToPdfPoint(x, y);
  const common = { Type: 'Annot', F: 4, M: PDFString.fromDate(new Date()), Contents: PDFHexString.fromText(s.note || '') };
  if (s.kind === 'note') {
    const [x, y] = pt(s.x, s.y);
    return doc.context.obj({ ...common, Subtype: 'Text', Name: 'Comment', Open: false, C: [1, 0.84, 0.2], Rect: [x, y - 18, x + 18, y] });
  }
  const quads = s.rects.flatMap((r) => [pt(r.x, r.y), pt(r.x + r.w, r.y), pt(r.x, r.y + r.h), pt(r.x + r.w, r.y + r.h)].flat());
  const xs = quads.filter((_v, i) => i % 2 === 0), ys = quads.filter((_v, i) => i % 2 === 1);
  return doc.context.obj({ ...common, Subtype: 'Highlight', C: [1, 0.84, 0.2], QuadPoints: quads, Rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
}
const MAX_CANVAS_PIXELS = 24e6;  // an A4 page at 400% on a 125% screen

// Pages are laid out at once from their sizes, and drawn as they scroll near, so a
// 300-page file opens as fast as a 3-page one. Each is drawn at exactly the size it's shown,
// and again after a zoom: scaled either way, small text goes soft and thin lines vanish.
// Out of view, the last few stay drawn, up to about 300 MB.
// The text layer on top makes the text selectable.
const KEPT_PIXELS = 80e6;
async function renderPdf(bytes, host, _path, rotation) {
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
  try {
    return await drawPdf(pdfjs, task, host, rotation);
  } catch (e) {
    task.destroy();
    throw e;
  }
}

async function drawPdf(pdfjs, task, host, rotation) {
  const doc = await task.promise;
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
    v.el.append(layer);
    v.words = new pdfjs.TextLayer({ textContentSource: v.page.streamTextContent(), container: layer, viewport: v.viewport });
    return (v.text = v.words.render().catch(() => layer.remove()));
  }

  // A canvas of the page at res pixels per CSS pixel, or null if a newer drawing of it
  // took over.
  async function paint(v, res) {
    v.task?.cancel();
    const vp = v.page.getViewport({ scale: PT * res, rotation: v.viewport.rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    v.res = res;
    const task = (v.task = v.page.render({ canvas, viewport: vp }));
    try {
      await task.promise;
      return v.task === task ? canvas : null;
    } catch (e) {
      if (e instanceof pdfjs.RenderingCancelledException) return null;
      if (v.task === task) v.res = 0;  // so it's tried again
      throw e;
    }
  }
  const atMost = (v, res) => Math.min(res, Math.sqrt(MAX_CANVAS_PIXELS / (v.viewport.width * v.viewport.height)));

  const near = new Set();
  const drawn = new Set();  // oldest first
  let printing = false;
  let closed = false;

  async function draw(v) {
    const res = atMost(v, devicePixelRatio * state.zoom);
    if (Math.abs(v.res - res) < 0.001) return line(v);
    const canvas = await paint(v, res);
    if (closed) return;
    if (canvas) {
      show(v, canvas);
      line(v);
    }
    if (!v.text) addTextLayer(v);
    if (!v.tips) addNoteTips(v);
    drawn.delete(v);
    drawn.add(v);
    if (!printing) blankFar(KEPT_PIXELS);
  }

  // Lines the drawing up with the screen's pixels, one for one. Between two of them, each
  // letter would be smeared over both. The browser rounds a box's place and size to whole
  // screen pixels before it applies the zoom, so the drawing gets a box that's whole then,
  // and is moved by what the zoom leaves over.
  function line(v) {
    if (v.url || !v.res) return;
    const dpr = devicePixelRatio, { zoom } = state, { style } = v.shown;
    const at = v.el.getBoundingClientRect(), doc = docEl.getBoundingClientRect(), port = viewer.getBoundingClientRect();
    const off = (page, from, corner) => {
      // Halves go up; the 0.01 is for ones measured a hair under.
      const x = (from - corner) * dpr + Math.round(((page - from) * dpr) / zoom + 0.01) * zoom;
      return (Math.round(x) - x) / (dpr * zoom);
    };
    style.width = v.shown.width / dpr + 'px';
    style.height = v.shown.height / dpr + 'px';
    style.transformOrigin = '0 0';
    style.transform = `translate(${off(at.left, doc.left, port.left)}px, ${off(at.top, doc.top, port.top)}px) scale(${dpr / v.res})`;
  }

  // Frees the drawings that have been out of view longest, down to keep pixels in all.
  function blankFar(keep) {
    let all = 0;
    for (const v of drawn) all += v.shown.width * v.shown.height;
    for (const v of drawn) {
      if (all <= keep) return;
      if (near.has(v)) continue;
      all -= v.shown.width * v.shown.height;
      v.task?.cancel();
      v.task = null;
      v.res = 0;
      show(v, document.createElement('canvas'));
      drawn.delete(v);
    }
  }

  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = e.target.pdfView;
      if (e.isIntersecting) { near.add(v); draw(v).catch(console.error); }
      else near.delete(v);
    }
  }, { root: viewer, rootMargin: '1200px 0px' });
  views.forEach((v) => seen.observe(v.el));

  // Printing needs every page in the document at once. As canvases, 300 pages would take
  // 4 GB, so each is drawn, packed as a PNG and shown as a picture instead.
  async function beforePrint() {
    printing = true;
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
  }

  // Find needs the text of every page, not just the drawn ones, and to its end: a page being
  // drawn may have its text still coming.
  const ensureText = () => Promise.all(views.map((v) => v.text || addTextLayer(v)));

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

  return {
    ensureText,
    info,
    outline,
    cleanup: () => {
      closed = true;
      seen.disconnect();
      for (const v of views) {
        v.task?.cancel();
        v.words?.cancel();  // PDF.js keeps a page for good while its text is loading
        if (v.url) URL.revokeObjectURL(v.url);
      }
      task.destroy();
    },
    onZoom: () => near.forEach((v) => draw(v).catch(console.error)),
    beforePrint,
    afterPrint,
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
    const lib = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
    const { PDFDocument, degrees } = lib;
    const doc = await PDFDocument.load(state.data, { updateMetadata: false });
    for (const s of state.stamps) {
      const { page, viewport } = s.page.pdfView;
      if (s.kind === 'highlight' || s.kind === 'note') {
        doc.getPage(page.pageNumber - 1).node.addAnnot(doc.context.register(annotation(lib, doc, s, viewport)));
        continue;
      }
      const { png, w, h } = s.kind === 'text' ? textToPng(s) : s;
      const image = await doc.embedPng(DocxEdit.dataUrlBytes(png));
      const at = PdfPlace.pdfPlacement({ x: s.x, y: s.y, w, h }, viewport, PT);
      doc.getPage(page.pageNumber - 1).drawImage(image, {
        x: at.x, y: at.y, width: at.width, height: at.height, rotate: degrees(at.rotation),
      });
    }
    for (const p of state.rotation ? doc.getPages() : []) {
      p.setRotation(degrees((p.getRotation().angle + state.rotation + 360) % 360));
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
  updateTools();
  await openPath(target, false, 0);  // the turn is saved in the file now
  toast('Saved ' + baseName(target));
}

// ---------- spreadsheets ----------

// Asks sheet-worker.js, one worker for each file. Starting one takes a while, and it reads
// faster after its first file, so one is kept ready and used again.
let spareWorker;
const readySheets = () => (spareWorker ||= new Worker('sheet-worker.js', { type: 'module' }));
function sheetReader() {
  const worker = readySheets();
  spareWorker = null;
  const asked = new Map();
  let count = 0;
  const fail = (e) => { asked.forEach(({ reject }) => reject(e)); asked.clear(); };
  worker.onmessage = ({ data: { id, value, error } }) => {
    if (!asked.has(id)) return;
    const { resolve, reject } = asked.get(id);
    asked.delete(id);
    if (error) reject(new Error(error));
    else resolve(value);
  };
  worker.onerror = (e) => fail(new Error(e.message || 'The spreadsheet reader did not start'));
  return {
    ask: (message) => new Promise((resolve, reject) => {
      asked.set(++count, { resolve, reject });
      worker.postMessage({ id: count, ...message });
    }),
    stop: () => {
      if (asked.size || spareWorker) worker.terminate();
      else (spareWorker = worker).postMessage({ source: '' });  // lets go of the file
      fail(new Error('Closed'));
    },
  };
}

// The room a cell needs for the widest of these, as style.css draws it.
let measure;
function textWidth(texts) {
  if (!measure) {
    measure = document.createElement('canvas').getContext('2d');
    measure.font = '13px Calibri, "Segoe UI", sans-serif';
  }
  return Math.ceil(Math.max(...texts.map((t) => measure.measureText(t).width))) + 14;
}

// The edge of a column's letter: dragged, it sets the column's width; double-clicked, it
// sets null, for the width the column came with.
function columnEdge(cell, width, set) {
  const edge = document.createElement('div');
  edge.className = 'col-edge';
  edge.title = 'Drag to resize. Double-click to reset.';
  edge.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const from = e.clientX, was = width();
    const scale = cell.getBoundingClientRect().width / was;
    edge.setPointerCapture(e.pointerId);
    edge.onpointermove = (ev) => set(Math.max(24, Math.round(was + (ev.clientX - from) / scale)));
    edge.onlostpointercapture = () => (edge.onpointermove = null);
  });
  edge.addEventListener('dblclick', () => set(null));
  return edge;
}

// View only: each sheet as a table, with the column letters and row numbers Excel shows,
// merged cells, column widths, and numbers and cells looking as the file says. Long text
// wraps, and the headings stay in view. The rows go in as
// blocks, each a table of its own: the first at once, the rest while the page is already
// usable, and the browser lays out only the blocks in view.
const BLOCK_ROWS = 100;
const WIDEST = 320;  // px a column grows to for its text; longer text wraps
const WIDEST_WORD = 160;  // the same for a single word
let sheetCount = 0;
async function renderSheet(bytes, host, path) {
  const ext = extOf(path);
  const reader = sheetReader();
  let names, first;
  try {
    [names, first] = await Promise.all([
      reader.ask({ ext, source: ext === 'csv' || ext === 'tsv' ? decodeText(bytes) : bytes }),
      reader.ask({ sheet: 0 }),
    ]);
  } catch (e) {
    reader.stop();
    throw e;
  }
  // The other sheets are read while the first is on screen.
  const sheets = names.map((_, i) => (i ? null : Promise.resolve(first)));
  const sheet = (i) => (sheets[i] ||= reader.ask({ sheet: i }));

  const view = document.createElement('div');
  view.className = 'pv-sheets';
  const tabs = document.createElement('div');
  tabs.className = 'sheet-tabs';
  tabs.role = 'tablist';
  const page = document.createElement('div');
  const name = 'sheet-' + ++sheetCount;  // its styles are its own
  page.className = 'pv-page pv-sheet ' + name;
  const rules = document.createElement('style');
  const note = document.createElement('p');
  note.className = 'sheet-note';

  let filled = Promise.resolve();
  let turn = 0;
  const resized = names.map(() => new Map());  // for each sheet, the columns the user resized
  async function show(i) {
    const mine = ++turn;
    [...tabs.children].forEach((t, n) => t.setAttribute('aria-selected', n === i));
    const ws = i ? await sheet(i) : first;
    if (mine !== turn) return;
    note.hidden = true;
    if (!ws) {
      page.replaceChildren(Object.assign(document.createElement('p'), { className: 'sheet-empty', textContent: 'This sheet is empty.' }));
      return;
    }
    const { firstRow, firstCol, lastRow, letters, merges, pinned } = ws;
    const lastCol = firstCol + letters.length - 1;
    if (ws.cut) {
      note.hidden = false;
      note.textContent = `Showing the first ${(lastRow - firstRow + 1).toLocaleString()} rows.`;
    }
    const covered = new Set();
    const spans = new Map();
    for (const m of merges) {
      spans.set(m.s.r + ',' + m.s.c, [Math.min(m.e.r, lastRow) - m.s.r + 1, m.e.c - m.s.c + 1]);
      for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) covered.add(r + ',' + c);
    }

    const textAt = (r, c) => ws.rows[r - firstRow][c - firstCol];
    const alone = (r, c) => !spans.has(r + ',' + c) && !covered.has(r + ',' + c);
    // Text Excel lets run on over the empty cells beside it, such as a title.
    const runsOn = (r, c) => c < lastCol && !ws.kinds[r - firstRow][c - firstCol] && !ws.wraps[r - firstRow]?.[c - firstCol]
      && !textAt(r, c + 1) && alone(r, c) && !textAt(r, c).includes('\n') && !covered.has(r + ',' + (c + 1));

    const widths = [Math.max(40, textWidth([String(lastRow + 1)]))];
    for (let c = firstCol; c <= lastCol; c++) {
      // Wider if its text needs it, up to a point; a number is never cut or wrapped. The
      // longest few by letters include the widest.
      // Text the file wraps needs no more room than its longest word, or all of it if short.
      const words = ['', '', ''], numbers = ['', '', ''];
      let word = '';
      for (let r = firstRow; r <= lastRow; r++) {
        const text = textAt(r, c);
        if (ws.wraps[r - firstRow]?.[c - firstCol] && alone(r, c)) {
          for (const w of text.length <= 12 ? [text] : text.split(/\s+/)) if (w.length > word.length) word = w;
        }
        const longest = ws.kinds[r - firstRow][c - firstCol] ? numbers : words;
        if (text.length <= longest[2].length || !alone(r, c) || (longest === words && (ws.wraps[r - firstRow]?.[c - firstCol] || runsOn(r, c)))) continue;
        longest[2] = text;
        longest.sort((x, y) => y.length - x.length);
      }
      widths.push(Math.max(40, Math.min(500, ws.widths[c - firstCol]), Math.min(WIDEST, textWidth(words)), Math.min(WIDEST_WORD, textWidth([word]) * 1.1), textWidth(numbers)));
    }
    const auto = [...widths];
    for (const [n, w] of resized[i]) widths[n] = w;
    const total = () => widths.reduce((n, w) => n + w, 0);
    const makeTable = (rows) => {
      const table = document.createElement('table');
      table.style.width = total() + 'px';
      const colgroup = document.createElement('colgroup');
      for (const w of widths) colgroup.append(Object.assign(document.createElement('col'), { style: `width: ${w}px` }));
      table.append(colgroup, ...rows);
      return table;
    };
    const th = (text) => Object.assign(document.createElement('th'), { textContent: text });

    const headRow = document.createElement('tr');
    headRow.append(th(''), ...letters.map(th));
    const setWidth = (n, w) => {
      if (w === auto[n]) resized[i].delete(n);
      else resized[i].set(n, w);
      widths[n] = w;
      page.style.width = total() + 'px';
      for (const table of page.querySelectorAll('table')) {
        table.style.width = page.style.width;
        table.querySelector('colgroup').children[n].style.width = w + 'px';
      }
      runOn();
      sizeToScale();
    };
    [...headRow.children].slice(1).forEach((cell, k) => cell.append(columnEdge(cell, () => widths[k + 1], (w) => setWidth(k + 1, w ?? auto[k + 1]))));
    const head = document.createElement('div');
    head.className = 'sheet-head';
    head.append(makeTable([headRow]));

    // Bold, larger and fixed-width text is wider than it measures here.
    const scaleOf = (look) => {
      const css = ws.styles[look - 1] || '';
      return ((parseFloat(/font-size: ([\d.]+)/.exec(css)?.[1]) || 13) / 13) * (css.includes('font-family') ? 1.4 : 1.15);
    };
    const fillOf = (r, c) => /background: [^;]*/.exec(ws.styles[ws.looks[r - firstRow]?.[c - firstCol] - 1])?.[0];
    // The text that runs on does so only while it fits: over a cell with text it would cover it.
    const running = new Map();  // the cell's element -> where it is, and how wide its text is
    const runOn = (cells = running) => {
      for (const [td, { r, c, wide }] of cells) {
        let room = widths[c - firstCol + 1];
        for (let n = c + 1; n <= lastCol && room < wide && !textAt(r, n) && !covered.has(r + ',' + n); n++) room += widths[n - firstCol + 1];
        td.classList.toggle('runs-on', wide > widths[c - firstCol + 1] && wide <= room);
      }
    };

    // A block never ends inside a merged cell. The headings are one of their own.
    const blocks = [];
    for (let from = firstRow; from <= lastRow;) {
      let to = Math.min(from + BLOCK_ROWS - 1, lastRow);
      if (from === pinned?.[0]) to = Math.min(pinned[1], lastRow);
      else if (from < pinned?.[0]) to = Math.min(to, pinned[0] - 1);
      for (let m; (m = merges.find((x) => x.s.r <= to && Math.min(x.e.r, lastRow) > to));) to = Math.min(m.e.r, lastRow);
      const el = document.createElement('div');
      el.className = 'sheet-rows' + (from === pinned?.[0] ? ' pinned' : '');
      blocks.push({ el, from, to });
      from = to + 1;
    }
    const fill = ({ el, from, to }) => {
      const rows = [], mayRun = new Map();
      for (let r = from; r <= to; r++) {
        const tr = document.createElement('tr');
        tr.append(th(r + 1));
        for (let c = firstCol; c <= lastCol; c++) {
          if (covered.has(r + ',' + c)) continue;
          const td = document.createElement('td');
          const text = td.textContent = textAt(r, c);
          const kind = ws.kinds[r - firstRow][c - firstCol];
          const look = ws.looks[r - firstRow]?.[c - firstCol];
          if (kind || look) td.className = kind + (look ? ' s' + look : '');
          if (text.length * 7 * scaleOf(look) > widths[c - firstCol + 1] && runsOn(r, c)) {
            const wide = textWidth([text]) * scaleOf(look);
            let room = widths[c - firstCol + 1], to = c;
            while (to < lastCol && !textAt(r, to + 1) && alone(r, to + 1) && fillOf(r, to + 1) === fillOf(r, c)) room += widths[++to - firstCol + 1];
            // Too long even for the empty cells beside it: it takes them all, and wraps there.
            if (wide > room) td.colSpan = to - c + 1;
            else mayRun.set(td, { r, c, wide });
          }
          const span = spans.get(r + ',' + c);
          if (span) [td.rowSpan, td.colSpan] = span;
          tr.append(td);
          if (!span) c += td.colSpan - 1;
        }
        rows.push(tr);
      }
      runOn(mayRun);
      mayRun.forEach((at, td) => running.set(td, at));
      el.replaceChildren(makeTable(rows));
      el.style.height = '';
    };
    page.style.width = total() + 'px';
    page.classList.toggle('no-grid', !ws.grid);
    rules.textContent = ws.styles.map((css, n) => `.pv-sheet.${name} .s${n + 1} { ${css} }`).join('\n');
    page.replaceChildren(head, ...blocks.map((b) => b.el));
    let drawn = 0;
    for (let rows = 0; drawn < blocks.length && rows < BLOCK_ROWS / 2; drawn++) {
      fill(blocks[drawn]);
      rows += blocks[drawn].to - blocks[drawn].from + 1;
    }
    page.style.setProperty('--head', head.offsetHeight - 1 + 'px');
    // Headings that would take up much of the window scroll away as usual.
    const heading = page.querySelector('.pinned');
    if (heading && heading.offsetHeight > viewer.clientHeight * 0.4) heading.classList.remove('pinned');
    // The others hold their place until they're filled, and again whenever they're out of view.
    // How high is a guess from how many lines their text wraps to.
    for (const { el, from, to } of blocks.slice(drawn)) {
      let lines = 0;
      for (let r = from; r <= to; r++) {
        let most = 1;
        for (let c = firstCol; c <= lastCol; c++) {
          const { length } = textAt(r, c);
          if (length * 6.5 > widths[c - firstCol + 1] * most && !ws.kinds[r - firstRow][c - firstCol] && alone(r, c) && !runsOn(r, c)) most = Math.ceil((length * 6.5) / (widths[c - firstCol + 1] - 13));
        }
        lines += most;
      }
      const height = lines * 17.5 + (to - from + 1) * 5 + 'px';
      el.style.height = height;
      el.style.containIntrinsicSize = `${total()}px auto ${height}`;
    }
    await (async () => {
      let since = performance.now();
      for (const b of blocks.slice(drawn)) {
        if (performance.now() - since > 12) {
          await new Promise((r) => setTimeout(r));
          since = performance.now();
        }
        if (mine !== turn) return;
        fill(b);
      }
    })();
  }

  names.forEach((title, i) => {
    const tab = document.createElement('button');
    tab.role = 'tab';
    tab.textContent = title;
    tab.onclick = () => {
      filled = show(i).catch(() => toast('This sheet could not be read.', 5000));
      if (findOpen()) filled.then(runFind);
    };
    tabs.append(tab);
  });
  tabs.hidden = names.length < 2;
  view.append(rules, tabs, note, page);
  host.append(view);
  filled = show(0);
  const later = setTimeout(() => names.forEach((_, i) => sheet(i).catch(() => {})), 400);
  return {
    cleanup: () => { turn++; clearTimeout(later); reader.stop(); },
    ensureText: () => filled,
    info: async () => [['Sheets', String(names.length)], ...(await officeProps(bytes))],
  };
}

// ---------- text and Markdown ----------

const MAX_TEXT = 5 * 1024 * 1024;

// UTF-8 unless the file starts with a UTF-16 byte-order mark, or isn't valid UTF-8: then
// Western Windows text, which older programs still write.
function decodeText(bytes) {
  const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  try {
    // stream: a file cut at the limit may end in the middle of a letter.
    return new TextDecoder(enc, { fatal: true }).decode(bytes, { stream: true });
  } catch {
    return new TextDecoder(enc === 'utf-8' ? 'windows-1252' : enc).decode(bytes);
  }
}

let markdownIt;
async function renderText(bytes, host, path) {
  if (FileTypes.looksBinary(bytes)) return renderCannotShow(host, path);
  const max = kindOf(path) === 'other' ? FileTypes.OTHER_LIMIT : MAX_TEXT;
  let text = decodeText(bytes.subarray(0, max));
  if (bytes.length > max) text += `\n\n[Only the first ${max / 1024 / 1024} MB is shown.]`;
  const page = document.createElement('div');
  page.className = 'pv-page pv-text';
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  // Web pages show as source: drawing them would run their scripts. Open in browser runs them.
  if (!['md', 'markdown'].includes(extOf(path))) {
    const pre = document.createElement('pre');
    const long = text.length > BLOCK_CHARS * 3;
    const colored = !long && extOf(path) !== 'txt' && await colorCode(text, extOf(path)).catch(() => null);
    page.append(pre);
    host.append(stack);
    if (long) return textInBlocks(pre, text, extOf(path));
    if (colored) pre.innerHTML = colored;
    else pre.textContent = text || 'This file is empty.';
    return;
  }
  const urls = [];
  await renderMarkdown(text, page, dirName(path), urls);
  host.append(stack);
  return () => urls.forEach((u) => URL.revokeObjectURL(u));
}

// Code in its language's colours, going by the extension. Past this size it takes too long.
const MAX_COLORED = 300 * 1024;
const LANGUAGES = { jsonl: 'json', html: 'xml', htm: 'xml' };
const loadHljs = () => import(NODE_MODULES + '@highlightjs/cdn-assets/es/highlight.min.js').then((m) => m.default);
async function colorCode(text, ext) {
  if (!text) return null;
  const hljs = await loadHljs();
  const language = LANGUAGES[ext] || ext;
  return hljs.getLanguage(language) ? hljs.highlight(text, { language, ignoreIllegals: true }).value : null;
}

// The same for a long text, in a worker: a hundred thousand characters take a quarter of a
// second, and the page would stand still for it.
let colorWorker, colorCount = 0;
function colorAside(text, ext) {
  if (ext === 'txt' || text.length > MAX_COLORED) return Promise.resolve(null);
  colorWorker ||= new Worker('color-worker.js', { type: 'module' });
  const id = ++colorCount;
  return new Promise((resolve) => {
    const answer = ({ data }) => {
      if (data.id !== id) return;
      colorWorker.removeEventListener('message', answer);
      resolve(data.html);
    };
    colorWorker.addEventListener('message', answer);
    colorWorker.postMessage({ id, text, language: LANGUAGES[ext] || ext });
  });
}

// A long text goes in as blocks of whole lines, and the browser lays out only those in view:
// all at once, a big log takes half a second. Until a block has been laid out its height is
// worked out from its lines; the real heights follow while the user pauses. It shows plain
// first, and the colours follow too.
const BLOCK_CHARS = 8000;

// Coloured code cut every `size` characters, counting what shows: a tag is nothing, an entity one.
function cutHtml(html, size) {
  const out = [];
  let piece = '', room = size;
  for (const [part] of html.matchAll(/<[^>]+>|&[^;]+;|[^<&]+/g)) {
    if (part[0] === '<') { piece += part; continue; }
    for (let at = 0; at < part.length;) {
      if (!room) { out.push(piece); piece = ''; room = size; }
      const take = part[0] === '&' ? part.length : Math.min(room, part.length - at);
      piece += part.slice(at, at + take);
      room -= part[0] === '&' ? 1 : take;
      at += take;
    }
  }
  return [...out, piece];
}
function textInBlocks(pre, text, ext) {
  const lines = text.split('\n');
  const font = document.createElement('canvas').getContext('2d');
  font.font = '13px Consolas, "Cascadia Mono", monospace';
  const perLine = Math.max(20, Math.floor(708 / font.measureText('0').width));  // the page's width inside its margins
  // A line can be the whole file, as in minified JSON. Those go in pieces of whole rows, cut
  // where they wrap anyway, each a block of its own.
  const longest = Math.ceil(BLOCK_CHARS / 2 / perLine) * perLine;
  const isLong = (line) => line.length > longest * 2;
  const end = (i) => (i < lines.length - 1 ? '\n' : '');
  const spans = [];  // for each block: the lines it holds, or the piece of one
  const blocks = [];
  const add = (content, rows, span) => {
    const el = document.createElement('div');
    el.className = 'text-block';
    el.textContent = content;
    el.style.containIntrinsicHeight = rows * 19.5 + 'px';
    blocks.push(el);
    spans.push(span);
  };
  for (let from = 0; from < lines.length;) {
    const line = lines[from];
    if (isLong(line)) {
      for (let n = 0; n * longest < line.length; n++) {
        const part = line.slice(n * longest, (n + 1) * longest);
        add(part + ((n + 1) * longest < line.length ? '' : end(from)), Math.ceil(part.length / perLine), { from, piece: n, last: (n + 1) * longest >= line.length });
      }
      from++;
      continue;
    }
    let to = from, chars = 0, rows = 0;
    for (; to < lines.length && chars < BLOCK_CHARS && !isLong(lines[to]); to++) {
      chars += lines[to].length + 1;
      rows += Math.max(1, Math.ceil((lines[to].length + 7 * (lines[to].match(/\t/g)?.length || 0)) / perLine));
    }
    add(lines.slice(from, to).join('\n') + end(to - 1), rows, { from, to });
    from = to;
  }

  let gone = false;
  colorAside(text, ext).then(async (html) => {
    if (!html || gone) return;
    const shown = html.split('\n');
    let open = [], cut = [];  // the colour tags the next block starts inside of; the line being cut
    for (let i = 0; i < blocks.length; i++) {
      const { from, to, piece, last } = spans[i];
      if (piece === 0) cut = cutHtml(shown[from], longest);
      const part = piece === undefined ? shown.slice(from, to).join('\n') + end(to - 1) : cut[piece] + (last ? end(from) : '');
      const before = open.join('');
      open = [...open];
      for (const [tag] of part.matchAll(/<span[^>]*>|<\/span>/g)) tag === '</span>' ? open.pop() : open.push(tag);
      // New nodes would drop what's found or selected in the old ones, so that goes first.
      while (!gone && pre.isConnected && (findOpen() || !getSelection().isCollapsed)) await new Promise((r) => setTimeout(r, 300));
      if (gone) return;
      blocks[i].innerHTML = before + part + '</span>'.repeat(open.length);
      if (i % 2) await new Promise((r) => setTimeout(r));
    }
  });

  // As the file has it: a copy across blocks would otherwise get a line break at each.
  pre.addEventListener('copy', (e) => {
    const picked = getSelection();
    if (!picked.rangeCount || !pre.contains(picked.getRangeAt(0).commonAncestorContainer)) return;
    e.clipboardData.setData('text/plain', picked.getRangeAt(0).cloneContents().textContent);
    e.preventDefault();
  });
  pre.replaceChildren(...blocks);

  const left = new Set(blocks.filter((_b, i) => spans[i].piece === undefined));  // a piece's height is known
  const measure = (el) => {
    if (!left.delete(el)) return;
    el.style.contentVisibility = 'visible';
    const height = el.getBoundingClientRect().height / scaleOf(el);
    el.style.containIntrinsicHeight = height + 'px';
    el.style.contentVisibility = '';
  };
  const rest = drawRest(left, measure);
  return {
    cleanup: () => { gone = true; rest.stop(); },
    ensureText: rest.now,
    // The place in the text, as a block and how far down it: heights above may still change.
    mark() {
      const top = viewer.getBoundingClientRect().top;
      const i = blocks.findIndex((el) => el.getBoundingClientRect().bottom > top);
      if (i < 0) return null;
      const box = blocks[i].getBoundingClientRect();
      return { i, at: (top - box.top) / box.height };
    },
    toMark({ i, at }) {
      const el = blocks[Math.min(i, blocks.length - 1)];
      measure(el);
      const box = el.getBoundingClientRect();
      viewer.scrollTop += box.top + at * box.height - viewer.getBoundingClientRect().top;
    },
  };
}

// In place of a file that isn't text or anything Paperview draws or plays. It still counts as open,
// so stepping through a folder goes on past it.
async function renderCannotShow(host, path, why = `${baseName(path)} holds data, not text.`) {
  const size = await window.api.fileInfo(path).then((i) => fmtSize(i.size), () => '');
  const ext = extOf(path);
  const page = document.createElement('div');
  page.className = 'pv-page pv-text pv-cannot';
  page.innerHTML = `${icon('other')}<h2>This file can't be shown</h2><p></p><button type="button">Show in Explorer</button>`;
  page.querySelector('p').textContent = why + (ext || size ? ` (${[ext && ext.toUpperCase(), size].filter(Boolean).join(', ')})` : '');
  page.querySelector('button').onclick = () => fileAction('show', path);
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  host.append(stack);
}

// ---------- Markdown ----------

const loadMarkdown = () => (markdownIt ||= Promise.all([
  import(NODE_MODULES + 'markdown-it/dist/browser/markdown-it.esm.min.mjs'),
  loadHljs(),
]).then(([{ default: MarkdownIt }, hljs]) => new MarkdownIt({
  // html: false shows any HTML in the file as text, so a file can't add its own markup.
  html: false,
  linkify: true,
  highlight: (code, lang) => (lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value : ''),
})).catch((e) => { markdownIt = null; throw e; }));

let mermaidModule;
const loadMermaid = () => (mermaidModule ||= import(NODE_MODULES + 'mermaid/dist/mermaid.esm.min.mjs').then(({ default: m }) => {
  m.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark() ? 'dark' : 'default' });
  return m;
}).catch((e) => { mermaidModule = null; throw e; }));

// dir: the file's folder, for its links and pictures. urls collects the pictures' blob URLs.
async function renderMarkdown(text, page, dir, urls) {
  page.classList.add('markdown');
  // Front matter: the block of settings some tools put at the top, between --- lines.
  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (front) text = text.slice(front[0].length);
  page.innerHTML = (await loadMarkdown()).render(text);
  if (front) page.prepend(frontMatter(front[1]));
  headingIds(page);
  for (const a of page.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (!/^([a-z]+:|#)/i.test(href)) a.dataset.local = joinPath(dir, href.split('#')[0]);
  }
  taskLists(page);
  await Promise.all([localPictures(page, dir, urls), diagrams(page)]);
}

// The settings as a small table; anything that isn't simple "name: value" lines as written.
function frontMatter(yaml) {
  const lines = yaml.split(/\r?\n/).filter((l) => l.trim());
  const simple = lines.every((l) => /^[\w .-]+:\s*\S?/.test(l) && !/^\s/.test(l));
  const box = document.createElement(simple ? 'dl' : 'pre');
  box.className = 'front-matter';
  if (!simple) box.textContent = yaml;
  else for (const l of lines) {
    const [, k, v] = /^([^:]+):\s*(.*)$/.exec(l);
    box.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v.replace(/^["']|["']$/g, '') }));
  }
  return box;
}

// Ids as GitHub makes them, so links like [see](#the-plan) go to their heading.
function headingIds(page) {
  const used = new Map();
  for (const h of page.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const base = h.textContent.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = used.get(base) || 0;
    used.set(base, n + 1);
    h.id = n ? `${base}-${n}` : base;
  }
}

function taskLists(page) {
  for (const li of page.querySelectorAll('li')) {
    const first = li.firstChild?.nodeType === 3 ? li.firstChild : li.firstElementChild?.tagName === 'P' ? li.firstElementChild.firstChild : null;
    const m = first?.nodeType === 3 && /^\[([ xX])\]\s/.exec(first.data);
    if (!m) continue;
    first.data = first.data.slice(m[0].length);
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: m[1] !== ' ', disabled: true });
    first.before(box);
    li.classList.add('task');
    li.parentElement.classList.add('tasks');
  }
}

// Pictures next to the file are read from disk; ones on the web aren't fetched, since a
// document must not reach the network, so they show as their description.
async function localPictures(page, dir, urls) {
  await Promise.all([...page.querySelectorAll('img')].map(async (img) => {
    const src = img.getAttribute('src') || '';
    const bytes = /^[a-z]+:/i.test(src) ? null : await window.api.readPreview(joinPath(dir, src)).catch(() => null);
    if (!bytes) return img.replaceWith(`[${img.alt || 'image'}]`);
    const url = URL.createObjectURL(new Blob([bytes], extOf(src) === 'svg' ? { type: 'image/svg+xml' } : {}));
    urls.push(url);
    img.src = url;
    img.removeAttribute('title');
  }));
}

async function diagrams(page) {
  const blocks = page.querySelectorAll('code.language-mermaid');
  if (!blocks.length) return;
  const mermaid = await loadMermaid();
  for (const [i, code] of [...blocks].entries()) {
    try {
      const { svg } = await mermaid.render(`mermaid-${Date.now()}-${i}`, code.textContent);
      const box = Object.assign(document.createElement('div'), { className: 'diagram' });
      box.innerHTML = svg;
      code.parentElement.replaceWith(box);
    } catch (e) {
      code.parentElement.after(Object.assign(document.createElement('p'), { className: 'diagram-error', textContent: 'This diagram has an error: ' + (e.message || e).toString().split('\n')[0] }));
    }
  }
}

// A link or picture path from a Markdown file, as a path on disk. Links are written with /
// and %20; the file's folder may be a Windows one.
function joinPath(dir, rel) {
  let p = decodeURIComponent(rel).replace(/[\\/]/g, '\\');
  if (/^[a-z]:|^\\\\/i.test(p)) return p;
  const parts = trimSep(dir).split('\\');
  for (const part of p.split('\\')) {
    if (part === '..') parts.length > 1 && parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('\\');
}

const RENDERERS = { docx: renderDocx, pdf: renderPdf, pptx: renderPptx, sheet: renderSheet, image: renderImage, text: renderText, html: renderText, media: renderMedia, other: renderText };
const OPEN_FAILED = {
  docx: 'This file could not be opened. Only .docx files are supported (not old .doc).',
  pdf: 'This PDF could not be opened. It may be damaged or need a password.',
  pptx: 'This presentation could not be opened. Only .pptx files are supported (not old .ppt).',
  sheet: 'This spreadsheet could not be opened.',
  image: 'This image could not be opened.',
  text: 'This file could not be opened.',
  html: 'This file could not be opened.',
  media: 'This file could not be opened.',
  other: 'This file could not be opened.',
};

// What each kind of file can do. Spreadsheets and text are for reading only.
const CAN = {
  docx: { sign: true, save: 'Save DOCX', print: true },
  pdf: { sign: true, save: 'Save PDF', print: true },
  pptx: { sign: true, save: null, print: true },
  image: { sign: true, save: 'Save image', print: true },
  sheet: { sign: false, save: null, print: false },
  text: { sign: false, save: null, print: false },
  html: { sign: false, save: null, print: true },
  media: { sign: false, save: null, print: false },
  other: { sign: false, save: null, print: false },
};
