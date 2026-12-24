// Comments on documents: what they're about is marked on the page, and each stands beside it as a
// card in the margin. Without room for a margin, a card folds into its agent's mark, and opens
// over the page. Code and text have theirs between the lines instead (comments.js).

const CARD = 280, CARD_GAP = 16, CARD_EDGE = 12;
const MARGIN = CARD + CARD_GAP + CARD_EDGE;
const LEAST_PAGE = 520;  // a page is never fitted smaller than this for the sake of the margin

// items: { id, by, el, boxes: () => [{ page, rects }], anchor }, in the order they stand.
// count: how many the open file has, known before they're drawn.
const margin = { el: $('margin'), items: [], count: 0, active: null, writing: null, folded: false, laidFor: null };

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

// { boxes } for the place an anchor gives, { sheet } for one on a sheet that doesn't show, or
// null if there's no such place. text: gives the document's text.
async function findPlace(anchor, text) {
  const all = pages(), sheets = state.view?.sheets;
  if (sheets && (anchor.cell || anchor.sheet || anchor.line)) {
    const on = anchor.sheet ? sheets.names.findIndex((n) => n.toLowerCase() === anchor.sheet.toLowerCase()) : 0;
    if (on < 0) return null;
    if (on !== sheets.shown()) return { sheet: on };
    const ref = anchor.cell || (anchor.line ? `A${anchor.line}` : 'A1');
    return sheets.boxOf(ref) && { boxes: () => [sheets.boxOf(ref)].filter(Boolean) };
  }
  let words = anchor.words && anchor;
  if (!words && anchor.line && state.kind === 'text') {
    const line = plainMarkdown(decodeText(state.data).split('\n')[anchor.line - 1] || '');
    if (line) words = { words: line };
  }
  const page = all[Math.min(anchor.page || 1, all.length) - 1];
  if (anchor.area && page) {
    const { x, y, w, h } = anchor.area;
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

function clearCards() {
  Object.assign(margin, { items: [], count: 0, active: null, writing: null });
  margin.el.replaceChildren();
  docEl.querySelectorAll('.marks').forEach((m) => m.remove());
}

// Draws the cards for these comments, with the one being written. stale(): whether a newer
// drawing took over. Returns the ids of the ones whose place isn't in the document.
async function drawMargin(list, stale) {
  const { view } = state, lost = [], elsewhere = new Set();
  let reading = null;
  const text = () => (reading ||= docText(view));
  if (list.some((c) => c.anchor?.words)) await busy(text());
  const items = [];
  for (const c of list) {
    const place = await findPlace(c.anchor || {}, text).catch(() => null);
    if (stale()) return null;
    if (place?.sheet !== undefined) { elsewhere.add(place.sheet); continue; }
    if (!place) lost.push(c.id);
    const { words, cell, sheet } = c.anchor || {};
    const el = document.createElement('div');
    el.className = 'remark new';
    el.append(commentCard(c, place ? '' : `Not found in the file: ${words || cell || sheet || ''}`.slice(0, 160)));
    items.push({ id: c.id, by: c.by, text: c.text, el, area: place?.area, lost: !place, boxes: place?.boxes || (() => [{ page: pages()[0], rects: [] }]) });
  }
  if (stale()) return null;
  view?.sheets?.flag(elsewhere);
  if (margin.writing) {
    // The file may have been read again since.
    const place = await findPlace(margin.writing.anchor, text).catch(() => null);
    if (stale()) return null;
    if (margin.writing && place?.boxes) margin.writing.boxes = place.boxes;
    if (margin.writing) items.push(margin.writing);
  }
  margin.items = items;
  for (const item of items) wireCard(item);
  // What's typed in stays as it is, with the caret in it.
  for (const el of [...margin.el.children]) if (el !== margin.writing?.el) el.remove();
  for (const { el } of items) if (el !== margin.writing?.el) margin.el.append(el);
  if (!items.some((i) => i.id === margin.active)) margin.active = null;
  makeRoom();
  drawMarks();
  return lost;
}

function wireCard(item) {
  const { el } = item;
  el.style.setProperty('--agent', agentColor(item.by));
  if (el === margin.writing?.el) return;
  el.onpointerenter = () => light(item, true);
  el.onpointerleave = () => light(item, false);
  el.onclick = (e) => { if (!e.target.closest('button') && getSelection().isCollapsed) openCard(margin.folded && margin.active === item.id ? null : item.id, true); };
  el.onkeydown = (e) => { if (e.key === 'Enter' && e.target === el) openCard(item.id, true); };
  el.tabIndex = 0;
}
const light = (item, on) => {
  item.el.classList.toggle('lit', on);
  item.marks?.forEach((m) => m.classList.toggle('lit', on));
};

// The page fits beside the margin once there is one, and what's in view stays there.
function makeRoom() {
  const had = margin.laidFor === state.path && margin.had, has = cardsRoom() > 0;
  Object.assign(margin, { laidFor: state.path, had: has });
  if (had === has) return;
  if (state.fit && !state.presenting) applyZoom(fitZoom());
  else { centre(); sizeToScale(); }
}

function drawMarks() {
  docEl.querySelectorAll('.marks').forEach((m) => m.remove());
  const layers = new Map();
  for (const item of margin.items) {
    item.at = item.boxes().filter((b) => b.page);
    item.marks = [];
    for (const { page, rects } of item.at) {
      if (!rects.length) continue;
      if (!layers.has(page)) layers.set(page, Object.assign(document.createElement('div'), { className: 'marks' }));
      for (const r of rects) {
        const mark = document.createElement('div');
        mark.className = 'mark' + (item.area ? ' area' : state.kind === 'sheet' ? ' cell' : '');
        mark.style.setProperty('--agent', agentColor(item.by));
        Object.assign(mark.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        mark.classList.toggle('open', item.id === margin.active || item === margin.writing);
        layers.get(page).append(mark);
        item.marks.push(mark);
      }
    }
  }
  for (const [page, layer] of layers) page.append(layer);
  layOutCards();
  // Only cards that had a place already glide to another.
  void margin.el.offsetHeight;
  for (const { el } of margin.items) el.classList.remove('new');
}

// How much of the window's width the cards take from the page when it's fitted.
const cardsRoom = () => (margin.count + (margin.writing ? 1 : 0) > 0 && state.kind !== 'sheet' && viewer.clientWidth >= LEAST_PAGE + MARGIN && takesMarks() ? MARGIN : 0);
// How wide #doc is on screen. Pages are centred in it, so they move aside only as far as the cards need.
function docWidth() {
  const whole = viewer.clientWidth, room = cardsRoom();
  if (!room) return whole;
  const page = Math.max(...pages().map((p) => p.offsetWidth)) * state.zoom;
  return page + room > whole ? whole : Math.min(whole, 2 * (whole - room) - page);
}

// Puts each card at the height of what it's about. Where they'd overlap, they make way: the
// open one stays level with its place, and the ones above it go up.
function layOutCards() {
  margin.el.hidden = !margin.items.length || !takesMarks();
  if (margin.el.hidden) return;
  // The file was read again, and they're about to be drawn for it.
  if (margin.items.some((i) => i.at?.[0] && !i.at[0].page.isConnected)) return;
  const port = viewer.getBoundingClientRect(), left = viewer.scrollLeft - port.left, top = viewer.scrollTop - port.top;
  const seen = new Map();
  const frame = (page) => {
    if (!seen.has(page)) { const r = page.getBoundingClientRect(); seen.set(page, { x: r.left + left, y: r.top + top, right: r.right + left, scale: scaleOf(page) }); }
    return seen.get(page);
  };
  for (const item of margin.items) {
    item.at ||= item.boxes().filter((b) => b.page);
    const { page, rects: [r] } = item.at[0] || { page: pages()[0], rects: [] };
    const f = frame(page), last = item.at.at(-1), end = last?.rects.at(-1);
    item.y = r ? f.y + r.y * f.scale : f.y + 12;
    item.x = r ? f.x + (r.x + r.w) * f.scale : f.right;
    item.bottom = end ? frame(last.page).y + (end.y + end.h) * f.scale : item.y;
  }
  margin.items.sort((a, b) => a.y - b.y);
  const right = Math.max(...(state.kind === 'sheet' ? [docEl.querySelector('.pv-sheet')] : [...seen.keys()]).map((p) => p.getBoundingClientRect().right + left));
  const width = viewer.clientWidth, folded = right + MARGIN > width + 1;
  margin.folded = folded;
  margin.el.classList.toggle('folded', folded);
  const isOpen = (item) => item.id === margin.active || item === margin.writing;
  for (const item of margin.items) item.el.classList.toggle('open', isOpen(item));
  const heights = margin.items.map((item) => (folded ? 26 : item.el.offsetHeight));
  const gap = folded ? 4 : 10, want = margin.items.map((item) => item.y - (!folded ? 9 : state.kind === 'sheet' ? 15 : 2)), tops = [];
  const down = (from) => { for (let i = from; i < tops.length; i++) tops[i] = Math.max(i > from ? Math.min(tops[i], want[i]) : tops[i], i ? tops[i - 1] + heights[i - 1] + gap : 8); };
  want.forEach((y, i) => (tops[i] = Math.max(y, i ? tops[i - 1] + heights[i - 1] + gap : 8)));
  const open = margin.items.findIndex(isOpen);
  if (open >= 0 && !folded) {
    tops[open] = Math.max(8, want[open]);
    for (let i = open - 1; i >= 0; i--) tops[i] = Math.min(tops[i], tops[i + 1] - heights[i] - gap);
    if (tops[0] < 8) { tops[0] = 8; down(0); }
    else down(open);
  }
  margin.items.forEach((item, i) => {
    let x = right + CARD_GAP, y = tops[i];
    if (folded) {
      const edge = Math.min((state.kind === 'sheet' ? item.x + 5 : frame(item.at[0]?.page || pages()[0]).right) - 13, viewer.scrollLeft + width - 34);
      x = edge;
      if (item.el.classList.contains('open')) {
        // Beside the other marks, so those stay in reach.
        x = Math.max(viewer.scrollLeft + 8, Math.min(edge + (state.kind === 'sheet' ? 26 : -8), viewer.scrollLeft + width - 12) - CARD);
        y = item.bottom + 8;
      }
    }
    item.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });
}

// Opens a card, or closes the open one. go: its place comes into view.
function openCard(id, go = false) {
  margin.active = id;
  margin.el.classList.add('gliding');
  clearTimeout(margin.glide);
  margin.glide = setTimeout(() => margin.el.classList.remove('gliding'), 220);
  for (const item of margin.items) item.marks?.forEach((m) => m.classList.toggle('open', item.id === id));
  layOutCards();
  const item = go && margin.items.find((i) => i.id === id);
  if (item) bringIntoView(item);
}
function bringIntoView({ y, bottom, x }) {
  const { scrollTop, clientHeight, scrollLeft, clientWidth } = viewer;
  if (y < scrollTop + 40 || bottom > scrollTop + clientHeight - 60) viewer.scrollTop = y - clientHeight / 3;
  if (state.kind === 'sheet' && (x > scrollLeft + clientWidth || x < scrollLeft + 60)) viewer.scrollLeft = x - clientWidth / 2;
}

// Shows a place without a comment: it's marked for a moment.
async function showPlace(anchor) {
  const place = await findPlace(anchor, () => docText(state.view)).catch(() => null);
  if (place?.sheet !== undefined) {
    await state.view.sheets.show(place.sheet);
    return showPlace(anchor);
  }
  if (!place) return;
  const [{ page, rects }] = place.boxes(), f = page.getBoundingClientRect(), scale = scaleOf(page), port = viewer.getBoundingClientRect();
  const y = f.top - port.top + viewer.scrollTop + (rects[0]?.y || 0) * scale;
  bringIntoView({ y: rects.length ? y : y - 12, bottom: rects.length ? y : Infinity, x: f.left - port.left + viewer.scrollLeft + (rects[0]?.x || 0) * scale + 80 });
  if (!rects.length) return;
  const layer = Object.assign(document.createElement('div'), { className: 'marks passing' });
  for (const r of rects) {
    const mark = Object.assign(document.createElement('div'), { className: 'mark open' });
    Object.assign(mark.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    layer.append(mark);
  }
  page.append(layer);
  setTimeout(() => layer.remove(), 2600);
}

// ---------- pointing at marks ----------

const markAt = (e) => {
  const page = margin.items.length && e.target.closest?.('.pv-page, .marks');
  if (!page) return null;
  return margin.items.find((item) => item.marks?.some((m) => {
    const r = m.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }));
};
let pointed = null;
docEl.addEventListener('pointermove', (e) => {
  if (!margin.items.length || e.buttons) return;
  const item = markAt(e) || null;
  if (item === pointed) return;
  if (pointed) light(pointed, false);
  if ((pointed = item)) light(item, true);
});
docEl.addEventListener('pointerleave', () => { if (pointed) light(pointed, false); pointed = null; });
docEl.addEventListener('click', (e) => {
  if (!margin.items.length || !getSelection().isCollapsed || e.target.closest('a, button, .stamp')) return;
  const item = markAt(e);
  if (item && item !== margin.writing) openCard(item.id);
  else if (margin.active) openCard(null);
});
// The text may move, as when a picture in it arrives or a column is made wider.
let movedTimer;
new ResizeObserver(() => {
  clearTimeout(movedTimer);
  if (margin.items.length) movedTimer = setTimeout(() => margin.items.length && takesMarks() && drawMarks(), 120);
}).observe(docEl);

// ---------- the user's own ----------

// What's selected in the document, as an anchor.
function pickedAnchor() {
  const picked = getSelection();
  if (!picked.rangeCount || picked.isCollapsed || !docEl.contains(picked.anchorNode) || !docEl.contains(picked.focusNode)) return null;
  const range = picked.getRangeAt(0), words = picked.toString().replace(/\s+/g, ' ').trim();
  if (!words) return null;
  const { sheets } = state.view || {};
  if (sheets) {
    const [a, b] = [sheets.refOf(range.startContainer), sheets.refOf(range.endContainer)];
    return a && { cell: !b || a === b ? a : `${a}:${b}`, sheet: sheets.names[sheets.shown()], words: words.slice(0, 300) };
  }
  const all = pages(), n = all.findIndex((p) => range.intersectsNode(p));
  if (n < 0) return null;
  const AROUND = 60, before = new Range(), after = new Range();
  before.setStart(all[n], 0);
  before.setEnd(range.startContainer, range.startOffset);
  after.setStart(range.endContainer, range.endOffset);
  after.setEndAfter(all[n].lastChild);
  return { words, before: before.toString().slice(-AROUND), after: after.toString().slice(0, AROUND), ...(all.length > 1 && { page: n + 1 }) };
}

// The box to write in, as a card at that place.
async function writeCard(anchor) {
  stopWriting();
  const path = state.path, place = await findPlace(anchor, () => docText(state.view)).catch(() => null);
  if (!place?.boxes || path !== state.path) return;
  const el = document.createElement('div');
  el.className = 'remark writing new';
  const { box, field } = commentField('Comment', '', async (text) => {
    stopWriting();
    await window.api.commentAdd(path, anchor, text);
    viewer.focus();
  }, () => { stopWriting(); viewer.focus(); });
  el.append(box);
  margin.writing = { id: 'writing', by: null, el, anchor, area: place.area, boxes: place.boxes };
  margin.active = null;
  margin.items = [...margin.items.filter((i) => i.id !== 'writing'), margin.writing];
  margin.el.append(el);
  wireCard(margin.writing);
  makeRoom();
  drawMarks();
  field.addEventListener('input', layOutCards);
  field.focus({ preventScroll: true });
  bringIntoView(margin.writing);
}
function stopWriting() {
  const { writing } = margin;
  if (!writing) return;
  margin.writing = null;
  margin.items = margin.items.filter((i) => i !== writing);
  writing.el.remove();
  makeRoom();
  drawMarks();
}

// Without words to select, as on a picture: a box is drawn over the part that's meant.
function pickArea() {
  toast('Drag over the part to comment on.', 4000);
  docEl.classList.add('picking');
  const end = () => {
    docEl.classList.remove('picking');
    docEl.removeEventListener('pointerdown', down, true);
    window.removeEventListener('keydown', key, true);
  };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } };
  const down = (e) => {
    const page = e.target.closest('.pv-page');
    if (!page || e.button !== 0) return end();
    e.preventDefault();
    e.stopPropagation();
    const f = page.getBoundingClientRect(), scale = scaleOf(page);
    const at = (ev) => [Math.max(0, Math.min(1, (ev.clientX - f.left) / f.width)) * 100, Math.max(0, Math.min(1, (ev.clientY - f.top) / f.height)) * 100];
    const [x0, y0] = at(e), layer = Object.assign(document.createElement('div'), { className: 'marks' }), mark = Object.assign(document.createElement('div'), { className: 'mark area open' });
    mark.style.setProperty('--agent', agentColor(null));
    layer.append(mark);
    page.append(layer);
    let area = null;
    const move = (ev) => {
      const [x1, y1] = at(ev);
      area = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
      Object.assign(mark.style, { left: area.x + '%', top: area.y + '%', width: area.w + '%', height: area.h + '%' });
    };
    const up = () => {
      docEl.removeEventListener('pointermove', move);
      layer.remove();
      end();
      // A click is a small box around where it was.
      const w = (36 / scale / page.offsetWidth) * 100, h = (36 / scale / page.offsetHeight) * 100;
      if (!area || (area.w < w / 3 && area.h < h / 3)) area = { x: Math.max(0, x0 - w / 2), y: Math.max(0, y0 - h / 2), w, h };
      const all = pages();
      writeCard({ area, ...(all.length > 1 && { page: all.indexOf(page) + 1 }) });
    };
    docEl.setPointerCapture(e.pointerId);
    docEl.addEventListener('pointermove', move);
    docEl.addEventListener('pointerup', up, { once: true });
  };
  docEl.addEventListener('pointerdown', down, true);
  window.addEventListener('keydown', key, true);
}

// The comments as items for savePdf, which puts them into a PDF as its own kind of notes.
function cardsForPdf() {
  return margin.items.filter((i) => !i.lost && i !== margin.writing).flatMap((item) => item.at.map(({ page, rects }, n) => ({
    kind: item.area ? 'area' : rects.length ? 'highlight' : 'note', page, rects, x: page.offsetWidth - 40, y: 16,
    note: n ? '' : item.text, by: item.by?.name, color: agentColor(item.by),
  })));
}
