// Zoom, fit and centring.

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 4;
// Fitting stops here, so a short document doesn't turn into poster-size text.
const FIT_LIMIT = { docx: 1.5, pdf: 1.5, pptx: 2 };

// Zooms to z, keeping the content under (x, y) in the viewer where it was. The file is
// scaled, not zoomed with CSS zoom: CSS zoom lays the file out again at every step,
// which rewraps lines and nudges page heights, so the document jiggled while zooming.
function applyZoom(z, x = viewer.clientWidth / 2, y = 0) {
  const old = state.zoom;
  const left = (viewer.scrollLeft + x) / old;
  const top = (viewer.scrollTop + y - centerPad()) / old;
  state.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  if (!sticks()) docEl.style.zoom = '';
  docEl.style.transform = `scale(${state.zoom / (Number(docEl.style.zoom) || 1)})`;
  showZoom();
  centre();
  sizeToScale();
  viewer.scrollLeft = left * state.zoom - x;
  viewer.scrollTop = top * state.zoom + centerPad() - y;
  docEl.classList.toggle('zooming', state.kind === 'sheet');
  state.view?.onZooming?.();
  if (state.kind === 'sheet') holdHeads();
  clearTimeout(zoomedTimer);
  zoomedTimer = setTimeout(() => {
    if (sticks()) settleZoom();
    state.view?.onZoom?.();
  }, state.kind === 'pdf' ? 250 : 150);  // drawing a PDF's pages holds up the next step, so not between two turns of a wheel
}
let zoomedTimer;

function showZoom() {
  const page = webShown() && !editActive();
  const says = Math.round((page ? web.zoom : state.zoom) * 100) + '%';
  $('btn-fit').textContent = says;
}

// What sticks to the edges, a sheet's headings and code's line numbers, sticks in the wrong
// place scaled. So once a zoom ends, those take CSS zoom after all (their text doesn't wrap). Not at each
// step: 5,000 rows take up to a second to lay out. Until then holdHeads puts them where they belong.
const sticks = () => state.kind === 'sheet' || (Boolean(state.view?.code) && !compare);
// A sheet's headings and row numbers, moved to the edges they stick to otherwise. Only the rows in view, as this
// runs at each step.
const held = [];
function holdHeads() {
  const port = viewer.getBoundingClientRect(), z = state.zoom, put = (el, side, px) => { held.push(el); el.style[side] = Math.max(0, px) / z + 'px'; };
  for (const el of held.splice(0)) el.style.top = el.style.left = '';
  for (const head of docEl.querySelectorAll('.pv-sheet > .sheet-head')) {
    const page = head.parentElement, pinned = page.querySelector('.sheet-rows.pinned');
    const h = head.getBoundingClientRect(), p = pinned?.getBoundingClientRect();
    const numbers = h.left < port.left ? [...page.querySelectorAll('.sheet-rows')].filter((b) => { const r = b.getBoundingClientRect(); return b === pinned || (r.bottom > port.top && r.top < port.bottom); }) : [];
    put(head, 'top', port.top - h.top);
    if (pinned) put(pinned, 'top', port.top + h.height - z - p.top);
    if (h.left < port.left) for (const th of [head, ...numbers].flatMap((b) => [...b.querySelectorAll('th:first-child')])) put(th, 'left', port.left - h.left);
  }
}
viewer.addEventListener('scroll', () => { if (docEl.classList.contains('zooming')) holdHeads(); }, { passive: true });
function settleZoom() {
  const height = () => docEl.getBoundingClientRect().height;
  const middle = viewer.clientHeight / 2;
  const at = (viewer.scrollTop + middle) / height();
  docEl.style.zoom = state.zoom;
  docEl.style.transform = '';
  docEl.classList.remove('zooming');
  for (const el of held.splice(0)) el.style.top = el.style.left = '';
  sizeToScale();
  // Row heights round differently, which adds up over thousands of rows.
  if (viewer.scrollTop) viewer.scrollTop = at * height() - middle;
}

// Scaled, #doc spans exactly the viewer's width, so pages centre in it as before.
const fitWidth = () => (docEl.style.width = viewer.clientWidth / state.zoom + 'px');

// The viewer would scroll over #doc's unscaled size, so the box around it takes the
// scaled size and clips the rest. scrollWidth and scrollHeight are rounded to whole
// pixels, and scaling that error up turned the scrollbars on and off while zooming, so
// they count only when the content really is larger than #doc.
const docSize = $('doc-size');
function sizeToScale() {
  // As wide as the viewer by itself, unless the content is wider: a width in pixels is still the
  // last one when the viewer narrows, and a scrollbar would flash along the bottom.
  docSize.style.width = docEl.scrollWidth > docEl.clientWidth + 1 ? Math.floor(docEl.scrollWidth * state.zoom) + 'px' : '';
  const tall = docEl.scrollHeight > docEl.clientHeight + 1;
  docSize.style.height = Math.floor(tall ? docEl.scrollHeight * state.zoom : docEl.getBoundingClientRect().height) + 'px';
}
new ResizeObserver(sizeToScale).observe(docEl);

// A file shorter than the window sits in its middle instead of at the top.
const centerPad = () => (parseFloat(docEl.style.paddingTop) || 0) * state.zoom;
function centre() {
  fitWidth();
  docEl.style.paddingTop = '';
  if (!CAN[state.kind]?.sign) return;  // spreadsheets and text read from the top
  const room = viewer.clientHeight - docEl.getBoundingClientRect().height;
  if (room > 0) docEl.style.paddingTop = room / 2 / state.zoom + 'px';
}

// A single page of paper-like shape fits whole in the window; anything longer fits its
// width. (A Word file without page breaks can come out as one very tall page.)
function fitZoom() {
  const all = pages();
  const both = docEl.querySelector('.pv-compare');
  if (both) return Math.max(MIN_ZOOM, Math.min(1.5, (viewer.clientWidth - 32) / both.scrollWidth));
  if (!all.length || sticks()) return 1;
  const widest = Math.max(...all.map((p) => p.offsetWidth));
  const z = (viewer.clientWidth - 48) / widest;
  if (['text', 'html', 'other'].includes(state.kind)) return Math.max(MIN_ZOOM, Math.min(1, z));
  const limit = Number(all[0].dataset.maxZoom) || FIT_LIMIT[state.kind] || 1;
  if (all.length === 1) return fitOf(all[0].offsetWidth, all[0].offsetHeight, limit);
  return Math.max(MIN_ZOOM, Math.min(limit, z));
}
// The same for a single page of this size, before it's there.
function fitOf(width, height, limit) {
  let z = (viewer.clientWidth - 48) / width;
  if (height <= width * 1.6) z = Math.min(z, (viewer.clientHeight - 64) / height);
  return Math.max(MIN_ZOOM, Math.min(limit, z));
}

function fit() {
  state.fit = true;
  applyZoom(fitZoom());
  viewer.scrollTop = viewer.scrollLeft = 0;
}

function zoomTo(z, x, y) {
  if (state.view?.media) return;  // it fills the window
  state.fit = false;
  applyZoom(z, x, y);
}

// Buttons and keys step by 10%, landing on round numbers.
const zoomBy = (step) => editActive() ? window.api.editDo('zoom', Math.sign(step)) : webShown() ? zoomWeb(web.zoom + step) : zoomTo(Math.round((state.zoom + step) * 10) / 10);

// Ctrl + wheel and touchpad pinches (which arrive as Ctrl + wheel). A pinch sends many
// small deltas and a mouse wheel a few big ones; capping each delta keeps both smooth.
let pinch = null;
function onZoomWheel(e) {
  const r = viewer.getBoundingClientRect();
  const d = Math.max(-12, Math.min(12, e.deltaY));
  if (!pinch) {
    pinch = { factor: 1 };
    requestAnimationFrame(() => {
      zoomTo(state.zoom * pinch.factor, pinch.x, pinch.y);
      pinch = null;
    });
  }
  pinch.factor *= Math.exp(-d / 100);
  pinch.x = e.clientX - r.left;
  pinch.y = e.clientY - r.top;
}

// Hiding the file list or resizing the window refits a file that is still fitted right away:
// it's only scaled then, and drawn sharp again once the size settles.
let refitTimer;
function fitRoom() {
  if (state.path && state.fit && !browsing()) return applyZoom(fitZoom());
  fitWidth();
  sizeToScale();
}
new ResizeObserver(() => {
  fitRoom();
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => {
    if (!state.path) return;
    if (state.fit) return applyZoom(fitZoom());
    centre();
    state.view?.onZoom?.();
  }, 120);
}).observe(viewer);
