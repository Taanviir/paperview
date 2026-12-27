// The marks on the file that show what each comment is about. They aren't part of the file and
// move nothing in it. The comments themselves are in the panel, panel.js.

// items: { id, by, text, boxes: () => [{ page, rects }], area, sheet, lost }, in the order of the
// file. page: the element the boxes are on. area: a box around the place, not a tint on it. pending: a
// file is being opened.
const remarks = { items: [], active: null, pending: false, path: null, count: 0 };

const takesMarks = () => showing() === 'file' && !state.view?.notes && !docEl.querySelector('.pv-cannot')
  && (['docx', 'pdf', 'pptx', 'image', 'sheet'].includes(state.kind) || Boolean(docEl.querySelector('.markdown')));

// ---------- finding the place ----------

// The boxes of a range on a page, one for each line, in the page's own pixels. Taken from the
// text alone: a paragraph that's in it whole would give its own box, as wide as the page.
function linesIn(range, page) {
  const scale = scaleOf(page), p = page.getBoundingClientRect(), lines = [];
  const root = range.commonAncestorContainer;
  const walker = document.createTreeWalker(root.nodeType === 3 ? root.parentNode : root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!range.intersectsNode(n) || !page.contains(n) || !n.data.trim() || n.parentElement.closest('style, .stamp')) continue;
    const part = new Range();
    part.setStart(n, n === range.startContainer ? range.startOffset : 0);
    part.setEnd(n, n === range.endContainer ? range.endOffset : n.length);
    for (const r of part.getClientRects()) {
      if (r.width <= 1 || r.height <= 1) continue;
      const box = { x: (r.left - p.left) / scale, y: (r.top - p.top) / scale, w: r.width / scale, h: r.height / scale };
      const same = lines.find((l) => Math.abs(l.y + l.h / 2 - (box.y + box.h / 2)) < Math.min(l.h, box.h) / 2 && box.x - (l.x + l.w) < 60 && l.x - (box.x + box.w) < 60);
      if (!same) { lines.push(box); continue; }
      const right = Math.max(same.x + same.w, box.x + box.w), bottom = Math.max(same.y + same.h, box.y + box.h);
      same.x = Math.min(same.x, box.x);
      same.y = Math.min(same.y, box.y);
      same.w = right - same.x;
      same.h = bottom - same.y;
    }
  }
  return lines;
}
const boxesOf = (range) => pages().filter((p) => range.intersectsNode(p)).map((page) => ({ page, rects: linesIn(range, page) })).filter((b) => b.rects.length);

// The document's text, with what it takes to get a Range of it. A PDF's is read without putting
// every page's in place.
async function docText(view) {
  if (!view?.texts) {
    await view?.ensureText?.();
    const { text, range } = textUnder(docEl);
    const all = pages();
    // Where a page's text is, for places given with a page.
    const near = (n) => {
      const page = all[n - 1];
      if (!page || all.length < 2) return null;
      const before = textUnder(...all.slice(0, n - 1)).text.length;
      return [before, before + textUnder(page).text.length];
    };
    return { text, range, near, hays: {} };
  }
  if (view.docText) return view.docText;
  const texts = await view.texts();
  let at = 0;
  const starts = texts.map((t) => (at += t.length) - t.length);
  const range = async (from, to) => {
    const first = lastUpTo(starts, from), last = lastUpTo(starts, to - 1), layers = [];
    for (let i = first; i <= last; i++) {
      await view.layOut(i);
      layers.push(view.layerOf(i));
    }
    if (!layers.every(Boolean)) return null;
    const under = textUnder(...layers);
    return to - starts[first] <= under.text.length ? under.range(from - starts[first], to - starts[first]) : null;
  };
  const found = { text: texts.join(''), range, near: (n) => (n <= starts.length ? [starts[n - 1], starts[n] ?? Infinity] : null), hays: {} };
  if (state.kind === 'pdf') view.docText = found;  // a workbook's text is that of the sheet in view
  return found;
}

// A line of Markdown as it reads once it's drawn.
const plainMarkdown = (line) => line.replace(/^\s*(#+|>|[-*+]|\d+\.)\s+(\[[ x]\]\s+)?/i, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').split('|').sort((a, b) => b.length - a.length)[0].trim();

// The same for a file that shows by lines. An agent gives a line or words; what stands there is
// kept from the first time it's shown, so that the comment can follow it.
function findLines({ id, box, ...anchor }, notes) {
  const lines = notes.lines(), { words, until } = anchor;
  if (!anchor.line) {
    const text = lines.join('\n'), found = anchor.words && CommentPlace.findWords(text, anchor);
    if (!found) return anchor.words ? null : { boxes: () => [] };
    const lineAt = (n) => text.slice(0, n).split('\n').length;
    anchor = { line: lineAt(found[0]), endLine: lineAt(found[1]) };
  }
  if (!anchor.quote) {
    anchor = CommentPlace.anchorOf(lines, anchor.line, anchor.endLine);
    if (id) window.api.commentAnchor(id, { ...anchor, ...(words && { words, until }), ...(box && { box }) });
  }
  const at = CommentPlace.placeOf(lines, anchor);
  return at && { line: at.line, boxes: () => notes.boxOf(at.line, at.endLine) };
}

// { boxes } for the place an anchor gives, { sheet } for one on a sheet that doesn't show, or
// null if there's no such place. text: gives the document's text.
async function findPlace(anchor, text) {
  const place = await findSpot(anchor, text);
  if (!anchor.box || !place?.boxes) return place;
  return { ...place, area: true, boxes: () => place.boxes().map(({ page, rects }) => ({ page, rects: rects.length ? [aroundAll(rects, page)] : [] })) };
}
// One box around all of these, with some air, inside the page.
function aroundAll(rects, page) {
  const AIR = state.kind === 'sheet' ? 0 : 6, { offsetWidth: wide } = page;
  const x = Math.max(2, Math.min(...rects.map((r) => r.x)) - AIR), right = Math.min(wide - 2, Math.max(...rects.map((r) => r.x + r.w)) + AIR);
  const air = right - x >= wide - 4 ? 0 : AIR, y = Math.min(...rects.map((r) => r.y)) - air;  // lines of code are as wide as the page, and close
  return { x, y, w: right - x, h: Math.max(...rects.map((r) => r.y + r.h)) + air - y };
}
async function findSpot(anchor, text) {
  const notes = notesView();
  if (notes) return findLines(anchor, notes);
  const all = pages(), sheets = state.view?.sheets;
  let words = anchor.words && anchor;
  if (sheets && (anchor.cell || anchor.sheet || anchor.line)) {
    const on = anchor.sheet ? sheets.names.findIndex((n) => n.toLowerCase() === anchor.sheet.toLowerCase()) : 0;
    if (on < 0) return null;
    if (on !== sheets.shown()) return { sheet: on };
    const ref = anchor.cell || (anchor.line ? `A${anchor.line}` : !words && 'A1');
    if (ref) return sheets.boxOf(ref) && { boxes: () => [sheets.boxOf(ref)].filter(Boolean) };
  }
  if (!words && anchor.line && state.kind === 'text') {
    const lines = decodeText(state.data).split('\n'), at = findLines(anchor, { lines: () => lines });
    if (!at) return null;
    const line = plainMarkdown(lines[at.line - 1]);
    if (line) words = { words: line };
  }
  const page = all[Math.min(anchor.page || 1, all.length) - 1];
  if (anchor.area && page) {
    const { x, y, w, h } = CommentPlace.turned(anchor.area, state.rotation);
    return { area: true, boxes: () => [{ page, rects: [{ x: (x / 100) * page.offsetWidth, y: (y / 100) * page.offsetHeight, w: (w / 100) * page.offsetWidth, h: (h / 100) * page.offsetHeight }] }] };
  }
  if (words) {
    const { text: whole, range, near, hays } = await text();
    const at = CommentPlace.findWords(whole, words, words.page ? near(words.page) : null, hays);
    const r = at && await range(...at);
    if (r && sheets) {
      const ref = sheets.refOf(r.startContainer);
      return ref && { boxes: () => [sheets.boxOf(ref)].filter(Boolean) };
    }
    if (r && boxesOf(r).length) return { boxes: () => boxesOf(r) };
    if (anchor.words) return null;
  }
  return anchor.page > all.length ? null : { boxes: () => [{ page, rects: [] }] };
}

// ---------- drawing ----------

function clearRemarks() {
  Object.assign(remarks, { items: [], active: null, pending: true });
  docEl.querySelectorAll('.marks.passing').forEach((m) => m.remove());
  drawMarks();
}

// Marks the places of these comments. stale(): whether a newer drawing took over.
async function drawRemarks(list, stale) {
  // While something else covers the file, its marks wait for it to show again.
  if (state.presenting) return [];
  if (!takesMarks() && !notesView()) {
    if (!remarks.pending && remarks.path === state.path) { drawPanel(); return []; }
    list = [];
  }
  if (!list.length && !remarks.items.length) {
    Object.assign(remarks, { pending: false, path: state.path, known: new Set() });
    drawPanel();
    return [];
  }
  await notesView()?.ready;  // the colours, which are put in block by block
  if (stale()) return null;
  const { view } = state, lost = [], sheets = view?.sheets;
  let reading = null;
  const text = () => (reading ||= docText(view));
  const items = [];
  for (const c of list) {
    const place = await findPlace({ ...c.anchor, id: c.id }, text).catch((e) => { if (!stale()) console.error(e); });
    if (stale()) return null;
    if (!place) lost.push(c.id);
    items.push({ ...c, area: place?.area, sheet: place?.sheet, line: place?.line, lost: !place, boxes: place?.boxes || (() => []) });
  }
  // In the order of the file: by sheet, then down the page.
  for (const item of items) {
    const { page, rects: [r] } = item.boxes()[0] || { rects: [] };
    item.order = [item.lost ? Infinity : item.sheet ?? sheets?.shown() ?? 0, r ? page.getBoundingClientRect().top + r.y * scaleOf(page) : -Infinity, r ? r.x : 0];
  }
  items.sort((a, b) => a.order.map((n, i) => (n === b.order[i] ? 0 : n - b.order[i])).find((d) => d) || 0);
  // An agent that says something about the open file brings the panel up.
  const { known } = remarks, seen = remarks.path === state.path;
  for (const item of items) {
    item.fresh = seen && !known.has(item.id);
    if (seen && !item.lost && !known.has(item.id)) panel.open = true;
  }
  Object.assign(remarks, { pending: false, path: state.path, known: new Set(items.map((i) => i.id)) });
  remarks.items = items;
  if (!items.some((i) => i.id === remarks.active)) remarks.active = null;
  drawMarks();
  for (const item of items) item.fresh = false;
  updateTools();
  return lost;
}

const light = (item, on) => item.marks.forEach((m) => m.classList.toggle('lit', on));

function drawMarks() {
  docEl.querySelectorAll('.marks:not(.passing)').forEach((m) => m.remove());
  const layers = new Map(), kind = notesView() ? ' band' : state.kind === 'sheet' ? ' cell' : '';
  for (const item of remarks.items) {
    item.marks = [];
    for (const { page, rects } of item.boxes()) {
      if (!layers.has(page)) layers.set(page, Object.assign(document.createElement('div'), { className: 'marks' }));
      for (const r of rects) {
        const mark = Object.assign(document.createElement('div'), { className: 'mark' + (item.area ? ' area' : kind) + (item.id === remarks.active ? ' open' : '') + (item.fresh ? ' new' : '') });
        Object.assign(mark.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        layers.get(page).append(mark);
        item.marks.push(mark);
      }
    }
  }
  for (const [page, layer] of layers) page.append(layer);
}

// Opens the panel at a comment, whose place stands out. go: the file goes there.
async function openRemark(id, go = false) {
  const item = remarks.items.find((i) => i.id === id);
  if (!item) return;
  panel.open = true;
  remarks.active = id;
  if (item.sheet !== undefined) {
    await pickSheet(state.view.sheets.names[item.sheet]);
    await drawComments();
    return remarks.active === id && openRemark(id, go);
  }
  drawMarks();
  drawPanel();
  if (!go) return void document.querySelector('.comment [aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  if (item.line) state.view.notes.go(item.line);
  bringIntoView(item.marks[0] || item.boxes()[0]?.page);
}

// Scrolls a mark into view, and out from under the panel where that lies over the file.
function bringIntoView(mark) {
  if (!mark) return;
  const port = viewer.getBoundingClientRect(), r = mark.getBoundingClientRect();
  const right = panel.shown && $('below').matches('.side-over') ? port.right - PANEL : port.right;
  if (r.top < port.top + (findOpen() ? 58 : 40) || Math.min(r.bottom, r.top + 80) > port.bottom - 40) viewer.scrollTop += r.top - port.top - port.height / 3;
  if (r.left > right - 40 || r.right < port.left + 40) viewer.scrollLeft += r.left - port.left - 40;
}

// Shows a place without a comment: it's marked until the next click.
async function showPlace(anchor) {
  const place = await findPlace(anchor, () => docText(state.view)).catch(() => null);
  if (place?.sheet !== undefined) {
    await pickSheet(state.view.sheets.names[place.sheet]);
    return showPlace(anchor);
  }
  const on = place?.boxes() || [];
  if (!on.length) return;
  docEl.querySelectorAll('.marks.passing').forEach((m) => m.remove());
  for (const { page, rects } of on) {
    const layer = Object.assign(document.createElement('div'), { className: 'marks passing' });
    for (const r of rects) {
      const mark = Object.assign(document.createElement('div'), { className: `mark open new${place.area ? ' area' : ''}` });
      Object.assign(mark.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      layer.append(mark);
    }
    page.append(layer);
  }
  bringIntoView(docEl.querySelector('.marks.passing .mark') || on[0].page);
}
docEl.addEventListener('pointerdown', () => docEl.querySelectorAll('.marks.passing').forEach((m) => m.remove()));

// ---------- pointing at marks ----------

const markAt = (e) => remarks.items.find((item) => item.marks.some((m) => {
  const r = m.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}));
let pointed = null;
docEl.addEventListener('pointermove', (e) => {
  if (!remarks.items.length || e.buttons) return;
  const item = markAt(e) || null;
  if (item === pointed) return;
  if (pointed) light(pointed, false);
  if ((pointed = item)) light(item, true);
  docEl.classList.toggle('on-mark', Boolean(item));
});
docEl.addEventListener('pointerleave', () => { if (pointed) light(pointed, false); pointed = null; docEl.classList.remove('on-mark'); });
docEl.addEventListener('click', (e) => {
  const item = markAt(e);
  if (!item || e.defaultPrevented || !getSelection().isCollapsed || e.target.closest('a, button, .stamp')) return;
  openRemark(item.id);
});
// The text may move, as when a picture in it arrives or a column is made wider.
let movedTimer;
new ResizeObserver(() => {
  clearTimeout(movedTimer);
  movedTimer = setTimeout(() => remarks.items.length && drawMarks(), 120);
}).observe(docEl);

// Where in the document the selection is, for an agent.
function pickedPlace() {
  const picked = getSelection();
  if (!docEl.contains(picked.focusNode)) return {};
  const range = picked.getRangeAt(0), { sheets } = state.view || {};
  if (sheets) {
    const [a, b] = [sheets.refOf(range.startContainer), sheets.refOf(range.endContainer)];
    return a ? { cell: !b || a === b ? a : `${a}:${b}`, sheet: sheets.names[sheets.shown()] } : {};
  }
  const all = pages(), n = all.findIndex((p) => range.intersectsNode(p));
  return all.length > 1 && n >= 0 ? { page: n + 1 } : {};
}

// The comments as items for savePdf, which puts them into a PDF as its own kind of notes.
function remarksForPdf() {
  const down = new Map();  // under each other, those on a page as a whole
  const nextOn = (page) => { const y = down.get(page) ?? 16; down.set(page, Math.min(y + 28, page.offsetHeight - 40)); return y; };
  return remarks.items.filter((i) => !i.lost).flatMap((item) => item.boxes().map(({ page, rects }, n) => ({
    kind: !rects.length ? 'note' : item.area ? 'area' : 'highlight', page, rects, x: page.offsetWidth - 40, y: rects.length ? 0 : nextOn(page),
    note: n ? '' : item.text, by: item.by.name, color: agentColor(item.by),
  })));
}
