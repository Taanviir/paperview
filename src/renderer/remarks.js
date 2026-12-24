// The comments panel, which floats over the file, and the marks that show what each comment is
// about. Neither is part of the file or moves anything in it.

// items: { id, by, text, el, boxes: () => [{ page, rects }], sheet, lost }, in the order of the file. page: the
// element the boxes are on. writing: { anchor, boxes }, the place the user is writing about.
const remarks = { el: $('remarks'), items: [], active: null, writing: null, all: [] };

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
function findLines({ id, ...anchor }, notes) {
  const lines = notes.lines();
  if (!anchor.line) {
    const text = lines.join('\n'), found = anchor.words && CommentPlace.findWords(text, anchor);
    if (!found) return anchor.words ? null : { boxes: () => [] };
    const lineAt = (n) => text.slice(0, n).split('\n').length;
    anchor = { line: lineAt(found[0]), endLine: lineAt(found[1]) };
  }
  if (!anchor.quote) {
    anchor = CommentPlace.anchorOf(lines, anchor.line, anchor.endLine);
    if (id) window.api.commentAnchor(id, anchor);
  }
  const at = CommentPlace.placeOf(lines, anchor);
  return at && { line: at.line, boxes: () => notes.boxOf(at.line, at.endLine) };
}

// { boxes } for the place an anchor gives, { sheet } for one on a sheet that doesn't show, or
// null if there's no such place. text: gives the document's text.
async function findPlace(anchor, text) {
  const notes = notesView();
  if (notes) return findLines(anchor, notes);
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

function clearRemarks() {
  Object.assign(remarks, { items: [], all: [], active: null, writing: null });
  $('remarks-list').replaceChildren();
  $('remarks-write').replaceChildren();
  drawMarks();
  showRemarks();
}

// Lists these comments and marks their places. stale(): whether a newer drawing took over.
async function drawRemarks(list, stale) {
  if (!takesMarks() && !notesView()) list = [];
  if (!list.length && !remarks.items.length) return (showRemarks(), []);
  await notesView()?.ready;  // the colours, which are put in block by block
  if (stale()) return null;
  const { view } = state, lost = [], sheets = view?.sheets;
  let reading = null;
  const text = () => (reading ||= docText(view));
  const items = [];
  for (const c of list) {
    const place = await findPlace({ ...c.anchor, id: c.id }, text).catch(() => null);
    if (stale()) return null;
    if (!place) lost.push(c.id);
    items.push({ ...c, area: place?.area, sheet: place?.sheet, line: place?.line, lost: !place, boxes: place?.boxes || (() => []) });
  }
  if (remarks.writing) {
    // The file may have been read again since.
    const place = await findPlace(remarks.writing.anchor, text).catch(() => null);
    if (stale()) return null;
    if (remarks.writing && place?.boxes) remarks.writing.boxes = place.boxes;
  }
  // In the order of the file: by sheet, then down the page.
  for (const item of items) {
    const { page, rects: [r] } = item.boxes()[0] || { rects: [] };
    item.order = [item.lost ? -1 : item.sheet ?? sheets?.shown() ?? 0, r ? page.getBoundingClientRect().top + r.y * scaleOf(page) : -Infinity, r ? r.x : 0];
  }
  items.sort((a, b) => a.order.map((n, i) => n - b.order[i]).find((d) => d) || 0);
  remarks.items = items;
  if (!items.some((i) => i.id === remarks.active)) remarks.active = null;
  listRemarks();
  drawMarks();
  return lost;
}

// Where a comment is, in few words, when the file has more than one place to look.
function placeName({ anchor, line, sheet, boxes }) {
  const { sheets } = state.view || {};
  if (line) return `Line ${line}`;
  if (sheets && anchor?.cell) return sheet === undefined ? anchor.cell : `${sheets.names[sheet]} ${anchor.cell}`;
  const all = pages(), n = all.indexOf(boxes()[0]?.page);
  return all.length > 1 && n >= 0 ? `${state.kind === 'pptx' ? 'Slide' : 'Page'} ${n + 1}` : '';
}

function listRemarks() {
  const { items } = remarks, [first] = items;
  // By one agent, the panel is theirs, and they're named once.
  const one = Boolean(first?.by) && items.every((i) => i.by?.name === first.by.name);
  $('remarks-who').replaceChildren(...(one ? [agentMark(first.by)] : []), one ? first.by.name : 'Comments');
  $('remarks-list').replaceChildren(...items.map((item) => {
    const el = item.el = document.createElement('li'), body = document.createElement('p');
    el.className = 'remark';
    el.tabIndex = 0;
    el.style.setProperty('--agent', agentColor(item.by));
    withCode(body, item.text);
    if (item.lost) {
      const { words, cell, sheet, quote } = item.anchor || {};
      body.append(Object.assign(document.createElement('small'), { textContent: `Not found in the file: ${(words || cell || sheet || quote?.join(' ').trim() || '').slice(0, 120)}` }));
    }
    const drop = Object.assign(document.createElement('button'), { type: 'button', className: 'icon', title: 'Remove', innerHTML: icon('close') });
    drop.setAttribute('aria-label', 'Remove this comment');
    drop.onclick = () => window.api.commentRemove(item.id);
    if (!one) {
      const mark = agentMark(item.by);
      mark.title = item.by?.name || 'You';
      el.append(mark);
    }
    el.append(body, Object.assign(document.createElement('span'), { className: 'remark-place', textContent: placeName(item) }), drop);
    el.onpointerenter = () => light(item, true);
    el.onpointerleave = () => light(item, false);
    el.onclick = (e) => { if (!e.target.closest('button') && getSelection().isCollapsed) openRemark(item.id, true); };
    el.onkeydown = (e) => { if (e.key === 'Enter' && e.target === el) openRemark(item.id, true); };
    return el;
  }));
  showOpen();
  showRemarks();
}

const light = (item, on) => {
  item.el?.classList.toggle('lit', on);
  item.marks?.forEach((m) => m.classList.toggle('lit', on));
};
function showOpen() {
  for (const item of remarks.items) {
    item.el.setAttribute('aria-current', item.id === remarks.active);
    item.marks?.forEach((m) => m.classList.toggle('open', item.id === remarks.active));
  }
}

function drawMarks() {
  docEl.querySelectorAll('.marks:not(.passing)').forEach((m) => m.remove());
  const layers = new Map(), kind = notesView() ? ' band' : state.kind === 'sheet' ? ' cell' : '';
  for (const item of [...remarks.items, ...(remarks.writing ? [remarks.writing] : [])]) {
    item.marks = [];
    for (const { page, rects } of item.boxes()) {
      if (!layers.has(page)) layers.set(page, Object.assign(document.createElement('div'), { className: 'marks' }));
      for (const r of rects) {
        const mark = Object.assign(document.createElement('div'), { className: 'mark' + (item.area ? ' area' : kind) + (item === remarks.writing || item.id === remarks.active ? ' open' : '') });
        mark.style.setProperty('--agent', agentColor(item.by));
        Object.assign(mark.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        layers.get(page).append(mark);
        item.marks.push(mark);
      }
    }
  }
  for (const [page, layer] of layers) page.append(layer);
}

// Opens a comment: it stands out in the panel, and so does its place. go: the file goes there.
async function openRemark(id, go = false) {
  remarks.active = id;
  showOpen();
  const item = remarks.items.find((i) => i.id === id);
  if (!item) return;
  item.el.scrollIntoView({ block: 'nearest' });
  if (!go) return;
  if (item.sheet !== undefined) {
    await state.view.sheets.show(item.sheet);
    await drawComments();
    return openRemark(id, true);
  }
  if (item.line) state.view.notes.go(item.line);
  bringIntoView(item.marks?.[0]);
}

// Scrolls a mark into view, and out from under the panel.
function bringIntoView(mark) {
  if (!mark) return;
  const port = viewer.getBoundingClientRect();
  let r = mark.getBoundingClientRect();
  if (r.top < port.top + 40 || r.bottom > port.bottom - 60) viewer.scrollTop += r.top - port.top - port.height / 3;
  if (r.left > port.right - 40 || r.right < port.left + 40) viewer.scrollLeft += r.left - port.left - port.width / 3;
  if (mark.matches('.band') || remarks.el.hidden) return;
  const covered = () => {
    const p = remarks.el.getBoundingClientRect();
    r = mark.getBoundingClientRect();
    return r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom && p;
  };
  const p = covered();
  if (!p) return;
  const top = viewer.scrollTop;
  if (p.bottom + r.height + 90 < port.bottom) viewer.scrollTop += r.top - p.bottom - 24;
  if (!covered()) return;
  viewer.scrollTop = top;
  // To the other side, for now.
  placeRemarks({ x: p.left + p.width / 2 > port.left + port.width / 2 ? 0 : 1, y: remarks.at.y });
}

// ---------- the panel ----------

const EDGE = 12, BELOW = 62;  // the zoom buttons keep their corner
const above = () => (findOpen() ? 58 : EDGE);  // and so does the search
// at: where it is in the room it has, from 0 to 1 each way, so it stays there in another window size.
remarks.at = JSON.parse(localStorage.getItem('remarks') || 'null') || { x: 1, y: 0 };

function showRemarks() {
  const { el } = remarks;
  el.hidden = !(remarks.items.length || remarks.writing) || !(takesMarks() || notesView());
  if (!el.hidden) placeRemarks();
}
function placeRemarks(at = remarks.at) {
  const { el } = remarks, room = $('work').getBoundingClientRect();
  el.style.maxHeight = Math.max(160, Math.min(room.height - above() - BELOW, 480)) + 'px';
  const across = viewer.offsetLeft + viewer.clientWidth - el.offsetWidth - EDGE * 2, down = room.height - el.offsetHeight - above() - BELOW;
  el.style.left = viewer.offsetLeft + EDGE + Math.max(0, across - viewer.offsetLeft) * at.x + 'px';
  el.style.top = above() + Math.max(0, down) * at.y + 'px';
}
$('remarks-head').addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('button')) return;
  e.preventDefault();
  const { el } = remarks, head = $('remarks-head'), room = $('work').getBoundingClientRect(), was = el.getBoundingClientRect();
  const part = (n, all) => (all > 0 ? Math.max(0, Math.min(1, n / all)) : 0);
  head.setPointerCapture(e.pointerId);
  head.onpointermove = (ev) => {
    remarks.at = {
      x: part(was.left - room.left - viewer.offsetLeft - EDGE + ev.clientX - e.clientX, viewer.clientWidth - el.offsetWidth - EDGE * 2),
      y: part(was.top - room.top - above() + ev.clientY - e.clientY, room.height - el.offsetHeight - above() - BELOW),
    };
    placeRemarks();
  };
  head.onlostpointercapture = () => {
    head.onpointermove = head.onlostpointercapture = null;
    localStorage.setItem('remarks', JSON.stringify(remarks.at));
  };
});
new ResizeObserver(() => { if (!remarks.el.hidden) placeRemarks(); }).observe($('work'));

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
  if (!rects.length) return void (viewer.scrollTop = y - 12);
  const layer = Object.assign(document.createElement('div'), { className: 'marks passing' });
  for (const r of rects) {
    const mark = Object.assign(document.createElement('div'), { className: 'mark open' });
    Object.assign(mark.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    layer.append(mark);
  }
  page.append(layer);
  bringIntoView(layer.firstChild);
  setTimeout(() => layer.remove(), 2600);
}

// ---------- pointing at marks ----------

const markAt = (e) => remarks.items.find((item) => item.marks?.some((m) => {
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
});
docEl.addEventListener('pointerleave', () => { if (pointed) light(pointed, false); pointed = null; });
docEl.addEventListener('click', (e) => {
  if (!remarks.items.length || !getSelection().isCollapsed || e.target.closest('a, button, .stamp')) return;
  openRemark(markAt(e)?.id || null);
});
// The text may move, as when a picture in it arrives or a column is made wider.
let movedTimer;
new ResizeObserver(() => {
  clearTimeout(movedTimer);
  movedTimer = setTimeout(() => (remarks.items.length || remarks.writing) && drawMarks(), 120);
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

// Asks for a comment on that place, at the foot of the panel. Enter sends it, Escape gives up.
async function writeRemark(anchor) {
  const path = state.path, place = await findPlace(anchor, () => docText(state.view)).catch(() => null);
  if (!place?.boxes || path !== state.path) return;
  if (commenting.hidden) await hideComments(false);
  const typed = $('remarks-write').querySelector('textarea')?.value || '';
  const field = Object.assign(document.createElement('textarea'), { rows: 1, value: typed, placeholder: anchor.line ? (anchor.endLine > anchor.line ? `Comment on lines ${anchor.line} to ${anchor.endLine}` : `Comment on line ${anchor.line}`) : 'Comment' });
  field.setAttribute('aria-label', field.placeholder);
  field.oninput = () => { field.style.height = 'auto'; field.style.height = field.scrollHeight + 'px'; placeRemarks(); };
  field.onkeydown = async (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); stopWriting(); viewer.focus(); }
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (!field.value.trim()) return;
    stopWriting();
    await window.api.commentAdd(path, anchor, field.value);
    viewer.focus();
  };
  Object.assign(remarks, { writing: { by: null, anchor, area: place.area, boxes: place.boxes }, active: null });
  $('remarks-write').replaceChildren(agentMark(null), field);
  listRemarks();
  drawMarks();
  field.oninput();
  field.focus({ preventScroll: true });
  bringIntoView(remarks.writing.marks[0]);
}
function stopWriting() {
  if (!remarks.writing) return;
  remarks.writing = null;
  $('remarks-write').replaceChildren();
  drawMarks();
  showRemarks();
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
      writeRemark({ area, ...(all.length > 1 && { page: all.indexOf(page) + 1 }) });
    };
    docEl.setPointerCapture(e.pointerId);
    docEl.addEventListener('pointermove', move);
    docEl.addEventListener('pointerup', up, { once: true });
  };
  docEl.addEventListener('pointerdown', down, true);
  window.addEventListener('keydown', key, true);
}

// The comments as items for savePdf, which puts them into a PDF as its own kind of notes.
function remarksForPdf() {
  return remarks.items.filter((i) => !i.lost).flatMap((item) => item.boxes().map(({ page, rects }, n) => ({
    kind: item.area ? 'area' : rects.length ? 'highlight' : 'note', page, rects, x: page.offsetWidth - 40, y: 16,
    note: n ? '' : item.text, by: item.by?.name, color: agentColor(item.by),
  })));
}
