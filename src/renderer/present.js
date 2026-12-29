// Present mode (Shift+F5), turning pictures and PDFs (Ctrl+R), and printing
// (Ctrl+P).

// ---------- present ----------

// Full screen, one page at a time, as in PowerPoint's slide show. Arrows and clicks move by
// page; past the last page they go on to the next file, so a folder of pictures plays as
// a slideshow.
// A folder, the editor or a comparison ends it: endPresent is called as each begins.
async function present() {
  if (['folder', 'nothing', 'presentation'].includes(showing())) return;
  if (state.kind === 'media') return state.view?.media?.full();
  if (editActive()) return toast('Go back to reading first (Ctrl+E).');
  if (webShown()) return toast('Press F11 to see a page full screen.');
  if (compare) await closeCompare();
  savePlace();  // the size it's shown at in the presentation isn't kept
  state.presenting = true;
  document.body.classList.add('presenting');
  updateTools();
  syncBeside();
  closeFind();
  stopReading();
  fillScreen();
  setTimeout(() => state.presenting && showWhole(visiblePage()), 200);
}

// Makes the window full screen, or not, as the presentation asks. It takes a moment, in which the
// presentation can end or another begin, so one turn waits for the other and then looks again.
const filling = { leaving: false, last: Promise.resolve() };
function fillScreen() {
  filling.last = filling.last.then(async () => {
    if (state.presenting === Boolean(document.fullscreenElement)) return;
    // Word of having left comes a moment after it's done, perhaps when the next one has begun.
    if (!state.presenting) filling.leaving = true;
    await (state.presenting ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => (filling.leaving = false));
  });
}

function endPresent() {
  if (!state.presenting) return;
  state.presenting = false;
  document.body.classList.remove('presenting');
  updateTools();
  syncBeside();
  fillScreen();
  const page = visiblePage();
  fit();
  if (page) goToPage(pages().indexOf(page) + 1);
  drawComments();
}

// The whole page, as large as the screen allows, in the middle.
function showWhole(page) {
  if (!page) return;
  state.fit = false;
  applyZoom(Math.min((viewer.clientWidth - 32) / page.offsetWidth, (viewer.clientHeight - 32) / page.offsetHeight));
  const box = page.getBoundingClientRect();
  viewer.scrollTop += box.top - viewer.getBoundingClientRect().top - (viewer.clientHeight - box.height) / 2;
}

async function presentStep(delta) {
  const all = pages();
  const next = all[all.indexOf(visiblePage()) + delta];
  if (next) return showWhole(next);
  const target = neighbours()[delta < 0 ? 'prev' : 'next'];
  if (!target) return;
  if (await openPath(target) && state.presenting && delta < 0) showWhole(pages().at(-1));
}

// Keys while presenting. Returns true when it used the key.
function onPresentKey(e) {
  if (!state.presenting) return false;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) presentStep(1);
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) presentStep(-1);
  else if (e.key === 'Home') showWhole(pages()[0]);
  else if (e.key === 'End') showWhole(pages().at(-1));
  else if (e.key === 'Escape') endPresent();
  else return false;
  e.preventDefault();
  return true;
}

document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) return;
  if (!filling.leaving) endPresent();  // the user left it
  filling.leaving = false;
});
viewer.addEventListener('click', (e) => { if (state.presenting && !e.target.closest('a')) presentStep(e.shiftKey ? -1 : 1); });
new ResizeObserver(() => state.presenting && showWhole(visiblePage())).observe(viewer);

// ---------- turning ----------

// glide: seen turning, for the button.
async function rotate(delta, glide = false) {
  if (!state.path) return;
  if (!['image', 'pdf'].includes(state.kind)) return toast('Pictures and PDFs can be turned.');
  if (notSaved()) return saveFirst();
  const at = pages().indexOf(visiblePage()), was = glide && !calm() && pages()[at]?.getBoundingClientRect(), look = was && state.kind === 'pdf' && copyOf(pages()[at].querySelector(':scope > canvas[style]'));
  if (!await openPath(state.path, true, (state.rotation + delta + 360) % 360)) return;
  if (state.presenting) return showWhole(pages()[at]);
  fit();
  if (at > 0) goToPage(at + 1);
  if (was) turnFrom(pages()[at], was, delta, look);
}
function copyOf(canvas) {
  if (!canvas) return null;
  const copy = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
  copy.getContext('2d').drawImage(canvas, 0, 0);
  return copy;
}
// The page is where it belongs by now. It's shown from how it was, turning into its place. look: what was on it, for
// until a PDF's page is drawn again.
async function turnFrom(el, was, delta, look) {
  const now = el.getBoundingClientRect(), k = now.width / el.offsetWidth;
  const x = (was.left + was.width / 2 - now.left - now.width / 2) / k, y = (was.top + was.height / 2 - now.top - now.height / 2) / k;
  if (look) {
    look.className = 'turning';
    Object.assign(look.style, { width: el.offsetHeight + 'px', height: el.offsetWidth + 'px', transform: `translate(-50%, -50%) rotate(${delta}deg)` });
    el.append(look);
  }
  docSize.classList.add('turning');  // its corners reach past the page's own room
  await el.animate([{ transform: `translate(${x}px, ${y}px) rotate(${-delta}deg) scale(${was.width / now.height})`, zIndex: 1 }, { transform: 'none', zIndex: 1 }], { duration: 220, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }).finished.catch(() => {});
  docSize.classList.remove('turning');
  for (let n = 0; look && n < 60 && !el.querySelector(':scope > canvas[style]:not(.turning)'); n++) await new Promise((r) => setTimeout(r, 16));
  if (look) look.remove();
}

$('btn-turn').onclick = $('btn-turn-pdf').onclick = () => rotate(90, !byKey());

// ---------- printing ----------

// Prints through Windows' print dialog, laid out as Export PDF lays out pages.
async function printDoc() {
  if (!state.path || !CAN[state.kind].print) return toast('This kind of file can\'t be printed from Paperview.');
  try {
    if (state.kind === 'html' && webShown()) await window.api.webPrint();
    else await withPagesForPrint(() => window.api.print());
  } catch (e) {
    toast('Printing failed: ' + plainError(e), 5000);
  }
}
