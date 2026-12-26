// The Pages view: a PDF's pages as small pictures, to move, turn and delete. The open file stays as
// it is until Save writes a copy, which pdf-pages.js puts together.

const pageTools = {
  on: false,
  order: [],          // the pages left, as they'll come; here and below, a page goes by its place in the file, from 0
  turns: [],          // how far each is turned here, in degrees
  undo: [],           // the order, turns and picks before each change
  picked: new Set(),
  focus: 0,
  from: 0,            // where picking a range starts
  els: [],
  stop: null,         // ends the drawing of the pictures and frees them
};
const THUMB = { width: 150, height: 200 };

// Something was done to the open file that a Save would keep.
const notSaved = () => state.stamps.length > 0 || pagesChanged();
const pagesChanged = () => pageTools.order.length < pageTools.els.length || pageTools.order.some((page, i) => page !== i) || pageTools.turns.some((turn) => turn);

function openPages() {
  if (state.kind !== 'pdf' || showing() !== 'file') return;
  if (state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  const at = Math.max(0, pages().indexOf(visiblePage()));
  select(null);
  closeFind();
  Object.assign(pageTools, { on: true, focus: at, from: at, order: pages().map((_p, i) => i), turns: pages().map(() => 0) });
  document.body.classList.add('paging');
  $('pages-view').hidden = false;
  viewer.inert = true;
  drawThumbs();
  drawPages();
  drawComments();
  focusPage(at);
}

function endPages() {
  if (!pageTools.on) return;
  pageTools.stop();
  endDrag();
  Object.assign(pageTools, { on: false, order: [], turns: [], undo: [], els: [], stop: null });
  pageTools.picked.clear();
  document.body.classList.remove('paging');
  $('pages-view').hidden = true;
  $('pages-grid').replaceChildren();
  viewer.inert = browsing();
}

function closePages() {
  if (!confirmDiscard()) return;
  endPages();
  updateTools();
  drawComments();
}

const thumbScale = (w, h) => Math.min(THUMB.width / w, THUMB.height / h);

// Each picture is drawn once its page is in view, two at a time, and kept as a small PNG.
function drawThumbs() {
  const { view } = state;
  const waiting = new Set(), urls = [];
  let stopped = false, drawing = 0;
  async function next() {
    if (stopped || drawing >= 2 || !waiting.size) return;
    const [el] = waiting;
    waiting.delete(el);
    seen.unobserve(el);
    drawing++;
    try {
      const blob = await view.thumb(pageTools.els.indexOf(el), THUMB.width * devicePixelRatio, THUMB.height * devicePixelRatio);
      if (stopped) return;
      urls.push(URL.createObjectURL(blob));
      el.querySelector('img').src = urls.at(-1);
    } catch (e) {
      if (!stopped) console.error(e);
    } finally {
      drawing--;
      next();
    }
  }
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? waiting.add(e.target) : waiting.delete(e.target);
    next();
    next();
  }, { root: $('pages-grid'), rootMargin: '300px 0px' });

  pageTools.els = pages().map((page, i) => {
    const el = document.createElement('div');
    el.className = 'page-thumb';
    el.dataset.index = i;
    el.setAttribute('role', 'option');
    // The picture has its size before it's drawn, so nothing moves as they come in.
    const k = thumbScale(page.offsetWidth, page.offsetHeight);
    const img = Object.assign(document.createElement('img'), { alt: '', width: Math.round(page.offsetWidth * k), height: Math.round(page.offsetHeight * k), draggable: false });
    const frame = document.createElement('div');
    frame.className = 'frame';
    frame.append(img);
    el.append(frame, document.createElement('span'));
    return el;
  });
  $('pages-grid').replaceChildren(...pageTools.els);
  pageTools.els.forEach((el) => seen.observe(el));
  pageTools.stop = () => {
    stopped = true;
    seen.disconnect();
    urls.forEach((url) => URL.revokeObjectURL(url));
  };
}

// The pages in their order, turned, with the numbers they'd have once saved, and what the bar offers.
function drawPages() {
  const { order, turns, picked, els } = pageTools, grid = $('pages-grid');
  // Put in again only if they moved, as that takes the keyboard from the page that has it.
  if (grid.childElementCount !== order.length || order.some((page, i) => grid.children[i] !== els[page])) grid.replaceChildren(...order.map((page) => els[page]));
  order.forEach((page, i) => {
    const el = els[page], img = el.querySelector('img'), turn = turns[page];
    el.tabIndex = page === pageTools.focus ? 0 : -1;
    el.setAttribute('aria-selected', picked.has(page));
    el.lastChild.textContent = i + 1;
    el.setAttribute('aria-label', `Page ${i + 1}` + (turn ? `, turned ${turn} degrees` : ''));
    img.style.transform = turn ? `rotate(${turn}deg) scale(${turn % 180 ? thumbScale(img.height, img.width) : 1})` : '';
  });
  const count = (n) => (n === 1 ? '1 page' : `${n} pages`), gone = els.length - order.length;
  $('pages-says').textContent = picked.size ? `${count(picked.size)} selected` : count(order.length) + (gone ? `, ${gone} deleted` : '');
  for (const id of ['pages-left', 'pages-right', 'pages-delete']) $(id).disabled = !picked.size;
  $('pages-undo').disabled = !pageTools.undo.length;
  updateTools();
}

function focusPage(i) {
  pageTools.focus = i;
  pageTools.els.forEach((el, j) => (el.tabIndex = j === i ? 0 : -1));
  pageTools.els[i]?.focus();
}

// how: 'only' this one, 'toggle' it, or everything up 'to' it from where the last pick was.
function pickPage(i, how) {
  const { picked } = pageTools;
  if (how === 'toggle') picked.has(i) ? picked.delete(i) : picked.add(i);
  else {
    const { order } = pageTools, to = order.indexOf(i), from = how === 'to' ? order.indexOf(pageTools.from) : to;
    picked.clear();
    for (const p of order.slice(Math.min(from, to), Math.max(from, to) + 1)) picked.add(p);
  }
  if (how !== 'to') pageTools.from = i;
  focusPage(i);
  drawPages();
}

function pickAllPages(all) {
  pageTools.picked = new Set(all ? pageTools.order : []);
  drawPages();
}

// Makes a change to the pages, which Undo takes back whole.
function changePages(change, focus) {
  const { order, turns, picked } = pageTools;
  pageTools.undo.push({ order, turns, picked: [...picked] });
  Object.assign(pageTools, change);
  if (focus !== undefined) pageTools.from = focus;
  drawPages();
  focusPage(focus ?? pageTools.focus);
}

function deletePages() {
  const { picked, order } = pageTools;
  if (!picked.size) return;
  if (picked.size === order.length) return toast('A PDF needs at least one page.');
  const last = order.findLastIndex((p) => picked.has(p));
  const left = order.filter((p) => !picked.has(p));
  changePages({ order: left, picked: new Set() }, order[last + 1] ?? left.at(-1));
}

function turnPicked(by) {
  const { picked, turns } = pageTools;
  if (!picked.size) return toast('Select the pages to turn first.');
  changePages({ turns: turns.map((turn, p) => (picked.has(p) ? (turn + by + 360) % 360 : turn)) });
}

// Moves the picked pages, together, to after so many of the others.
function movePicked(after) {
  const { picked, order } = pageTools;
  const rest = order.filter((p) => !picked.has(p)), moved = order.filter((p) => picked.has(p));
  const at = Math.max(0, Math.min(rest.length, after));
  const now = [...rest.slice(0, at), ...moved, ...rest.slice(at)];
  if (now.some((p, i) => p !== order[i])) changePages({ order: now }, moved[0]);
}
// How many pages that aren't picked come before a place in the order.
const othersBefore = (place) => pageTools.order.slice(0, place).filter((p) => !pageTools.picked.has(p)).length;

function undoPages() {
  const was = pageTools.undo.pop();
  if (!was) return;
  Object.assign(pageTools, was, { picked: new Set(was.picked) });
  if (was.picked.length) pageTools.from = pageTools.order.find((p) => pageTools.picked.has(p));
  drawPages();
  focusPage(was.picked.length ? pageTools.from : pageTools.focus);
}

// ---------- dragging ----------

// A press on a page becomes a drag once the mouse has moved a little. A line shows where the pages
// would go, and near the top or bottom the view scrolls.
let pageDrag = null;  // { page, x, y, moving, place }
function endDrag() {
  if (!pageDrag) return;
  cancelAnimationFrame(pageDrag.frame);
  pageDrag = null;
  $('pages-grid').classList.remove('dragging');
  for (const el of pageTools.els) el.classList.remove('dragged', 'drop-before', 'drop-after');
}

// The place in the order nearest to the mouse: in the row it's on, by the middle of each page.
function placeAt(x, y) {
  const boxes = pageTools.order.map((p) => pageTools.els[p].getBoundingClientRect());
  const off = (r) => Math.max(r.top - y, y - r.bottom, 0);
  const near = Math.min(...boxes.map(off));
  const row = boxes.map((r, i) => i).filter((i) => off(boxes[i]) === near);
  const next = row.find((i) => x < boxes[i].left + boxes[i].width / 2);
  return next ?? row.at(-1) + 1;
}

function showDrop() {
  const { order, els } = pageTools, drag = pageDrag;
  drag.place = placeAt(drag.x, drag.y);
  for (const el of els) el.classList.remove('drop-before', 'drop-after');
  // At the end of a row the line is beside its last page, not in the next row.
  const before = els[order[drag.place]], after = els[order[drag.place - 1]];
  const beside = !before || (after && before.offsetTop !== after.offsetTop && drag.y < before.getBoundingClientRect().top);
  beside ? after.classList.add('drop-after') : before.classList.add('drop-before');
}

function scrollDrag() {
  if (!pageDrag) return;
  const r = $('pages-grid').getBoundingClientRect(), edge = 50;
  const by = Math.min(0, pageDrag.y - r.top - edge) + Math.max(0, pageDrag.y - r.bottom + edge);
  if (by) {
    $('pages-grid').scrollTop += Math.max(-18, Math.min(18, by / 3));
    showDrop();
  }
  pageDrag.frame = requestAnimationFrame(scrollDrag);
}

let dragEnded = false;  // the click that comes with letting go isn't one
$('pages-grid').addEventListener('pointerdown', (e) => {
  dragEnded = false;
  const el = e.target.closest('.page-thumb');
  if (!el || e.button !== 0 || e.pointerType === 'touch' || e.ctrlKey || e.metaKey || e.shiftKey) return;
  pageDrag = { page: Number(el.dataset.index), id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moving: false };
});
$('pages-grid').addEventListener('pointermove', (e) => {
  const drag = pageDrag;
  if (!drag) return;
  if (!e.buttons) return endDrag();  // let go outside the window
  Object.assign(drag, { x: e.clientX, y: e.clientY });
  if (!drag.moving) {
    if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
    drag.moving = true;
    if (!pageTools.picked.has(drag.page)) pickPage(drag.page, 'only');
    $('pages-grid').setPointerCapture(drag.id);
    $('pages-grid').classList.add('dragging');
    for (const p of pageTools.picked) pageTools.els[p].classList.add('dragged');
    scrollDrag();
  }
  showDrop();
});
$('pages-grid').addEventListener('pointerup', () => {
  const drag = pageDrag;
  endDrag();
  if (!drag?.moving) return;
  dragEnded = true;
  movePicked(othersBefore(drag.place));
});
$('pages-grid').addEventListener('pointercancel', endDrag);

// ---------- saving, and keys ----------

async function savePages() {
  const { path, data, rotation } = state, { order } = pageTools;
  if (!pagesChanged()) return toast('Nothing to save yet. Move, turn or delete a page first.');
  const turns = pageTools.turns.map((turn) => turn + rotation);  // on top of the turn of the whole file
  const target = await window.api.saveDialog(withoutExt(path) + ' (edited).pdf', 'pdf');
  if (!target) return;
  try {
    await busy((async () => {
      const lib = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
      const doc = await lib.PDFDocument.load(data, { updateMetadata: false });
      PdfPages.arrangePages(lib, doc, order, turns);
      await window.api.writeFile(target, await doc.save());
    })());
  } catch (e) {
    console.error(e);
    return toast(isLocked(e) ? 'This PDF is locked against changes, so its pages can\'t be changed.' : 'Saving failed: ' + e.message, 6000);
  }
  if (state.path !== path) return toast('Saved ' + baseName(target));
  endPages();
  await openPath(target, false, 0);  // the turn is saved in the file now
  toast('Saved ' + baseName(target));
}

// Keys in the Pages view. Returns true when it used the key, or when the key acts on the
// document under it, which is out of sight.
function onPagesKey(e, mod, k) {
  if (showing() !== 'pages') return false;
  const left = pageTools.order, at = left.indexOf(pageTools.focus);
  const inGrid = $('pages-grid').contains(document.activeElement);
  const step = (to) => {
    const i = left[Math.max(0, Math.min(left.length - 1, to))];
    pickPage(i, e.shiftKey ? 'to' : 'only');
  };
  const across = () => {
    const top = pageTools.els[left[0]].offsetTop;
    const n = left.findIndex((i) => pageTools.els[i].offsetTop !== top);
    return n < 0 ? left.length : n;
  };
  const arrow = { ArrowLeft: () => -1, ArrowRight: () => 1, ArrowUp: () => -across(), ArrowDown: across }[e.key];
  if (e.key === 'Escape') pageDrag?.moving ? (endDrag(), dragEnded = true) : pageTools.picked.size ? pickAllPages(false) : closePages();
  else if (mod && !e.shiftKey && k === 'a') pickAllPages(true);
  else if (mod && !e.shiftKey && k === 'z') undoPages();
  else if (mod && k === 'r') turnPicked(e.shiftKey ? -90 : 90);
  else if (mod && !e.shiftKey && k === 's') savePages();
  else if (mod) return !(/^(o|b|w|tab|,|\/)$/.test(k) || (e.shiftKey ? /^[fn]$/.test(k) : /^[gp]$/.test(k)));
  else if (e.altKey && inGrid && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    if (!pageTools.picked.size) pickPage(pageTools.focus, 'only');
    movePicked(othersBefore(left.findIndex((p) => pageTools.picked.has(p))) + (e.key === 'ArrowLeft' ? -1 : 1));
  }
  else if (e.altKey) return false;
  else if (e.key === 'Delete' || e.key === 'Backspace') deletePages();
  else if (inGrid && arrow) step(at + arrow());
  else if (inGrid && e.key === 'Home') step(0);
  else if (inGrid && e.key === 'End') step(left.length - 1);
  else if (inGrid && e.key === ' ') pickPage(pageTools.focus, 'toggle');
  else return !['F1', 'F5', 'F11', 'Tab', 'Enter', ' '].includes(e.key) || e.shiftKey && e.key === 'F5';
  e.preventDefault();
  return true;
}

$('pages-grid').addEventListener('click', (e) => {
  if (dragEnded) return void (dragEnded = false);
  const el = e.target.closest('.page-thumb');
  if (!el) return pickAllPages(false);
  pickPage(Number(el.dataset.index), e.shiftKey ? 'to' : e.ctrlKey || e.metaKey ? 'toggle' : 'only');
});
$('btn-pages').onclick = openPages;
$('pages-left').onclick = () => turnPicked(-90);
$('pages-right').onclick = () => turnPicked(90);
$('pages-delete').onclick = deletePages;
$('pages-undo').onclick = undoPages;
$('pages-close').onclick = closePages;
