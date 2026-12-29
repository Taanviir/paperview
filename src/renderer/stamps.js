// Placing, moving and editing what's put on a page: signatures, text, pictures, drawings, links and fields.

// ---------- stamps ----------

function visiblePage() {
  const mid = viewer.getBoundingClientRect().top + viewer.clientHeight / 2;
  return pages().find((p) => p.getBoundingClientRect().bottom > mid) || pages()[0];
}

function select(stamp) {
  const was = state.selected;
  if (was && was !== stamp) {
    was.el.classList.remove('selected');
    stopEditing(was);
  }
  state.selected = stamp;
  if (stamp) stamp.el.classList.add('selected');
  showItemBar();
}

// The tools to sign and mark up with, over the foot of the page until they're closed.
const marking = () => !$('mark-bar').hidden;
function showMarkBar(on) {
  if (on === marking()) return;
  if (on) stopReading();
  else select(null);
  $('mark-bar').hidden = !on;
  $('btn-mark').setAttribute('aria-pressed', on);
  document.body.classList.toggle('mark-bar-on', on);
}
$('btn-mark').onclick = () => showMarkBar(!marking());
$('mark-close').onclick = () => showMarkBar(false);

const INKS = [['#111111', 'Black'], ['#1a2b6d', 'Ink blue'], ['#c62828', 'Red']];
$('text-inks').append(...INKS.map(([color, name]) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', title: name, onclick: () => setInk(color) });
  b.setAttribute('aria-label', name);
  b.style.setProperty('--ink', color);
  return b;
}));
function showInk() {
  const now = $('text-color').value;
  INKS.forEach(([color], i) => $('text-inks').children[i].setAttribute('aria-pressed', color === now));
  $('text-color').classList.toggle('on', !INKS.some(([color]) => color === now));
}
function setInk(color) {
  $('text-color').value = color;
  restyleText({ color }, 'color');
}
const stepSize = (by) => restyleText({ fontSize: Math.min(200, Math.max(4, (Number($('text-size').value) || 12) + by)), line: undefined }, 'size');
$('text-smaller').onclick = () => stepSize(-1);
$('text-larger').onclick = () => stepSize(1);

// ---------- undo ----------

// The items as they were before each change, which Ctrl+Z goes back to.
const itemUndo = [];
// What Undo took back, of the items or the form's fields, for Redo. The next change empties it.
const undone = [];
let inChange = false;
const dataOf = ({ el, textEl, entry, ...data }) => data;

// Runs what changes the items, as one step. key: small changes with the same one, close together, are one step too.
function changeItems(work, key = null) {
  state.exported = false;
  if (inChange) return work();
  undone.length = 0;
  const last = itemUndo.at(-1), now = performance.now();
  if (key && last?.key === key && now - last.at < 1000) last.at = now;
  else itemUndo.push({ at: now, key, items: state.stamps.map(dataOf) });
  inChange = true;
  try { return work(); } finally { inChange = false; }
}

// Returns true if there was something to take back. el: what has the keyboard.
function undoItems(el) {
  if (!itemUndo.length || !['file'].includes(showing()) || $('doc-list').contains(el)) return false;
  if (el?.isContentEditable || (el?.matches('input, textarea') && !/^(color|checkbox|file)$/.test(el.type))) return false;
  if (state.view?.form?.lastChange() > itemUndo.at(-1).at) return false;
  if (state.selected) select(null);
  const was = itemUndo.pop();
  if (!was) return true;
  undone.push({ items: state.stamps.map(dataOf) });
  putItems(was.items);
  return true;
}
function putItems(items) {
  for (const s of state.stamps) s.el.remove();
  state.stamps = [];
  state.exported = false;
  inChange = true;
  try { for (const data of items) addStamp({ ...data }, data.page, { x: data.x, y: data.y }); } finally { inChange = false; }
  select(null);
  itemsChanged();
}

// Ctrl+Y: makes the change again that was undone last. Returns true if there was one.
function redoChange(el) {
  if (!undone.length || showing() !== 'file' || $('doc-list').contains(el)) return false;
  if (el?.isContentEditable || (el?.matches('input, textarea') && !/^(color|checkbox|radio|file)$/.test(el.type) && !el.closest('.pv-form'))) return false;
  if (state.selected) select(null);
  const next = undone.pop();
  if (next?.fields) state.view.form.putBack(next.fields);
  else if (next) {
    itemUndo.push({ at: performance.now(), key: null, items: state.stamps.map(dataOf) });
    putItems(next.items);
  }
  return true;
}

// For another file, or once they're saved.
function clearItems() {
  endPdfEdit();
  state.stamps = [];
  state.exported = false;
  itemUndo.length = undone.length = 0;
  forgetKept();
}

function itemsChanged() {
  updateTools();
  state.view?.hideText?.();
}

// ---------- how they look ----------

const DRAWN = ['box', 'line', 'pen'], MARKS = ['highlight', 'underline', 'strike'];
const sized = (s) => s.w !== undefined && !['text', 'gone', 'note', ...MARKS].includes(s.kind);

function place(stamp) {
  const el = stamp.el;
  el.style.left = stamp.x + 'px';
  el.style.top = stamp.y + 'px';
  if (sized(stamp)) {
    el.style.width = stamp.w + 'px';
    el.style.height = stamp.h + 'px';
  }
  if (DRAWN.includes(stamp.kind)) drawShape(stamp);
  if (stamp.kind === 'field') el.dataset.says = stamp.name;
}

// A box, line, arrow or strokes of a pen, as they'll be in the PDF.
function drawShape(s) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  const add = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  };
  const line = s.outline === false ? 0 : s.lineWidth || 0, stroke = line ? s.line : 'none';
  const drawn = { fill: 'none', stroke, 'stroke-width': line, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  if (s.kind === 'box') {
    const w = Math.max(0, s.w - line), h = Math.max(0, s.h - line), look = { fill: s.fill || 'none', stroke, 'stroke-width': line };
    if (s.shape === 'ellipse') add('ellipse', { cx: s.w / 2, cy: s.h / 2, rx: w / 2, ry: h / 2, ...look });
    else add('rect', { x: line / 2, y: line / 2, width: w, height: h, ...look });
  } else {
    const paths = s.kind === 'pen' ? s.strokes.map((points) => (points.length > 1 ? points : [...points, points[0]])) : [s.ends, ...(s.arrow ? PdfWrite.barbs(...s.ends, line).map((p) => [p, s.ends[1]]) : [])];
    const d = paths.map((points) => 'M' + points.map((p) => p.join(' ')).join('L')).join('');
    add('path', { d, ...drawn });
    add('path', { d, class: 'reach', fill: 'none', 'stroke-width': Math.max(14, line + 8) });  // easier to click
  }
  s.el.querySelector('svg.drawn')?.remove();
  svg.setAttribute('class', 'drawn');
  s.el.prepend(svg);
}

const PLAIN_FONTS = ['Arial', 'Liberation Sans', 'sans-serif'];
const TEXT_PAD = { x: 3, y: 2 };  // as .stamp .text has
const sizeOf = (s) => s.fontSize * (96 / 72);
const leadOf = (s) => s.line || sizeOf(s) * 1.25;
// Text that was in the PDF keeps its own font, as long as that has every letter.
const usesOwn = (s) => Boolean(s.own?.family && !s.font && s.bold === undefined && s.italic === undefined && s.own.has(s.text));
const fontsOf = (s) => [...(usesOwn(s) ? [s.own.family] : []), ...(s.font ? [s.font] : s.own ? [s.own.like] : []), ...PLAIN_FONTS];
const isBold = (s) => Boolean(!usesOwn(s) && (s.bold ?? s.own?.bold));
const isItalic = (s) => Boolean(!usesOwn(s) && (s.italic ?? s.own?.italic));
const cssFonts = (names) => names.map((n) => (n === 'sans-serif' ? n : `"${n}"`)).join(', ');

function dressText(s) {
  const { style } = s.textEl;
  Object.assign(style, {
    fontSize: s.fontSize + 'pt', color: s.color, fontFamily: cssFonts(fontsOf(s)), fontWeight: isBold(s) ? '700' : '400', fontStyle: isItalic(s) ? 'italic' : 'normal',
    lineHeight: leadOf(s) + 'px', textAlign: s.align || 'start', wordSpacing: (usesOwn(s) && s.space) || 0 ? s.space + 'px' : '',
    whiteSpace: s.wrap ? 'pre-wrap' : 'pre', width: s.wrap ? s.wrap + TEXT_PAD.x * 2 + 'px' : '',
  });
}

const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
const readsLeft = (text) => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u.test(text);

let textRuler;
// How far above and below its line a font reaches, in pixels, which the browser rounds.
function reachOf(s) {
  textRuler ||= document.createElement('canvas').getContext('2d');
  textRuler.font = `${isItalic(s) ? 'italic ' : ''}${isBold(s) ? 700 : 400} ${sizeOf(s)}px ${cssFonts(fontsOf(s))}`;
  const m = textRuler.measureText('x');
  return [Math.round(m.fontBoundingBoxAscent), Math.round(m.fontBoundingBoxDescent)];
}
// From the top of a line to what its letters stand on.
function baseOf(s) {
  const [up, down] = reachOf(s);
  return (leadOf(s) - up - down) / 2 + up;
}

// Where each line and letter of a text item is, in its own pixels: { w, h, lines: [{ text, x, y, w, rtl, base, chars: [{ ch, x, w }] }] },
// with the letters from left to right as seen.
function layoutOf(s) {
  const t = s.textEl, box = t.getBoundingClientRect(), k = box.width / t.offsetWidth || 1, node = t.firstChild, line = leadOf(s), base = baseOf(s);
  const out = { w: t.offsetWidth, h: t.offsetHeight, lines: [] };
  if (!node) return out;
  const range = new Range(), rows = new Map();
  let at = 0;
  for (const paragraph of s.text.split('\n')) {
    const rtl = readsLeft(paragraph);
    let left = false;
    for (const ch of paragraph) {
      range.setStart(node, at);
      range.setEnd(node, (at += ch.length));
      const r = [...range.getClientRects()].at(-1);
      if (!r) continue;
      const row = Math.max(0, Math.round(((r.top + r.height / 2 - box.top) / k - TEXT_PAD.y - line / 2) / line));
      if (!rows.has(row)) rows.set(row, { rtl, y: TEXT_PAD.y + row * line, base: TEXT_PAD.y + row * line + base, chars: [] });
      if (!/\p{M}/u.test(ch)) left = RTL.test(ch);  // a mark goes with its letter
      rows.get(row).chars.push({ ch, i: at, left, x: (r.left - box.left) / k, w: r.width / k });
    }
    at++;
  }
  for (const row of [...rows.values()].sort((a, b) => a.y - b.y)) {
    const { chars } = row;
    while (chars.length && !chars.at(-1).ch.trim()) chars.pop();
    if (!chars.length) continue;
    const x = Math.min(...chars.map((c) => c.x));
    out.lines.push({
      ...row, x, w: Math.max(...chars.map((c) => c.x + c.w)) - x, text: chars.map((c) => c.ch).join(''),
      chars: [...chars].sort((a, b) => (Math.abs(a.x - b.x) > 0.01 ? a.x - b.x : a.left ? b.i - a.i : a.i - b.i)).map(({ ch, x: cx, w }) => ({ ch, x: cx, w })),
    });
  }
  return out;
}

// page and at are given when copying an item onto other pages; otherwise it lands in the
// middle of the page in view.
function addStamp(stamp, page = visiblePage(), at = null) {
  return changeItems(() => putStamp(stamp, page, at));
}

function putStamp(stamp, page, at) {
  const el = document.createElement('div');
  el.className = 'stamp ' + stamp.kind;
  stamp.el = el;
  stamp.page = page;

  if (stamp.kind === 'image') {
    const img = document.createElement('img');
    img.src = stamp.png;
    el.append(img);
  } else if (MARKS.includes(stamp.kind)) {
    // rects are given in page coordinates; the item sits at their top left.
    el.classList.add('hl');
    const x = Math.min(...stamp.rects.map((r) => r.x)), y = Math.min(...stamp.rects.map((r) => r.y));
    if (stamp.color) el.style.setProperty('--mark', stamp.color);
    for (const r of stamp.rects) {
      el.append(Object.assign(document.createElement('div'), { className: 'hl-rect' }));
      Object.assign(el.lastChild.style, { left: r.x - x + 'px', top: r.y - y + 'px', width: r.w + 'px', height: r.h + 'px' });
    }
    stamp.w = Math.max(...stamp.rects.map((r) => r.x + r.w)) - x;
    stamp.h = Math.max(...stamp.rects.map((r) => r.y + r.h)) - y;
    at = { x, y };
  } else if (stamp.kind === 'note') {
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H9l-5 4z"/></svg>';
    stamp.w = stamp.h = 24;
  } else if (stamp.kind === 'text') {
    const t = document.createElement('div');
    t.className = 'text';
    t.dir = 'auto';
    t.spellcheck = false;
    t.textContent = stamp.text;
    stamp.textEl = t;
    dressText(stamp);
    el.append(t);
  }

  const del = document.createElement('button');
  del.className = 'del';
  del.innerHTML = icon('close');
  del.title = 'Remove';
  del.onpointerdown = (e) => e.stopPropagation();
  del.onclick = () => removeStamp(stamp);
  el.append(del);

  // A line has a handle at each end, and text one at its side, for how wide it may get.
  const handles = stamp.kind === 'line' ? ['from', 'to'] : stamp.kind === 'text' ? ['side'] : sized(stamp) ? ['corner'] : [];
  for (const which of handles) {
    const handle = document.createElement('div');
    handle.className = 'resize ' + which;
    el.append(handle);
    handle.addEventListener('pointerdown', (e) => startResize(e, stamp, which));
  }

  el.addEventListener('pointerdown', (e) => (MARKS.includes(stamp.kind) ? (e.stopPropagation(), select(stamp)) : startDrag(e, stamp)));
  if (stamp.kind === 'text') el.addEventListener('dblclick', () => typeInStamp(stamp));

  // Centre it in the visible part of the page.
  const scale = scaleOf(page);
  const r = page.getBoundingClientRect();
  const vr = viewer.getBoundingClientRect();
  const visTop = Math.max(r.top, vr.top), visBottom = Math.min(r.bottom, vr.bottom);
  const w = stamp.w || 120, h = stamp.h || 24;
  stamp.x = at ? at.x : Math.round(page.offsetWidth / 2 - w / 2);
  stamp.y = at ? at.y : Math.round(((visTop + visBottom) / 2 - r.top) / scale - h / 2);

  page.append(el);
  place(stamp);
  state.stamps.push(stamp);
  itemsChanged();
  if (stamp.kind !== 'gone') select(stamp);
  return stamp;
}

// Text that was in the PDF is gone once its item is. Undo brings it back.
function removeStamp(stamp) {
  changeItems(() => {
    dropStamp(stamp);
    if (stamp.replaces) putStamp({ kind: 'gone', replaces: stamp.replaces }, stamp.page, { x: 0, y: 0 });
  });
}
function dropStamp(stamp) {
  stamp.el.remove();
  state.stamps = state.stamps.filter((s) => s !== stamp);
  if (state.selected === stamp) {
    state.selected = null;
    showItemBar();
  }
  itemsChanged();
}
// Takes back the step an item came with, or that only opened it for typing.
function forget(entry) {
  const i = itemUndo.indexOf(entry);
  if (i >= 0) itemUndo.splice(i, 1);
}

function startDrag(e, stamp) {
  if (e.button !== 0 || stamp.el.querySelector('[contenteditable]')) return;
  e.preventDefault();
  const again = state.selected === stamp;
  select(stamp);
  const scale = scaleOf(stamp.page);
  const sx = e.clientX, sy = e.clientY, ox = stamp.x, oy = stamp.y;
  const el = stamp.el;
  let moved = false;
  el.setPointerCapture(e.pointerId);
  const move = (ev) => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
    if (!moved) changeItems(() => {});
    moved = true;
    stamp.x = Math.round(ox + (ev.clientX - sx) / scale);
    stamp.y = Math.round(oy + (ev.clientY - sy) / scale);
    place(stamp);
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    if (moved) movePageIfNeeded(stamp);
    else if (again && stamp.kind === 'text') typeInStamp(stamp, [sx, sy]);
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

function startResize(e, stamp, which) {
  e.preventDefault();
  e.stopPropagation();
  const scale = scaleOf(stamp.page);
  const sx = e.clientX, sy = e.clientY, was = dataOf(stamp);
  const ratio = was.h / was.w, wide = stamp.kind === 'text' ? stamp.textEl.offsetWidth - TEXT_PAD.x * 2 : 0;
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId);
  changeItems(() => {});
  const move = (ev) => {
    const dx = (ev.clientX - sx) / scale, dy = (ev.clientY - sy) / scale;
    if (which === 'side') {
      stamp.wrap = Math.max(sizeOf(stamp), Math.round(wide + dx));
      dressText(stamp);
    } else if (stamp.kind === 'line') {
      const ends = was.ends.map(([x, y], i) => ((i === 1) === (which === 'to') ? [was.x + x + dx, was.y + y + dy] : [was.x + x, was.y + y]));
      Object.assign(stamp, lineBetween(...ends));
    } else if (['image', 'pen'].includes(stamp.kind)) {
      stamp.w = Math.max(20, Math.round(was.w + dx));
      stamp.h = Math.round(stamp.w * ratio);
      if (stamp.kind === 'pen') stamp.strokes = was.strokes.map((points) => points.map(([x, y]) => [(x * stamp.w) / was.w, (y * stamp.h) / was.h]));
    } else {
      stamp.w = Math.max(8, Math.round(was.w + dx));
      stamp.h = Math.max(8, Math.round(was.h + dy));
    }
    place(stamp);
  };
  const up = () => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', up);
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', up);
}
// The place, size and ends of a line between two points of a page.
function lineBetween(a, b) {
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  return { x, y, w: Math.max(1, Math.abs(a[0] - b[0])), h: Math.max(1, Math.abs(a[1] - b[1])), ends: [a, b].map(([px, py]) => [px - x, py - y]) };
}

// spot: where on the screen to start typing; else all of it is selected.
function typeInStamp(stamp, spot = null) {
  const t = stamp.textEl;
  if (t.isContentEditable) return;
  if (!stamp.entry) {
    changeItems(() => {});
    stamp.entry = itemUndo.at(-1);
    stamp.before = stamp.text;
  }
  t.contentEditable = 'plaintext-only';
  t.focus();
  const at = spot && document.caretRangeFromPoint(...spot);
  if (at && t.contains(at.startContainer)) {
    getSelection().removeAllRanges();
    getSelection().addRange(at);
  } else if (t.firstChild) getSelection().selectAllChildren(t);
}

function stopEditing(stamp) {
  if (!stamp.textEl || !stamp.textEl.isContentEditable) return;
  const { entry, before } = stamp;
  stamp.textEl.removeAttribute('contenteditable');
  stamp.text = stamp.textEl.innerText.replace(/\n$/, '');
  stamp.textEl.textContent = stamp.text;
  delete stamp.entry;
  delete stamp.before;
  dressText(stamp);
  if (!stamp.text.trim()) {
    inChange = true;
    try { removeStamp(stamp); } finally { inChange = false; }
    if (!stamp.replaces && before === undefined) forget(entry);
  } else if (stamp.first && stamp.first === looksOf(stamp)) {
    dropStamp(stamp);  // the PDF's own text, as it was
    forget(entry);
  } else if (before === stamp.text) forget(entry);
}
// What a change to text of the PDF would change.
const looksOf = (s) => JSON.stringify([s.text, s.fontSize, s.color, s.font, s.bold, s.italic, s.align, s.wrap, s.x, s.y]);

// Today's date as a text item, written out so it reads the same everywhere ("17 December 2026").
function addDate() {
  const text = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  select(addStamp({ ...newText(), text }));
}

// The selected item, copied to the same spot on every other page: initials on each page
// of a contract. On a smaller page it's kept inside the edge.
function copyToEveryPage() {
  const s = state.selected;
  if (s.kind === 'text') stopEditing(s);
  if (!state.stamps.includes(s)) return;  // left empty, it's gone
  const w = s.kind === 'text' ? s.el.offsetWidth : s.w;
  const h = s.kind === 'text' ? s.el.offsetHeight : s.h;
  let n = 0;
  changeItems(() => {
    for (const page of pages()) {
      if (page === s.page) continue;
      const { replaces, first, ...copy } = dataOf(s);
      addStamp(copy, page, { x: Math.max(0, Math.min(s.x, page.offsetWidth - w)), y: Math.max(0, Math.min(s.y, page.offsetHeight - h)) });
      n++;
    }
  });
  select(s);
  toast(n === 1 ? 'Copied to 1 more page.' : `Copied to ${n} more pages.`);
}

// ---------- highlights and notes (PDF) ----------

// Text selected on a PDF page: a button by it turns the selection into a highlight.
function selectedOnPage() {
  const sel = getSelection();
  if (state.kind !== 'pdf' || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const page = range.commonAncestorContainer.parentElement?.closest('.pv-pdf-page')
    || range.startContainer.parentElement?.closest('.pv-pdf-page');
  return page && !page.closest('.pv-other') ? { range, page } : null;
}

function addMark(kind = 'highlight') {
  const at = selectedOnPage();
  $('hl-pop').hidden = true;
  if (!at) return;
  const lines = linesIn(at.range, at.page);
  if (!lines.length) return;
  getSelection().removeAllRanges();
  const color = markColor(kind);
  return addStamp({ kind, rects: lines, note: '', text: at.range.toString(), ...(color && { color }) }, at.page);
}

function addNote() {
  if (state.kind !== 'pdf') return toast('Notes go on PDFs.');
  addStamp({ kind: 'note', note: '' });
  $('note-text').focus();
}

document.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || e.target.closest?.('#hl-pop')) return;
  setTimeout(() => {
    const at = selectedOnPage();
    const pop = $('hl-pop');
    pop.hidden = !at;
    if (!at) return;
    const r = [...getSelection().getRangeAt(0).getClientRects()].at(-1);
    pop.style.left = Math.min(r.right + 6, innerWidth - 170) + 'px';
    pop.style.top = r.bottom + 6 + 'px';
  });
});
document.addEventListener('selectionchange', () => { if (getSelection().isCollapsed) $('hl-pop').hidden = true; });
docEl.addEventListener('pointerdown', (e) => docEl.classList.toggle('selecting', e.button === 0 && Boolean(e.target.closest('.textLayer'))));
for (const end of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(end, () => docEl.classList.remove('selecting'));
for (const b of $('hl-pop').querySelectorAll('button')) b.onclick = () => addMark(b.dataset.mark);
$('note-text').addEventListener('input', () => {
  const s = state.selected;
  if (!s) return;
  changeItems(() => {}, 'note');
  s.note = $('note-text').value;
  s.el.title = s.note;
});

const newText = () => ({ kind: 'text', text: '', ...pdfEdit.text });  // as the last one was

async function addText() {
  if (state.kind === 'pdf' && !(await state.view.locked())) return startPdfEdit('text');
  typeNew(addStamp({ ...newText(), text: 'Text' }));
}
// Typing starts at once in an item that's new, and one left empty was never there.
function typeNew(stamp, spot = null) {
  stamp.entry = itemUndo.at(-1);
  typeInStamp(stamp, spot);
}

// Draws a text stamp to a PNG at 4x so it stays sharp when printed.
function textToPng(stamp) {
  const { w, h, lines } = layoutOf(stamp), k = 4;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(h * k);
  const ctx = c.getContext('2d');
  ctx.scale(k, k);
  ctx.font = `${isItalic(stamp) ? 'italic ' : ''}${isBold(stamp) ? 700 : 400} ${sizeOf(stamp)}px ${cssFonts(fontsOf(stamp))}`;
  ctx.fillStyle = stamp.color;
  for (const l of lines) {
    ctx.direction = l.rtl ? 'rtl' : 'ltr';
    ctx.textAlign = l.rtl ? 'right' : 'left';
    ctx.fillText(l.text, l.rtl ? l.x + l.w : l.x, l.base);
  }
  return { png: c.toDataURL('image/png'), w, h };
}
