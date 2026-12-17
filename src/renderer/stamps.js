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
  $('btn-every').hidden = pages().length < 2;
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
  stamp.x = at ? at.x : Math.round(page.offsetWidth / 2 - w / 2);
  stamp.y = at ? at.y : Math.round(((visTop + visBottom) / 2 - r.top) / scale - h / 2);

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

// Today's date as a text item, written out so it reads the same everywhere ("17 December 2026").
function addDate() {
  const text = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const stamp = addStamp({ kind: 'text', text, fontSize: Number($('text-size').value) || 12, color: $('text-color').value });
  stopEditing(stamp);
  select(stamp);
}

// The selected item, copied to the same spot on every other page: initials on each page
// of a contract. On a smaller page it's kept inside the edge.
function copyToEveryPage() {
  const s = state.selected;
  if (!s) return;
  if (s.kind === 'text') stopEditing(s);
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
