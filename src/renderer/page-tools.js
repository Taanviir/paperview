// The Pages view: a PDF's pages as small pictures, to move, turn and delete, and to add those of other
// PDFs to. The open file stays as it is until Save writes a copy, which pdf-pages.js puts together.

const pageTools = {
  on: false,
  files: [],          // the PDFs the pages are of, the open one first: { name, bytes, count, thumb, close }
  pages: [],          // { file, at }, both from 0, for each page there is or was; below, one goes by its place in this list
  order: [],          // the pages left, as they'll come
  turns: [],          // how far each is turned here, in degrees
  undo: [],           // the order, turns, picks and focus before each change
  redo: [],           // the same, before each Undo
  picked: new Set(),
  focus: 0,
  from: 0,            // where picking a range starts
  els: [],            // their pictures
  watch: null,        // draws a picture once it's in view
  stop: null,         // ends the drawing of the pictures and frees them
};
const PAGES_LOCKED = 'This PDF is locked against changes, so its pages can\'t be changed.';
const THUMB = { width: 150, height: 200 };

// Something was done to the open file that a Save would keep.
const notSaved = () => (state.stamps.length > 0 && !state.exported) || pagesChanged() || fieldsChanged();
const saveFirst = () => toast(pagesChanged() ? 'Save or undo the changes to the pages first.'
  : state.stamps.length ? 'Save or remove the items on the open file first.' : 'Save or undo what you filled in first.', 4000);
const ownPages = () => pageTools.files[0]?.count || 0;
const pagesChanged = () => pageTools.order.length !== ownPages() || pageTools.order.some((page, i) => page !== i || pageTools.turns[page]);

async function openPages() {
  if (state.kind !== 'pdf' || showing() !== 'file') return;
  if (notSaved()) return saveFirst();
  const { view } = state;
  if (await view.locked()) return toast(PAGES_LOCKED, 6000);
  if (state.view !== view || showing() !== 'file' || notSaved()) return;
  const at = Math.max(0, pages().indexOf(visiblePage()));
  select(null);
  closeFind();
  Object.assign(pageTools, { on: true, focus: at, from: at });
  document.body.classList.add('paging');
  $('pages-view').hidden = false;
  viewer.inert = true;
  startThumbs();
  const sizes = pages().map((page) => [page.offsetWidth, page.offsetHeight]);
  pageTools.order = addThumbs({ name: baseName(state.path), bytes: state.data, thumb: state.view.thumb, close: () => {} }, sizes);
  pageTools.turns = sizes.map(() => 0);
  drawPages();
  drawComments();
  focusPage(at);
}

function endPages() {
  if (!pageTools.on) return;
  pageTools.stop();
  endDrag();
  for (const file of pageTools.files) file.close();
  Object.assign(pageTools, { on: false, files: [], pages: [], order: [], turns: [], undo: [], redo: [], els: [], watch: null, stop: null });
  pageTools.picked.clear();
  document.body.classList.remove('paging');
  $('pages-view').hidden = true;
  $('pages-grid').replaceChildren();
  viewer.inert = browsing();
  forgetKept();
}

async function closePages() {
  if ((notSaved() && !(await confirmDiscard()))) return;
  endPages();
  updateTools();
  drawComments();
}

const thumbScale = (w, h) => Math.min(THUMB.width / w, THUMB.height / h);

// Each picture is drawn once its page is in view, two at a time, and kept as a small PNG.
function startThumbs() {
  const waiting = new Set(), urls = [];
  let stopped = false, drawing = 0;
  async function next() {
    if (stopped || drawing >= 2 || !waiting.size) return;
    const [el] = waiting;
    waiting.delete(el);
    seen.unobserve(el);
    drawing++;
    try {
      const { file, at } = pageTools.pages[el.dataset.index];
      const blob = await pageTools.files[file].thumb(at, THUMB.width * devicePixelRatio, THUMB.height * devicePixelRatio);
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

  pageTools.watch = (el) => seen.observe(el);
  pageTools.stop = () => {
    stopped = true;
    seen.disconnect();
    urls.forEach((url) => URL.revokeObjectURL(url));
  };
}

// Makes the pictures for the pages of a PDF, and returns the numbers these go by. sizes: [width, height] of each.
function addThumbs(file, sizes) {
  const { files, pages, els } = pageTools, first = pages.length;
  files.push({ ...file, count: sizes.length });
  sizes.forEach(([w, h], at) => {
    const el = document.createElement('div');
    el.className = 'page-thumb';
    el.dataset.index = pages.length;
    if (files.length > 1) el.title = file.name;
    el.setAttribute('role', 'option');
    // The picture has its size before it's drawn, so nothing moves as they come in.
    const k = thumbScale(w, h);
    const img = Object.assign(document.createElement('img'), { alt: '', width: Math.round(w * k), height: Math.round(h * k), draggable: false });
    const frame = document.createElement('div');
    frame.className = 'frame';
    frame.append(img);
    el.append(frame, document.createElement('span'));
    pages.push({ file: files.length - 1, at });
    els.push(el);
    pageTools.watch(el);
  });
  return sizes.map((_size, at) => first + at);
}

// Reads other PDFs, and returns the numbers their pages go by. Nothing if the view was closed meanwhile.
async function addFiles(pdfs) {
  const { stop } = pageTools, added = [];
  if (!stop) return;
  for (const path of pdfs) {
    const name = baseName(path);
    let pdf = null, bytes;
    try {
      // Not readFile, after which this would be the open file.
      bytes = (await busy(window.api.readAhead(path, Infinity)))?.data;
      if (!bytes) throw new Error('It is no longer there.');
      pdf = await busy(readPages(bytes));
    } catch (e) {
      console.warn(e);
      toast(e.name === 'PasswordException' ? `"${name}" needs a password, so its pages can't be added.` : `Could not read "${name}".`, 5000);
      continue;
    }
    // The view was closed meanwhile, or opened anew.
    if (pageTools.stop !== stop) return pdf.close();
    if (pdf.locked) {
      pdf.close();
      toast(`"${name}" is locked against changes, so its pages can't be added.`, 5000);
      continue;
    }
    added.push(...addThumbs({ name, path, bytes, thumb: pdf.thumb, close: pdf.close }, pdf.sizes));
  }
  return added;
}

// Puts all pages of other PDFs in, at a place in the order, else after the picked ones or at the end.
async function addPdfs(paths, place = null) {
  const pdfs = paths.filter((p) => kindOf(p) === 'pdf');
  if (pdfs.length < paths.length) toast('Only PDFs can be added here.', 4000);
  const added = await addFiles(pdfs);
  if (!added?.length) return;
  const { order, picked } = pageTools;
  const last = order.findLastIndex((p) => picked.has(p));
  const at = Math.min(place ?? (last < 0 ? order.length : last + 1), order.length);
  changePages({ order: [...order.slice(0, at), ...added, ...order.slice(at)], picked: new Set(added) }, added[0]);
}

// The pages in their order, turned, with the numbers they'd have once saved, and what the bar offers.
function drawPages() {
  const { order, turns, picked, els } = pageTools, grid = $('pages-grid'), own = ownPages();
  // Put in again only if they moved, as that takes the keyboard from the page that has it.
  if (grid.childElementCount !== order.length || order.some((page, i) => grid.children[i] !== els[page])) grid.replaceChildren(...order.map((page) => els[page]));
  order.forEach((page, i) => {
    const el = els[page], img = el.querySelector('img'), turn = turns[page];
    el.setAttribute('aria-selected', picked.has(page));
    el.lastChild.textContent = i + 1;
    el.setAttribute('aria-label', `Page ${i + 1}` + (turn ? `, turned ${turn} degrees` : ''));
    // The short way round, so on from 270 degrees rather than all the way back.
    el.turn = (el.turn || 0) + ((((turn || 0) - (el.turn || 0)) % 360) + 540) % 360 - 180;
    img.style.transform = el.turn || img.style.transform ? `rotate(${el.turn}deg) scale(${turn % 180 ? thumbScale(img.height, img.width) : 1})` : '';
  });
  const count = (n) => (n === 1 ? '1 page' : `${n} pages`), extra = order.filter((p) => p >= own).length, gone = own - order.length + extra;
  $('pages-says').textContent = picked.size ? `${count(picked.size)} selected` : count(order.length) + (extra ? `, ${extra} added` : '') + (gone ? `, ${gone} deleted` : '');
  for (const id of ['pages-left', 'pages-right', 'pages-delete', 'pages-extract']) $(id).disabled = !picked.size;
  $('pages-undo').disabled = !pageTools.undo.length;
  $('pages-redo').disabled = !pageTools.redo.length;
  updateTools();
}

// The pages go from where they are now to where they are once this is called, and new ones come in.
function pagesGlide() {
  if (calm()) return () => {};
  const { order, els } = pageTools, port = $('pages-grid').getBoundingClientRect();
  const seen = (r) => r.bottom > port.top && r.top < port.bottom;
  const was = new Map(order.map((p) => [p, els[p].getBoundingClientRect()]));
  return () => {
    if (els !== pageTools.els) return;
    const moves = pageTools.order.map((p) => [els[p], was.get(p), els[p].getBoundingClientRect(), pageTools.picked.has(p) ? 1 : 0]).filter(([, a, b]) => seen(b) || (a && seen(a)));
    for (const [el, a, b, zIndex] of moves) {  // the picked ones over the others
      el.getAnimations().forEach((m) => m.id === 'glide' && m.cancel());
      const to = a && seen(a) ? el.getBoundingClientRect() : b, x = a ? a.left - to.left : 0, y = a ? a.top - to.top : 0;
      if (a && !x && !y) continue;
      // One from far out of view only shows up: flying through the others, it would say nothing.
      const from = a && Math.abs(y) < port.height ? { transform: `translate(${x}px, ${y}px)` } : { opacity: 0, transform: 'scale(0.96)' };
      el.animate([{ ...from, zIndex }, { opacity: 1, transform: 'none', zIndex }], { id: 'glide', duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
  };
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

function keepPages(list) {
  const { order, turns, picked, focus, from } = pageTools;
  list.push({ order, turns, picked: [...picked], focus, from });
}

// Makes a change to the pages, which Undo takes back whole.
function changePages(change, focus) {
  const glide = pagesGlide();
  keepPages(pageTools.undo);
  Object.assign(pageTools, change, { redo: [] });
  if (focus !== undefined) pageTools.from = focus;
  drawPages();
  focusPage(focus ?? pageTools.focus);
  glide();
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
  const now = [...turns];
  for (const p of picked) now[p] = ((now[p] || 0) + by + 360) % 360;
  changePages({ turns: now });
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

function stepPages(from, to) {
  const was = from.pop();
  if (!was) return;
  const glide = pagesGlide();
  keepPages(to);
  Object.assign(pageTools, was, { picked: new Set(was.picked) });
  drawPages();
  focusPage(was.focus);
  glide();
}
const undoPages = () => stepPages(pageTools.undo, pageTools.redo);
const redoPages = () => stepPages(pageTools.redo, pageTools.undo);

// ---------- dragging ----------

// A press on a page becomes a drag once the mouse has moved a little. A line shows where the pages
// would go, and near the top or bottom the view scrolls.
let pageDrag = null;
function endDrag() {
  if (!pageDrag) return;
  cancelAnimationFrame(pageDrag.frame);
  pageDrag = null;
  $('pages-grid').classList.remove('dragging');
  for (const el of pageTools.els) el.classList.remove('dragged');
  markPlace(null);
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

// The line at a place in the order, with the mouse at height y.
function markPlace(place, y) {
  const { order, els } = pageTools;
  for (const el of els) el.classList.remove('drop-before', 'drop-after');
  if (place === null) return;
  // At the end of a row the line is beside its last page, not in the next row.
  const before = els[order[place]], after = els[order[place - 1]];
  const beside = !before || (after && before.offsetTop !== after.offsetTop && y < before.getBoundingClientRect().top);
  beside ? after.classList.add('drop-after') : before.classList.add('drop-before');
}

function showDrop() {
  pageDrag.place = placeAt(pageDrag.x, pageDrag.y);
  markPlace(pageDrag.place, pageDrag.y);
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
    for (const el of pageTools.els) for (const m of el.getAnimations()) if (m.id === 'glide') m.finish();  // where they'd go is told from where they are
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

// PDFs dragged over from File Explorer or the sidebar go where the line is.
$('pages-view').addEventListener('dragover', (e) => { if (dragsFiles(e)) markPlace(placeAt(e.clientX, e.clientY), e.clientY); });
$('pages-view').addEventListener('dragleave', (e) => { if (!$('pages-view').contains(e.relatedTarget)) markPlace(null); });
// Returns true if the files were dropped on this view.
function dropOnPages(e, paths) {
  markPlace(null);
  if (!$('pages-view').contains(e.target)) return false;
  addPdfs(paths, placeAt(e.clientX, e.clientY));
  return true;
}

// ---------- saving, and keys ----------

// Asks for a name and writes these pages there. Returns the path, or nothing if that didn't happen.
async function writePages(order, what, more) {
  const { files, pages, turns } = pageTools, { path, rotation } = state;
  // The open file can be turned as a whole too.
  const list = order.map((p) => ({ ...pages[p], turn: (turns[p] || 0) + (pages[p].file ? 0 : rotation) }));
  const target = await askWhere(`${withoutExt(path)} (${what}).pdf`, 'pdf');
  if (!target) return;
  try {
    await writeCopy(async () => {
      const lib = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
      const doc = await PdfPages.buildPdf(lib, files.map((file) => file.bytes), list, more);
      await window.api.writeFile(target, await doc.save());
    });
    return target;
  } catch (e) {
    console.error(e);
    toast(isLocked(e) ? PAGES_LOCKED : 'Saving failed: ' + plainError(e), 6000);
  }
}

async function savePages({ leaving } = {}) {
  if (!pagesChanged() && !state.rotation) return toast('Nothing to save yet. Move, turn, add or delete a page first.');
  const { path } = state;
  const target = await writePages(pageTools.order, 'edited');
  if (!target) return;
  if (state.path === path) {
    endPages();
    if (!leaving) await openPath(target, false, 0);  // the turn is saved in the file now
  }
  saySaved(target);
}

// The picked pages as a PDF of their own, without the files attached to the whole. Nothing changes here.
async function extractPages() {
  const { order, picked } = pageTools;
  const at = order.map((_p, i) => i).filter((i) => picked.has(order[i]));
  const [a, b] = [at[0] + 1, at.at(-1) + 1];
  const target = await writePages(at.map((i) => order[i]), a === b ? `page ${a}` : b - a === at.length - 1 ? `pages ${a}-${b}` : 'pages', { attachments: false });
  if (target) saySaved(target);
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
  else if (mod && k === (e.shiftKey ? 'z' : 'y')) redoPages();
  else if (mod && k === 'r') turnPicked(e.shiftKey ? -90 : 90);
  else if (mod && !e.shiftKey && k === 's') savePages();
  else if (mod) return !(/^(o|b|w|,)$/.test(k) || (e.shiftKey ? /^n$/ : /^g$/).test(k));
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
$('pages-redo').onclick = redoPages;
$('pages-close').onclick = closePages;
$('pages-add').onclick = () => window.api.showPicker(state.path, 'pages');
$('pages-extract').onclick = extractPages;
window.api.onAddPdf((path) => addPdfs([path]));
