// Drawing each kind of file into the page: Word, slides, pictures and text here, PDFs and
// spreadsheets in scripts of their own.

// ---------- opening documents ----------

let docxCount = 0;
async function renderDocx(bytes, host) {
  // docx-preview measures tab stops on screen; the patch in patches/ hands that step over,
  // to run once the fixes below have settled the text.
  let layTabs;
  const options = { inWrapper: true, ignoreLastRenderedPageBreak: false, experimental: true, renderAltChunks: false, whenLaidOut: (fn) => (layTabs = fn) };
  const zip = await prepareWordXml(bytes), kinds = {};
  for (const [, name, about] of (await zip.file('word/fontTable.xml')?.async('string') || '').matchAll(/<w:font w:name="([^"]+)"[^>]*>([^]*?)<\/w:font>/g)) kinds[name] = /<w:family w:val="(\w+)"/.exec(about)?.[1];
  const parsed = await docx.parseAsync(zip, options);
  DocxEdit.tagParagraphs(parsed);
  const drawn = await docx.renderDocument(parsed, options);
  keepStylesInside(drawn, host);
  host.append(...drawn);
  // It would come in with whatever its page has in it, which nobody cleaned.
  if (zip.leftOut) host.prepend(Object.assign(document.createElement('p'), { className: 'sheet-note', textContent: 'Part of this document is a web page inside it, which isn\'t shown.' }));
  host.querySelectorAll('.docx-wrapper > section.docx').forEach((p) => p.classList.add('pv-page'));
  // Links find bookmarks by name too, and as ids they could be ones the app itself uses.
  for (const el of host.querySelectorAll('span[id]')) {
    el.setAttribute('name', el.id);
    el.removeAttribute('id');
  }
  numberSplitParagraphsOnce(host);
  dropSplitOnlyPages(host);
  fillPageNumbers(host);
  keepBlankLines(host);
  sizeNumbersLikeText(host);
  const came = drawn.map((n) => (n.tagName === 'STYLE' && n.textContent.includes('@font-face') ? n.textContent : '')).join('');
  const missing = await useFonts([...fontsUnder(host)].filter((name) => !came.includes(name)), kinds);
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
  return { missing, cleanup: () => new Set(host.innerHTML.match(/blob:[^"')&\s]+/g)).forEach((url) => URL.revokeObjectURL(url)) };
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
    zip.leftOut ||= /<(?:\w+:)?altChunk\b/.test(xml);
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
    const keep = halves.find((p) => p.textContent.trim()) || halves[0];
    for (const p of halves) if (p !== keep) p.classList.add('pv-cont');
  }
}

let pptxModule;
const loadPptx = () =>
  (pptxModule ||= import('../../node_modules/@aiden0z/pptx-renderer/dist/aiden0z-pptx-renderer.browser.es.js'));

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
  const made = { missing: [] };
  const withFonts = async (p) => { for (const m of await useFonts(fontsUnder(p))) if (!made.missing.some(([name]) => name === m[0])) made.missing.push(m); };
  const left = new Set(slides.slice(2));
  const draw = (p) => {
    if (!left.delete(p)) return;
    seen.unobserve(p);
    const placed = [...p.querySelectorAll('.stamp, .marks')];  // drawing a slide empties its box
    mount(slides.indexOf(p));
    p.append(...placed);
    withFonts(p);
  };
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && draw(e.target)), { root: viewer, rootMargin: '600px 0px' });
  left.forEach((p) => seen.observe(p));

  await Promise.all(slides.filter((p) => !left.has(p)).map(withFonts));
  const rest = drawRest(left, draw, host);
  return Object.assign(made, {
    cleanup: () => { rest.stop(); seen.disconnect(); deck.destroy(); },
    ensureText: rest.now,
    beforePrint: rest.now,
    outline: () => rest.now().then(headingOutline),
  });
}

// Does work(item) for everything in the set, a little at a time while the user pauses.
// now() goes on without waiting for a pause; both end when the set is empty.
function drawRest(left, work, host) {
  let stopped = false, hurry = false;
  const done = (async () => {
    let since = 0;
    while (left.size && !stopped) {
      // A file loaded ahead waits too, until it's the open one.
      if (!hurry && (!resting() || !docEl.contains(host))) { await new Promise((r) => setTimeout(r, 60)); continue; }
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

// How wide the pixels of a JPEG are stored, which is its height if it's turned as it's shown.
function storedWidth(bytes) {
  for (let i = 2; i + 9 < bytes.length && bytes[i] === 0xff;) {
    const kind = bytes[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return bytes[i + 7] * 256 + bytes[i + 8];
    i += 2 + bytes[i + 2] * 256 + bytes[i + 3];
  }
  return 0;
}
// A JPEG can be read at an eighth of its size, or two eighths and so on, which takes about half as long as all of it.
// The picture at the least of those that's still as wide as asked, or null.
async function readSmall(bytes, w, h, across) {
  const eighths = Math.ceil((8 * across) / w);
  if (eighths > 7) return null;
  const size = [w, h].map((n) => Math.ceil((n * eighths) / 8));
  if (storedWidth(bytes) !== w) size.reverse();
  const decoder = new ImageDecoder({ data: bytes, type: 'image/jpeg', desiredWidth: size[0], desiredHeight: size[1] });
  try {
    const { image } = await decoder.decode();
    if (image.displayWidth >= across && (image.displayWidth > image.displayHeight) === (w > h)) return image;
    image.close();
    return null;
  } finally { decoder.close(); }
}

// Large photos are shown at most this wide; saving writes them back at full size.
const MAX_IMAGE_WIDTH = 1000;
// A picture with more pixels than this is shrunk to what the screen shows: a 24-megapixel photo
// takes 100 MB and more on the graphics card, which is slow to let go of it.
const LARGE_PICTURE = 4e6;
async function renderImage(bytes, host, path, rotation) {
  // SVG needs its type to load; the other formats are recognised from their bytes.
  const svg = extOf(path) === 'svg';
  let blob = isHeic(path) ? await jpegOf(bytes) : new Blob([bytes], svg ? { type: 'image/svg+xml' } : {});
  let url = URL.createObjectURL(blob);
  let img, w, h;
  try {
    img = await loadImage(url);
    w = img.naturalWidth || 800;
    h = img.naturalHeight || 600;
    // An SVG with only a viewBox reports a stand-in size; its viewBox is the real one.
    if (svg) {
      const root = new DOMParser().parseFromString(decodeText(bytes), 'image/svg+xml').documentElement;
      const box = root.viewBox?.baseVal;
      if (!root.hasAttribute('width') && box?.width) [w, h] = [box.width, box.height];
    }
    // Turned with Ctrl+R: the picture is redrawn turned, so saving keeps the turn.
    if (rotation) {
      const c = document.createElement('canvas');
      const side = rotation % 180 !== 0;
      c.width = side ? h : w;
      c.height = side ? w : h;
      const ctx = c.getContext('2d');
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      img = await loadImage(url);
      [w, h] = [c.width, c.height];
      c.width = c.height = 0;
    }
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  const k = Math.min(1, MAX_IMAGE_WIDTH / w);
  const page = document.createElement('div');
  page.className = 'pv-page pv-image';
  page.style.width = Math.round(w * k) + 'px';
  page.style.height = Math.round(h * k) + 'px';
  // Fitting never enlarges a picture past its own pixels. Drawings scale cleanly.
  page.dataset.maxZoom = svg ? 2 : 1 / k;

  let shown = null, wide = 0, turn = 0, closed = false, printing = false;  // what's on the page, how many pixels across, and the latest change of it
  const put = (el, across) => {
    if (shown) shown.replaceWith(el);
    else page.append(el);
    if (shown?.width && shown.tagName === 'CANVAS') shown.width = shown.height = 0;
    [shown, wide] = [el, across];
  };
  const whole = async () => {
    const mine = ++turn, el = await loadImage(url);
    el.draggable = false;
    await el.decode();
    if (mine === turn && !closed) put(el, w);
  };
  const shrunk = async (across) => {
    const mine = ++turn;
    const read = (/^jpe?g$/.test(extOf(path)) && !rotation && await readSmall(bytes, w, h, across).catch(() => null)) || blob;
    const small = await createImageBitmap(read, { resizeWidth: across, resizeHeight: Math.max(1, Math.round((across * h) / w)), resizeQuality: 'high' });
    if (read !== blob) read.close();
    if (mine !== turn || closed) return small.close();
    const canvas = Object.assign(document.createElement('canvas'), { width: small.width, height: small.height });
    canvas.getContext('bitmaprenderer').transferFromImageBitmap(small);
    put(canvas, across);
  };
  // Moving pictures stay as they are.
  const moves = /ANIM|acTL|avis/.test(String.fromCharCode(...bytes.subarray(0, 1000)));
  const large = !svg && !moves && extOf(path) !== 'gif' && w * h > LARGE_PICTURE;
  const across = (zoom) => Math.ceil(w * k * zoom * devicePixelRatio);
  const show = (pixels) => (!large || pixels > w * 0.7 ? whole() : shrunk(pixels));
  try {
    await show(across(fitOf(w * k, h * k, 1 / k)));
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  host.append(stack);
  return {
    pixels: [w, h],
    whole: () => loadImage(url),
    // Zoomed in, it needs more pixels, and gets some to spare. Zoomed well out, it gives them back.
    onZoom: large ? () => {
      if (printing) return;
      const need = across(state.zoom);
      if (need > wide * 1.02 && wide < w) return show(Math.ceil(need * 1.4)).catch(console.error);
      if (need < wide / 2.5) return show(need).catch(console.error);
    } : undefined,
    beforePrint: large ? () => {
      printing = true;
      return whole();
    } : undefined,
    afterPrint: large ? () => {
      printing = false;
      show(across(state.zoom)).catch(console.error);
    } : undefined,
    cleanup: () => {
      closed = true;
      if (shown.tagName === 'CANVAS') shown.width = shown.height = 0;
      URL.revokeObjectURL(url);
    },
  };
}

// ---------- text and Markdown ----------

let markdownIt;
async function renderText(bytes, host, path) {
  if (FileTypes.looksBinary(bytes)) return renderCannotShow(host, path);
  const max = FileTypes.showLimit(path);
  // The page's own parser makes one letter of \r\n, which would put places after it off by one each.
  let text = decodeText(bytes.subarray(0, max)).replace(/\r\n?/g, '\n');
  const laid = extOf(path) === 'json' && JsonLayout.layout(text);
  if (laid) text = laid;
  const page = document.createElement('div');
  page.className = 'pv-page pv-text';
  const stack = document.createElement('div');
  stack.className = 'pv-stack';
  stack.append(page);
  if (bytes.length > max) {
    page.append(Object.assign(document.createElement('p'), { className: 'text-cut', textContent: `Only the first ${max / 1024 / 1024} MB of this file is shown.` }));
  }
  // A web page's code: drawn here, its scripts would run in Paperview's own page. As a page it runs in src/web.
  if (!['md', 'markdown'].includes(extOf(path))) {
    const pre = document.createElement('pre');
    // A short text's colours are there from the start. null: they're worked out aside; '': there are none.
    const colours = text.length > BLOCK_CHARS * 3 ? null : (extOf(path) !== 'txt' && await colorCode(text, extOf(path)).catch(() => null)) || '';
    if (text && FileTypes.isCode(path)) {
      page.classList.add('pv-code');
      stack.classList.add('code-stack');
      page.append(pre);
      host.append(stack);
      return codeInBlocks(pre, text, extOf(path), colours, !laid);
    }
    page.append(pre);
    host.append(stack);
    if (text) return textInBlocks(pre, text, extOf(path), { ready: colours });
    pre.textContent = 'This file is empty.';
    return;
  }
  const urls = [];
  await renderMarkdown(text, page, dirName(path), urls);
  host.append(stack);
  // Bullets, numbers and columns go on the side their text starts from.
  for (const el of page.querySelectorAll('ul, ol, table')) el.dir = 'auto';
  const rest = page.childElementCount > LONG_MARKDOWN && layOutInView(page);
  return {
    cleanup: () => { rest?.stop?.(); urls.forEach((u) => URL.revokeObjectURL(u)); },
    settle: rest ? rest.settle : undefined,
  };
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

// Coloured code cut into pieces of these sizes, counting what shows: a tag is nothing, an entity one.
function cutHtml(html, sizes) {
  const out = [];
  let piece = '', room = sizes[0];
  for (const [part] of html.matchAll(/<[^>]+>|&[^;]+;|[^<&]+/g)) {
    if (part[0] === '<') { piece += part; continue; }
    for (let at = 0; at < part.length;) {
      if (!room) { out.push(piece); piece = ''; room = sizes[out.length]; }
      const take = part[0] === '&' ? part.length : Math.min(room, part.length - at);
      piece += part.slice(at, at + take);
      room -= part[0] === '&' ? 1 : take;
      at += take;
    }
  }
  return [...out, piece];
}
// The real heights of parts the browser lays out only in view, worked out while the user pauses.
function measureInTurn(parts, host) {
  const left = new Set(parts);
  const measure = (el) => {
    if (!left.delete(el)) return;
    el.style.contentVisibility = 'visible';
    const { height } = getComputedStyle(el);
    el.style.contentVisibility = '';
    el.style.containIntrinsicHeight = height;
  };
  let rest = drawRest(left, measure, host);
  const stop = () => rest.stop();
  // Laid out another way, all have other heights.
  const again = () => {
    stop();
    parts.forEach((el) => left.add(el));
    rest = drawRest(left, measure, host);
  };
  // Before going to a place: the real heights around it, not the ones worked out. Measuring
  // the rest in the background would move it again, so that ends.
  const settle = (node) => {
    stop();
    const i = parts.findIndex((el) => el.contains(node));
    if (i >= 0) parts.slice(Math.max(0, i - 1), i + 2).forEach(measure);
  };
  return { measure, again, stop, settle };
}
// ready: the text in colour if it's known already, '' if it has none, or null. made(block, n): called with each block once its
// text is in, and again once that's in colour.
function textInBlocks(pre, text, ext, { ready, made = () => {}, rowHeight = 19.5 } = {}) {
  const lines = text.split('\n');
  const font = document.createElement('canvas').getContext('2d');
  font.font = '13px Consolas, "Cascadia Mono", monospace';
  const perLine = Math.max(20, Math.floor(708 / font.measureText('0').width));  // the page's width inside its margins
  // A line can be the whole file, as in minified code. Those go in pieces, each a block of its
  // own, cut after a space if there's one in the last row.
  const longest = Math.ceil(BLOCK_CHARS / 2 / perLine) * perLine;
  const piecesOf = (line) => {
    const pieces = [];
    for (let at = 0; at < line.length;) {
      const whole = line.slice(at, at + longest);
      const space = at + longest < line.length ? whole.lastIndexOf(' ') + 1 : 0;
      pieces.push(space > longest - perLine ? whole.slice(0, space) : whole);
      at += pieces.at(-1).length;
    }
    return pieces;
  };
  const isLong = (line) => line.length > longest * 2;
  const end = (i) => (i < lines.length - 1 ? '\n' : '');
  const spans = [];  // for each block: the lines it holds, or the piece of one
  const blocks = [];
  const add = (content, rows, span) => {
    const el = document.createElement('div');
    el.className = 'text-block';
    el.textContent = content;
    el.style.containIntrinsicHeight = rows * rowHeight + 'px';
    blocks.push(el);
    spans.push(span);
  };
  for (let from = 0; from < lines.length;) {
    const line = lines[from];
    if (isLong(line)) {
      const pieces = piecesOf(line), sizes = pieces.map((p) => p.length);
      pieces.forEach((part, n) => {
        const last = n === pieces.length - 1;
        add(part + (last ? end(from) : ''), Math.ceil(part.length / perLine), { from, piece: n, last, sizes });
      });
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
  const colour = async (html, wait) => {
    if (!html || gone) return;
    const shown = html.split('\n');
    let open = [], cut = [];  // the colour tags the next block starts inside of; the line being cut
    for (let i = 0; i < blocks.length; i++) {
      const { from, to, piece, last, sizes } = spans[i];
      if (piece === 0) cut = cutHtml(shown[from], sizes);
      const part = piece === undefined ? shown.slice(from, to).join('\n') + end(to - 1) : cut[piece] + (last ? end(from) : '');
      const before = open.join('');
      open = [...open];
      for (const [tag] of part.matchAll(/<span[^>]*>|<\/span>/g)) tag === '</span>' ? open.pop() : open.push(tag);
      // New nodes would drop what's found or selected in the old ones, so that goes first.
      while (wait && !gone && pre.isConnected && (findOpen() || !getSelection().isCollapsed)) await new Promise((r) => setTimeout(r, 300));
      if (gone) return;
      blocks[i].innerHTML = before + part + '</span>'.repeat(open.length);
      made(blocks[i], i);
      if (wait && i % 2) await new Promise((r) => setTimeout(r));
    }
  };

  // As it shows: a copy across blocks would otherwise get a line break at each.
  pre.addEventListener('copy', (e) => {
    const picked = getSelection();
    if (!picked.rangeCount || !pre.contains(picked.getRangeAt(0).commonAncestorContainer)) return;
    e.clipboardData.setData('text/plain', picked.getRangeAt(0).cloneContents().textContent);
    e.preventDefault();
  });
  pre.replaceChildren(...blocks);
  blocks.forEach(made);
  // Known to have none, ready is ''.
  const coloured = ready === null ? colorAside(text, ext).then((html) => colour(html, true)) : colour(ready, false);

  const { measure, again, stop, settle } = measureInTurn(blocks, pre);
  // Where some lines are, counted from 1, as a band in each block they're in.
  const boxOf = (line, endLine) => {
    const out = [];
    spans.forEach(({ from, to }, i) => {
      const el = blocks[i];
      if (to === undefined ? from < line - 1 || from >= endLine : to < line || from >= endLine) return;
      if (to === undefined) return out.push({ page: el, rects: [{ x: 0, y: 0, w: el.offsetWidth, h: el.offsetHeight }] });
      const { text: held, range } = textUnder(el), top = el.getBoundingClientRect().top, scale = scaleOf(el);
      const first = Math.max(from, line - 1), end = Math.min(to, endLine);
      let at = lines.slice(from, first).reduce((n, l) => n + l.length + 1, 0), y = null, bottom = 0, blank = 0;
      for (let n = first; n < end; at += lines[n++].length + 1) {
        const r = lines[n].trim() && at < held.length ? range(at, Math.min(held.length, at + lines[n].length)).getBoundingClientRect() : null;
        // An empty line has no letter to ask about: it's a row.
        if (!r) { y === null ? blank++ : (bottom += rowHeight); continue; }
        const middle = (r.top + r.height / 2 - top) / scale, high = Math.max(1, Math.round(r.height / scale / rowHeight)) * rowHeight;
        y ??= middle - high / 2 - blank * rowHeight;
        bottom = middle + high / 2;
      }
      if (y === null) [y, bottom] = [(first - from) * rowHeight, (end - from) * rowHeight];
      out.push({ page: el, rects: [{ x: 0, y, w: el.offsetWidth, h: bottom - y }] });
    });
    return out;
  };
  const notes = {
    ready: coloured,
    lines: () => lines,
    boxOf,
    // The lines a selection is in.
    linesOf(range) {
      const lineOf = (node, offset) => {
        const el = (node.nodeType === 1 ? node : node.parentElement).closest('.text-block'), i = blocks.indexOf(el);
        if (i < 0) return null;
        const to = new Range();
        to.setStart(el, 0);
        to.setEnd(node, offset);
        return spans[i].from + (spans[i].to === undefined ? 0 : to.toString().split('\n').length - 1) + 1;
      };
      const a = lineOf(range.startContainer, range.startOffset), b = lineOf(range.endContainer, range.endOffset);
      return a && b && { line: a, endLine: Math.max(a, b) };
    },
    go(line) {
      const el = boxOf(line, line)[0]?.page;
      if (!el) return;
      [el.previousElementSibling, el, el.nextElementSibling].forEach((x) => x && measure(x));
      viewer.scrollTop += el.getBoundingClientRect().top + boxOf(line, line)[0].rects[0].y * scaleOf(el) - viewer.getBoundingClientRect().top - viewer.clientHeight / 3;
    },
  };
  return {
    blocks, spans, notes, again,
    cleanup: () => { gone = true; stop(); },
    settle,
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

// ---------- code ----------

const CODE_ROW = 20;  // px, as in style.css and the editor
// The columns a line takes: a tab goes on to the next fourth, and Chinese and the like take two.
function columnsOf(line) {
  let n = 0;
  for (const c of line) n += c === '\t' ? 4 - (n % 4) : /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(c) ? 2 : 1;
  return n;
}

// How wide each step of indentation is, going by the steps most lines take.
function indentStep(lines) {
  const steps = new Map();
  let last = 0;
  for (const line of lines.slice(0, 3000)) {
    if (!line.trim()) continue;
    const n = columnsOf(/^\s*/.exec(line)[0]);
    if (n > last && n - last <= 8) steps.set(n - last, (steps.get(n - last) || 0) + 1);
    last = n;
  }
  return [...steps].sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
}

const wrapsCode = () => localStorage.getItem('wrapCode') === 'yes';
function toggleCodeWrap() {
  localStorage.setItem('wrapCode', wrapsCode() ? 'no' : 'yes');
  for (const { view } of [state, ...ahead.files.values()]) view?.code?.wrap();
}

// Code as an editor shows it. The line numbers are drawn from an attribute of each block, so
// they're never copied, found or read as text, and cost one string for a hundred lines.
// asFile: whether its lines are the file's own, which laid out JSON's aren't.
function codeInBlocks(pre, text, ext, ready, asFile) {
  const page = pre.parentElement;
  const lines = text.split('\n');
  if (lines.length > 1 && !lines.at(-1)) lines.pop();  // the end of the last line isn't a line
  let cols = 0;
  for (const line of lines) if (line.length * 4 > cols) cols = Math.max(cols, columnsOf(line));
  // A line this long is cut into pieces that wrap, and a piece has no number.
  const whole = lines.every((line) => line.length <= BLOCK_CHARS);
  page.style.setProperty('--digits', String(lines.length).length);
  page.style.setProperty('--cols', Math.min(cols, 20000));

  // Faint lines down the levels of indentation, as [level, first line, line after the last] for
  // each block. An empty line goes on with those both around it have.
  const step = text.length <= MAX_COLORED ? indentStep(lines) : 0;
  const levels = !step ? [] : lines.map((line) => (line.trim() ? Math.ceil(columnsOf(/^\s*/.exec(line)[0]) / step) : -1));
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] >= 0) continue;
    let end = i;
    while (levels[end] === -1) end++;
    levels.fill(Math.min(levels[i - 1] ?? 0, levels[end] ?? 0), i, end);
    i = end;
  }
  const guides = (from, to) => {
    const out = [], open = [];
    for (let i = from; i <= to; i++) {
      const level = i < to ? levels[i] : 0;
      while (open.length > level) out.push([open.length - 1, open.pop(), i]);
      while (open.length < level) open.push(i);
    }
    return out;
  };

  let marked = null, spans = [];
  const topOf = (el, n) => el.rowTops?.[n] ?? n * CODE_ROW;
  // Wrapped, a line can take several rows, which only the browser knows.
  const number = (el, { from, to }) => {
    const last = Math.min(to, lines.length);
    let says = '';
    el.rowTops = null;
    if (page.classList.contains('wrapped')) {
      const { range } = textUnder(el);
      const top = el.getBoundingClientRect().top, scale = scaleOf(el);
      let at = 0;
      el.rowTops = [];
      for (let i = from; i < last; i++) {
        const r = lines[i] ? range(at, at + 1).getClientRects()[0] : null;
        // An empty line has no letter to ask about: it comes a row after the one before it ended.
        el.rowTops.push(r ? Math.round((r.top - top) / scale / CODE_ROW) * CODE_ROW : null);
        at += lines[i].length + 1;
      }
      const all = Math.round(el.getBoundingClientRect().height / scale / CODE_ROW) * CODE_ROW;
      for (let n = el.rowTops.length - 1; n >= 0; n--) el.rowTops[n] ??= (el.rowTops[n + 1] ?? all) - CODE_ROW;
      el.rowTops.forEach((t, n) => (says += from + n + 1 + '\n'.repeat(Math.max(1, ((el.rowTops[n + 1] ?? all) - t) / CODE_ROW))));
    } else for (let i = from; i < last; i++) says += i + 1 + '\n';
    el.dataset.n = says;
  };
  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.rowTops || !page.classList.contains('wrapped')) continue;
      const span = spans[made.blocks.indexOf(target)];
      number(target, span);
      finish(target, span);
    }
  }, { root: viewer, rootMargin: '800px 0px' });

  const showMark = (el, { from, to }) => {
    if (marked === null || marked < from || marked >= to) return;
    const top = topOf(el, marked - from), next = marked + 1 < to ? topOf(el, marked + 1 - from) : null;
    const height = next === null && el.rowTops ? `calc(100% - ${top}px)` : (next ?? top + CODE_ROW) - top + 'px';
    el.append(Object.assign(document.createElement('i'), { className: 'line-mark', style: `top: ${top}px; height: ${height}` }));
  };
  const finish = (el, span) => {
    el.querySelectorAll(':scope > i').forEach((i) => i.remove());
    if (whole && !page.classList.contains('wrapped')) {
      el.append(...guides(span.from, Math.min(span.to, lines.length)).map(([level, from, to]) => Object.assign(document.createElement('i'), {
        className: 'guide', style: `left: calc(var(--gutter) + ${level * step}ch); top: ${(from - span.from) * CODE_ROW}px; height: ${(to - from) * CODE_ROW}px`,
      })));
    }
    showMark(el, span);
  };
  const made = textInBlocks(pre, text, ext, { ready, rowHeight: CODE_ROW, made: (el, n) => { if (spans[n]) finish(el, spans[n]); } });
  ({ spans } = made);

  const wrap = () => {
    page.classList.toggle('wrapped', !whole || wrapsCode());
    page.classList.toggle('no-numbers', !whole);
    near.disconnect();
    if (whole) made.blocks.forEach((el, n) => {
      if (page.classList.contains('wrapped')) { el.rowTops = null; near.observe(el); }
      else number(el, spans[n]);
      finish(el, spans[n]);
    });
    made.again();
  };
  wrap();
  // At another width the lines wrap elsewhere.
  let width = 0;
  const resized = new ResizeObserver(() => {
    if (page.offsetWidth === width || !page.classList.contains('wrapped') || !whole) return void (width = page.offsetWidth);
    width = page.offsetWidth;
    requestAnimationFrame(wrap);
  });
  resized.observe(page);

  const mark = (line) => {
    marked = line;
    pre.querySelector('.line-mark')?.remove();
    made.blocks.forEach((el, n) => showMark(el, spans[n]));
  };
  // A click on a number marks its line, and another takes the mark away.
  pre.addEventListener('click', (e) => {
    const el = e.target.closest('.text-block');
    if (!el || !whole || !getSelection().isCollapsed) return;
    const box = el.getBoundingClientRect(), scale = scaleOf(el);
    if (e.clientX > viewer.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) * scale - 8) return;
    const y = (e.clientY - box.top) / scale, span = spans[made.blocks.indexOf(el)];
    let n = 0;
    while (span.from + n + 1 < Math.min(span.to, lines.length) && topOf(el, n + 1) <= y) n++;
    mark(marked === span.from + n ? null : span.from + n);
  });
  // The first line in view, counted from 1, for the editor to start at.
  const line = () => {
    const top = viewer.getBoundingClientRect().top;
    const i = made.blocks.findIndex((el) => el.getBoundingClientRect().bottom > top);
    if (i < 0 || !asFile || !whole) return 1;
    const el = made.blocks[i], y = (top - el.getBoundingClientRect().top) / scaleOf(el);
    let n = 0;
    while (spans[i].from + n + 1 < Math.min(spans[i].to, lines.length) && topOf(el, n) < y - 2) n++;
    return spans[i].from + n + 1;
  };
  const go = (n) => { made.notes.go(n); mark(Math.min(n, lines.length) - 1); };
  return { ...made, code: { wrap, line, go }, cleanup: () => { near.disconnect(); resized.disconnect(); made.cleanup(); } };
}

// In place of a file that isn't text or anything Paperview draws or plays, or that's damaged. It still counts as
// open, so stepping through a folder goes on past it.
const OLD_OFFICE = { doc: 'Word can save it as .docx, which Paperview shows.', ppt: 'PowerPoint can save it as .pptx, which Paperview shows.' };
// Asks for the password of a PDF where its pages would be. e: what PDF.js said, which tells a wrong one from none.
function renderPassword(host, path, e) {
  const page = Object.assign(document.createElement('div'), { className: 'pv-page pv-cannot' }), wrong = pdfPasswords.delete(path) && e.code === 2;
  host.append(quiet(page, 'pdf', wrong ? 'That isn\'t the password' : 'This PDF needs a password', window.api.looking ? 'Open it in Paperview to type it.' : ''));
  if (window.api.looking) return;
  const form = Object.assign(document.createElement('form'), { className: 'quiet-row password' });
  form.innerHTML = '<input type="password" aria-label="Password" autocomplete="off" required><button class="primary">Open</button>';
  form.onsubmit = (ev) => {
    ev.preventDefault();
    pdfPasswords.set(path, form.firstElementChild.value);
    openPath(path);
  };
  page.append(form);
}
async function renderCannotShow(host, path, title = 'This file can\'t be shown', why = '') {
  const size = await window.api.fileInfo(path).then((i) => fmtSize(i.size)).catch(() => '');
  const about = [extOf(path).toUpperCase(), size].filter(Boolean).join(', ');
  const page = document.createElement('div');
  page.className = 'pv-page pv-cannot';
  const acts = window.api.looking ? [] : [...(FileTypes.hasApp(path) ? [['Open in its usual app', () => fileAction('open', path)]] : []), [onLinux ? 'Show in folder' : 'Show in Explorer', () => fileAction('show', path)]];
  host.append(quiet(page, iconOf(path), title, why || OLD_OFFICE[extOf(path)] || about, acts));
}

// ---------- Markdown ----------

// In a long file the browser lays out only the parts in view. The heights of the others are
// guesses, and the real ones follow while the user pauses. A part ends before a heading, whose
// space above it is larger than that of what comes before it.
const LONG_MARKDOWN = 400;
function layOutInView(page) {
  const parts = [];
  let part = null;
  for (const el of [...page.children]) {
    if (!part || (part.childElementCount >= 30 && /^H[1-6]$/.test(el.tagName))) {
      part = document.createElement('div');
      part.className = 'markdown-part';
      parts.push(part);
    }
    part.append(el);
  }
  for (const el of parts) el.style.containIntrinsicHeight = el.childElementCount * 16 + Math.ceil(el.textContent.length / 95) * 24 + 'px';
  page.append(...parts);
  return measureInTurn(parts, page);
}

const loadMarkdown = () => (markdownIt ||= Promise.all([
  import(NODE_MODULES + 'markdown-it/dist/browser/markdown-it.esm.min.mjs'),
  loadHljs(),
]).then(([{ default: MarkdownIt }, hljs]) => new MarkdownIt({
  // html: false shows any HTML in the file as text, so a file can't add its own markup.
  html: false,
  linkify: true,
  highlight: (code, lang) => (lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value : ''),
})));

let mermaidModule;
const loadMermaid = () => (mermaidModule ||= import(NODE_MODULES + 'mermaid/dist/mermaid.esm.min.mjs').then((m) => m.default));

// dir: the file's folder, for its links and pictures. urls collects the pictures' blob URLs.
async function renderMarkdown(text, page, dir, urls) {
  page.classList.add('markdown');
  // Front matter: the block of settings some tools put at the top, between --- lines.
  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (front) text = text.slice(front[0].length);
  page.innerHTML = (await loadMarkdown()).render(text);
  if (front) page.prepend(frontMatter(front[1]));
  nameHeadings(page);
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

// Names as GitHub makes them, so links like [see](#the-plan) go to their heading. Not ids, which
// could be ones the app itself uses, such as "toast".
function nameHeadings(page) {
  const used = new Map();
  for (const h of page.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const base = h.textContent.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = used.get(base) || 0;
    used.set(base, n + 1);
    h.setAttribute('name', n ? `${base}-${n}` : base);
  }
}

function taskLists(page) {
  for (const li of page.querySelectorAll('li')) {
    // With empty lines between the items, each is a paragraph, after a line break.
    const first = (li.firstElementChild?.tagName === 'P' && !li.firstChild.data?.trim() ? li.firstElementChild : li).firstChild;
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
    const bytes = /^[a-z]+:/i.test(src) ? null : await readPreview(joinPath(dir, src)).catch(() => null);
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
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark() ? 'dark' : 'default' });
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
  const p = plainAddress(rel).replaceAll('/', SEP);
  if (onLinux ? p.startsWith('/') : /^[a-z]:|^\\\\/i.test(p)) return p;
  const parts = trimSep(dir).split(SEP);
  for (const part of p.split(SEP)) {
    if (part === '..') parts.length > 1 && parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join(SEP);
}

const RENDERERS = { docx: renderDocx, pdf: renderPdf, pptx: renderPptx, sheet: renderSheet, image: renderImage, text: renderText, html: renderText, mail: renderMail, archive: renderZip, media: renderMedia, other: renderText };
const OPEN_FAILED = {
  docx: ['This document can\'t be opened', 'It may be damaged, or saved by an old version of Word.'],
  pdf: ['This PDF can\'t be opened', 'It may be damaged.'],
  pptx: ['This presentation can\'t be opened', 'It may be damaged, or saved by an old version of PowerPoint.'],
  sheet: ['This spreadsheet can\'t be opened', 'It may be damaged or need a password.'],
  image: ['This picture can\'t be opened', 'It may be damaged.'],
  mail: ['This email can\'t be opened', 'It may be damaged.'],
  archive: ['This zip file can\'t be opened', 'It may be damaged.'],
};
const openFailed = (kind) => OPEN_FAILED[kind] || ['This file can\'t be opened', 'It may be damaged.'];

// Which kinds can be signed, saved with what was put on them, and printed. canEdit in edit.js says which can be edited.
const CAN = {
  docx: { sign: true, save: 'Save DOCX', print: true },
  pdf: { sign: true, save: 'Save PDF', print: true },
  pptx: { sign: true, save: null, print: true },
  image: { sign: true, save: 'Save image', print: true },
  sheet: { sign: false, save: null, print: false },
  text: { sign: false, save: null, print: false },
  html: { sign: false, save: null, print: true },
  mail: { sign: false, save: null, print: true },
  archive: { sign: false, save: null, print: false },
  media: { sign: false, save: null, print: false },
  other: { sign: false, save: null, print: false },
};
