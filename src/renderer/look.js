// Quick look: this page as a small window with only the file, for src/look. File Explorer keeps
// the keyboard, so the keys here are for after a click in it.

async function quickLook(path) {
  quickLook.now = path;
  if (!path) return closeFile();
  $('look-name').textContent = baseName(path);
  if (!(await openPath(path)) && quickLook.now === path) closeFile();
  if (quickLook.now !== path) return;
  const page = pages()[0], size = { width: 900, height: 620 };
  if (page && CAN[state.kind].sign) Object.assign(size, { width: page.offsetWidth, height: page.offsetHeight });  // a page or a picture, whole
  else if (page && state.kind === 'sheet') Object.assign(size, { width: Math.min(1100, Math.max(640, page.offsetWidth)), height: Math.min(620, Math.max(320, page.offsetHeight + 60)) });
  await window.api.lookDrawn(path, size);
  // Fitted again, to the size the window has now.
  requestAnimationFrame(() => quickLook.now === path && !state.view?.media && state.path && fit());
}

if (window.api.looking) {
  document.body.classList.add('looking');
  setSidebar(false);
  $('look-open').onclick = () => window.api.lookOpen();
  $('look-close').onclick = () => window.api.lookHide();
  // Before the page's own keys, of which only those for reading are left.
  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && ['c', 'a', '=', '+', '-', '0', '1'].includes(e.key)) return;
    if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Control|Shift)$/.test(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === ' ' || e.key === 'Escape') window.api.lookHide();
    else if (e.key === 'Enter') window.api.lookOpen();
  }, true);
  window.api.onLook(quickLook);
  window.api.lookReady();
}
