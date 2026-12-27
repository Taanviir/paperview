// A second file beside the open one, to see both at once. It's a page of its own, laid over the slot here
// (src/look/beside.js), so that each scrolls and zooms by itself and any two kinds go together.

const beside = { path: null, visible: false };

async function openBeside(path) {
  if (!path) return;
  // Two files need the room more than the list does.
  if (innerWidth - $('sidebar').offsetWidth < 760) setSidebar(false);
  try { await window.api.besideOpen(path); } catch (e) { return toast(plainError(e), 5000); }
  beside.path = path;
  beside.visible = true;
  $('beside').hidden = false;
  placeBeside();
  syncBeside();
}
const closeBeside = () => window.api.besideClose();
window.api.onBesideClosed(() => {
  beside.path = null;
  $('beside').hidden = true;
  $('beside').style.background = '';
});
// Each takes the other's place.
window.api.onBesideSwap(async (path) => {
  const was = state.path;
  if (await openAny(path) === false || !was || state.path !== path) return;
  await openBeside(was);
});

function placeBeside() {
  if ($('beside').hidden) return;
  const { x, y, width, height } = $('beside').getBoundingClientRect();
  window.api.besideBounds({ x: x + 1, y, width: width - 1, height });  // the line between them stays
}
new ResizeObserver(placeBeside).observe($('beside'));

// It lies over everything in this page, so a picture of it takes its place while a dialog or menu is up.
function syncBeside() {
  if (!beside.path) return;
  const want = !document.querySelector('dialog[open], .menu:not([hidden])') && !state.presenting;
  if (want === beside.visible) return;
  beside.visible = want;
  if (want) window.api.besideVisible(true);
  else standIn($('beside'), window.api.besideStill()).then(() => beside.visible || window.api.besideVisible(false));
}
window.api.onBesidePath(openBeside);
$('btn-split').onclick = () => openQuick(true);
