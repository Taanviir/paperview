// Placing, moving and editing signatures and text on a page.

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
  // The item bar: size and colour for text, and copying onto every page for any item.
  $('text-bar').hidden = !stamp;
  $('text-only').hidden = !(stamp && stamp.kind === 'text');
  $('note-only').hidden = !(stamp && (stamp.kind === 'highlight' || stamp.kind === 'note'));
  $('btn-every').hidden = pages().length < 2 || !['text', 'image'].includes(stamp?.kind);
  if (stamp && !$('note-only').hidden) $('note-text').value = stamp.note || '';
  if (stamp && stamp.kind === 'text') {
    $('text-size').value = stamp.fontSize;
    $('text-color').value = stamp.color;
    showInk();
  }
}

// The tools to sign and mark up with, over the foot of the page until they're closed.
const marking = () => !$('mark-bar').hidden;
function showMarkBar(on) {
  if (on === marking()) return;
  if (on) stopReading();
  else select(null);
  $('mark-bar').hidden = !on;
  $('btn-mark').setAttribute('aria-pressed', on);
  document.body.classList.toggle('marking', on);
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
  showInk();
  const s = state.selected;
  if (s?.kind !== 'text') return;
  s.color = color;
  s.textEl.style.color = color;
}
const stepSize = (by) => { $('text-size').value = textSize() + by; $('text-size').value = textSize(); $('text-size').dispatchEvent(new Event('input')); };
$('text-smaller').onclick = () => stepSize(-1);
$('text-larger').onclick = () => stepSize(1);

function place(stamp) {
  const el = stamp.el;
  el.style.left = stamp.x + 'px';
  el.style.top = stamp.y + 'px';
  if (stamp.kind === 'image') {
    el.style.width = stamp.w + 'px';
    el.style.height = stamp.h + 'px';
  }
}

// page and at are given when copying an item onto other pages; otherwise it lands in the
// middle of the page in view.
function addStamp(stamp, page = visiblePage(), at = null) {
  const el = document.createElement('div');
  el.className = 'stamp';
  stamp.el = el;
  stamp.page = page;

  if (stamp.kind === 'image') {
    const img = document.createElement('img');
    img.src = stamp.png;
    el.append(img);
  } else if (stamp.kind === 'highlight') {
    // rects are given in page coordinates; the item sits at their top left.
    el.classList.add('hl');
    const x = Math.min(...stamp.rects.map((r) => r.x)), y = Math.min(...stamp.rects.map((r) => r.y));
    for (const r of stamp.rects) {
      el.append(Object.assign(document.createElement('div'), { className: 'hl-rect' }));
      Object.assign(el.lastChild.style, { left: r.x - x + 'px', top: r.y - y + 'px', width: r.w + 'px', height: r.h + 'px' });
    }
    stamp.w = Math.max(...stamp.rects.map((r) => r.x + r.w)) - x;
    stamp.h = Math.max(...stamp.rects.map((r) => r.y + r.h)) - y;
    at = { x, y };
  } else if (stamp.kind === 'note') {
    el.classList.add('note');
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H9l-5 4z"/></svg>';
    stamp.w = stamp.h = 24;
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
  del.innerHTML = icon('close');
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

  el.addEventListener('pointerdown', (e) => (stamp.kind === 'highlight' ? (e.stopPropagation(), select(stamp)) : startDrag(e, stamp)));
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
  updateTools();
  select(stamp);
  return stamp;
}

function removeStamp(stamp) {
  stamp.el.remove();
  state.stamps = state.stamps.filter((s) => s !== stamp);
  updateTools();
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

function typeInStamp(stamp) {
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

const textSize = () => Math.min(72, Math.max(6, Number($('text-size').value) || 12));

// Today's date as a text item, written out so it reads the same everywhere ("17 December 2026").
function addDate() {
  const text = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  addStamp({ kind: 'text', text, fontSize: textSize(), color: $('text-color').value });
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
  for (const page of pages()) {
    if (page === s.page) continue;
    const copy = s.kind === 'text'
      ? { kind: 'text', text: s.text, fontSize: s.fontSize, color: s.color }
      : { kind: 'image', png: s.png, w: s.w, h: s.h };
    addStamp(copy, page, { x: Math.max(0, Math.min(s.x, page.offsetWidth - w)), y: Math.max(0, Math.min(s.y, page.offsetHeight - h)) });
    n++;
  }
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

function addHighlight() {
  const at = selectedOnPage();
  $('hl-pop').hidden = true;
  if (!at) return;
  const lines = linesIn(at.range, at.page);
  if (!lines.length) return;
  getSelection().removeAllRanges();
  addStamp({ kind: 'highlight', rects: lines, note: '', text: at.range.toString() }, at.page);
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
$('hl-mark').onclick = addHighlight;
$('note-text').addEventListener('input', () => {
  const s = state.selected;
  if (!s) return;
  s.note = $('note-text').value;
  s.el.title = s.note;
});

function addText() {
  const stamp = addStamp({ kind: 'text', text: 'Text', fontSize: textSize(), color: $('text-color').value });
  typeInStamp(stamp);
}

$('text-size').addEventListener('input', () => {
  const s = state.selected;
  if (!s || s.kind !== 'text') return;
  s.fontSize = textSize();
  s.textEl.style.fontSize = s.fontSize + 'pt';
});
$('text-size').addEventListener('change', () => ($('text-size').value = textSize()));
$('text-color').addEventListener('input', () => setInk($('text-color').value));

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
