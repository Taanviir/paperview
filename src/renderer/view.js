// Zoom, fit and centring.

// ---------- zoom ----------

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 4;
// Fitting stops here, so a short document doesn't turn into poster-size text.
const FIT_LIMIT = { docx: 1.5, pdf: 1.5, pptx: 2 };

// Zooms to z, keeping the content under (x, y) in the viewer where it was. The file is
// scaled, not zoomed with CSS zoom: CSS zoom lays the file out again at every step,
// which rewraps lines and nudges page heights, so the document jiggled while zooming.
function applyZoom(z = state.zoom, x = viewer.clientWidth / 2, y = 0) {
  const old = state.zoom;
  const left = (viewer.scrollLeft + x) / old;
  const top = (viewer.scrollTop + y - centerPad()) / old;
  state.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  if (state.kind !== 'sheet') docEl.style.zoom = '';
  docEl.style.transform = `scale(${state.zoom / (Number(docEl.style.zoom) || 1)})`;
  showZoom();
  centre();
  sizeToScale();
  viewer.scrollLeft = left * state.zoom - x;
  viewer.scrollTop = top * state.zoom + centerPad() - y;
  docEl.classList.toggle('zooming', state.kind === 'sheet' && viewer.scrollTop + viewer.scrollLeft > 0);
  clearTimeout(zoomedTimer);
  zoomedTimer = setTimeout(() => {
    if (state.kind === 'sheet') settleSheet();
    state.view?.onZoom?.();
  }, 150);
}
let zoomedTimer;

function showZoom() {
  const page = webShown() && !editActive();
  const says = Math.round((page ? web.zoom : state.zoom) * 100) + '%';
  if (says !== $('btn-fit').textContent) flashSpot();
  $('btn-fit').textContent = says;
}

// The page and the zoom show in the corner while they change, then fade.
let spotTimer;
function flashSpot() {
  $('spot').classList.add('on');
  clearTimeout(spotTimer);
  spotTimer = setTimeout(() => $('spot').classList.remove('on'), 1500);
}

// A sheet's header cells stick to the edges, and scaled they stick in the wrong place. So
// once a zoom ends, a sheet takes CSS zoom after all (its cells don't wrap). Not at each
// step: 5,000 rows take up to a second to lay out. Until then the headers are hidden.
function settleSheet() {
  const height = () => docEl.getBoundingClientRect().height;
  const middle = viewer.clientHeight / 2;
  const at = (viewer.scrollTop + middle) / height();
  docEl.style.zoom = state.zoom;
  docEl.style.transform = '';
  docEl.classList.remove('zooming');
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
  if (!all.length || state.kind === 'sheet') return 1;
  const widest = Math.max(...all.map((p) => p.offsetWidth));
  let z = (viewer.clientWidth - 48) / widest;
  if (['text', 'html', 'other'].includes(state.kind)) return Math.max(MIN_ZOOM, Math.min(1, z));
  const [only] = all;
  if (all.length === 1 && only.offsetHeight <= only.offsetWidth * 1.6) {
    z = Math.min(z, (viewer.clientHeight - 64) / only.offsetHeight);
  }
  const limit = Number(all[0].dataset.maxZoom) || FIT_LIMIT[state.kind] || 1;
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

// Hiding the file list or resizing the window refits a file that is still fitted, along the
// way: it's only scaled then, and drawn sharp again once the size settles.
let refitTimer;
new ResizeObserver(() => {
  if (state.path && state.fit && !browsing()) applyZoom(fitZoom());
  else {
    fitWidth();
    sizeToScale();
  }
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => {
    if (!state.path) return;
    if (state.fit) return applyZoom(fitZoom());
    centre();
    state.view?.onZoom?.();
  }, 120);
}).observe(viewer);
