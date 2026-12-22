// Present mode (Shift+F5), turning pictures and PDFs (Ctrl+R), printing (Ctrl+Shift+P),
// and the note that a new release is out.

// ---------- present ----------

// Full screen, one page at a time, as in PowerPoint's slide show. Arrows and clicks move by
// page; past the last page they go on to the next file, so a folder of pictures plays as
// a slideshow.
function present() {
  if (!state.path || state.presenting) return;
  if (state.kind === 'media') return state.view?.media?.full();
  if (editActive()) return toast('Go back to reading first (Ctrl+E).');
  state.presenting = true;
  document.body.classList.add('presenting');
  closeFind();
  stopReading();
  document.documentElement.requestFullscreen().catch(() => {});
  setTimeout(() => showWhole(visiblePage()), 200);
}

function endPresent() {
  if (!state.presenting) return;
  state.presenting = false;
  document.body.classList.remove('presenting');
  if (document.fullscreenElement) document.exitFullscreen();
  const page = visiblePage();
  fit();
  if (page) goToPage(pages().indexOf(page) + 1);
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
  await openPath(target);
  const fresh = pages();
  showWhole(delta < 0 ? fresh.at(-1) : fresh[0]);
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

document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) endPresent(); });
viewer.addEventListener('click', (e) => { if (state.presenting && !e.target.closest('a')) presentStep(e.shiftKey ? -1 : 1); });
new ResizeObserver(() => state.presenting && showWhole(visiblePage())).observe(viewer);

// ---------- turning ----------

async function rotate(delta) {
  if (!state.path) return;
  if (!['image', 'pdf'].includes(state.kind)) return toast('Pictures and PDFs can be turned.');
  if (state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  if (await openPath(state.path, true, (state.rotation + delta + 360) % 360)) fit();
}

// ---------- printing ----------

// Prints through Windows' print dialog, laid out as Export PDF lays out pages.
async function printDoc() {
  if (!state.path || !CAN[state.kind].print) return toast('This kind of file can\'t be printed from Paperview.');
  try {
    if (state.kind === 'html' && webShown()) await window.api.webPrint();
    else await withPagesForPrint(() => window.api.print());
  } catch (e) {
    toast('Printing failed: ' + e.message, 5000);
  }
}

// ---------- updates ----------

window.api.onUpdate(({ version, ready }) => {
  const b = $('btn-release');
  b.hidden = false;
  b.textContent = ready ? `Restart to update to ${version}` : `Paperview ${version} is out`;
  b.title = ready ? 'It also updates the next time you close Paperview.' : 'Opens the download page.';
  b.onclick = () => (ready ? confirmDiscard() && window.api.installUpdate() : window.open('https://github.com/Taanviir/paperview/releases/latest'));
});
