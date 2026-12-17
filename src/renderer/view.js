// Zoom, fit and centring.

// ---------- zoom ----------

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 4;
// Fitting stops here, so a short document doesn't turn into poster-size text.
const FIT_LIMIT = { docx: 1.5, pdf: 1.5, pptx: 2 };

// Zooms to z, keeping the content under (x, y) in the viewer where it was.
function applyZoom(z = state.zoom, x = viewer.clientWidth / 2, y = 0) {
  const old = state.zoom;
  const left = (viewer.scrollLeft + x) / old;
  const top = (viewer.scrollTop + y - centerPad()) / old;
  state.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  docEl.style.zoom = state.zoom;
  $('btn-fit').textContent = Math.round(state.zoom * 100) + '%';
  $('btn-fit').classList.toggle('fitted', state.fit);
  centre();
  viewer.scrollLeft = left * state.zoom - x;
  viewer.scrollTop = top * state.zoom + centerPad() - y;
  clearTimeout(zoomedTimer);
  zoomedTimer = setTimeout(() => state.view?.onZoom?.(), 150);
}
let zoomedTimer;

// A file shorter than the window sits in its middle instead of at the top.
const centerPad = () => (parseFloat(docEl.style.paddingTop) || 0) * state.zoom;
function centre() {
  docEl.style.paddingTop = '';
  if (!CAN[state.kind]?.sign) return;  // spreadsheets and text read from the top
  const room = viewer.clientHeight - docEl.getBoundingClientRect().height;
  if (room > 0) docEl.style.paddingTop = room / 2 / state.zoom + 'px';
}

// A single page of paper-like shape fits whole in the window; anything longer fits its
// width. (A Word file without page breaks can come out as one very tall page.)
function fitZoom() {
  const all = pages();
  if (!all.length || state.kind === 'sheet') return 1;
  const widest = Math.max(...all.map((p) => p.offsetWidth));
  let z = (viewer.clientWidth - 48) / widest;
  if (state.kind === 'text') return Math.max(MIN_ZOOM, Math.min(1, z));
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
  viewer.scrollTop = 0;
}

function zoomTo(z, x, y) {
  state.fit = false;
  applyZoom(z, x, y);
}

// Buttons and keys step by 10%, landing on round numbers.
const zoomBy = (step) => zoomTo(Math.round((state.zoom + step) * 10) / 10);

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

// Hiding the file list or resizing the window refits a file that is still fitted, once
// the size settles: refitting a long document every frame of the slide would stutter.
let refitTimer;
new ResizeObserver(() => {
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => {
    if (!state.path) return;
    if (state.fit) applyZoom(fitZoom());
    else centre();
  }, 120);
}).observe(viewer);
