// The Pages view: a PDF's pages as small pictures, to pick some and delete them. The open file
// stays as it is until Save writes a copy; pdf-pages.js takes the pages out.

const pageTools = {
  on: false,
  gone: new Set(),    // the pages deleted, not saved yet; all of these count from 0, in the file's own order
  undo: [],           // what each Delete took, to put back
  picked: new Set(),
  focus: 0,
  from: 0,            // where picking a range starts
  els: [],
  stop: null,         // ends the drawing of the pictures and frees them
};
const THUMB = { width: 150, height: 200 };

// Something was done to the open file that a Save would keep.
const notSaved = () => state.stamps.length > 0 || pageTools.gone.size > 0;
const pagesLeft = () => pageTools.els.map((_el, i) => i).filter((i) => !pageTools.gone.has(i));

function openPages() {
  if (state.kind !== 'pdf' || showing() !== 'file') return;
  if (state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  const at = Math.max(0, pages().indexOf(visiblePage()));
  select(null);
  closeFind();
  Object.assign(pageTools, { on: true, focus: at, from: at });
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
  Object.assign(pageTools, { on: false, undo: [], els: [], stop: null });
  pageTools.gone.clear();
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
    const k = Math.min(THUMB.width / page.offsetWidth, THUMB.height / page.offsetHeight);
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

// Which pages show, their numbers as they'd be once saved, and what the bar offers.
function drawPages() {
  const left = pagesLeft(), { picked, gone, els } = pageTools;
  els.forEach((el, i) => {
    el.hidden = gone.has(i);
    el.tabIndex = i === pageTools.focus ? 0 : -1;
    el.setAttribute('aria-selected', picked.has(i));
  });
  left.forEach((i, at) => {
    els[i].lastChild.textContent = at + 1;
    els[i].setAttribute('aria-label', `Page ${at + 1}`);
  });
  const count = (n) => (n === 1 ? '1 page' : `${n} pages`);
  $('pages-says').textContent = picked.size ? `${count(picked.size)} selected` : count(left.length) + (gone.size ? `, ${gone.size} deleted` : '');
  $('pages-delete').disabled = !picked.size;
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
    const [a, b] = how === 'to' ? [pageTools.from, i].sort((x, y) => x - y) : [i, i];
    picked.clear();
    for (const p of pagesLeft()) if (p >= a && p <= b) picked.add(p);
  }
  if (how !== 'to') pageTools.from = i;
  focusPage(i);
  drawPages();
}

function pickAllPages(all) {
  pageTools.picked = new Set(all ? pagesLeft() : []);
  drawPages();
}

function deletePages() {
  const { picked, gone } = pageTools;
  if (!picked.size) return;
  const left = pagesLeft();
  if (picked.size === left.length) return toast('A PDF needs at least one page.');
  const after = left.filter((i) => !picked.has(i));
  const next = after.find((i) => i > Math.max(...picked)) ?? after.at(-1);
  for (const i of picked) gone.add(i);
  pageTools.undo.push([...picked]);
  picked.clear();
  pageTools.from = next;
  drawPages();
  focusPage(next);
}

function undoPages() {
  const back = pageTools.undo.pop();
  if (!back) return;
  for (const i of back) pageTools.gone.delete(i);
  pageTools.picked = new Set(back);
  pageTools.from = Math.min(...back);
  drawPages();
  focusPage(pageTools.from);
}

async function savePages() {
  const { path, data, rotation } = state, gone = [...pageTools.gone];
  if (!gone.length) return toast('Nothing to save yet. Delete a page first.');
  const target = await window.api.saveDialog(withoutExt(path) + ' (edited).pdf', 'pdf');
  if (!target) return;
  try {
    await busy((async () => {
      const lib = await import(NODE_MODULES + 'pdf-lib/dist/pdf-lib.esm.min.js');
      const doc = await lib.PDFDocument.load(data, { updateMetadata: false });
      PdfPages.removePages(lib, doc, gone);
      turnPages(lib, doc, rotation);
      await window.api.writeFile(target, await doc.save());
    })());
  } catch (e) {
    console.error(e);
    return toast(isLocked(e) ? 'This PDF is locked against changes, so its pages can\'t be deleted.' : 'Saving failed: ' + e.message, 6000);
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
  const left = pagesLeft(), at = left.indexOf(pageTools.focus);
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
  if (e.key === 'Escape') pageTools.picked.size ? pickAllPages(false) : closePages();
  else if (mod && !e.shiftKey && k === 'a') pickAllPages(true);
  else if (mod && !e.shiftKey && k === 'z') undoPages();
  else if (mod && !e.shiftKey && k === 's') savePages();
  else if (mod) return !(/^(o|b|w|tab|,|\/)$/.test(k) || (e.shiftKey ? /^[fn]$/.test(k) : /^[gp]$/.test(k)));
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
  const el = e.target.closest('.page-thumb');
  if (!el) return pickAllPages(false);
  pickPage(Number(el.dataset.index), e.shiftKey ? 'to' : e.ctrlKey || e.metaKey ? 'toggle' : 'only');
});
$('btn-pages').onclick = openPages;
$('pages-delete').onclick = deletePages;
$('pages-undo').onclick = undoPages;
$('pages-close').onclick = closePages;
