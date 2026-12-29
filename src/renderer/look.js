// Quick look: this page as a small window with only the file, for src/look, and the same beside the open file. File Explorer keeps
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
  $('look-large').onclick = () => window.api.lookResize();
  window.api.onLookLarge((on) => {
    const button = $('look-large');
    button.innerHTML = icon(on ? 'smaller' : 'larger');
    button.title = on ? 'Make it small (F11)' : 'Fill the screen (F11)';
    button.setAttribute('aria-label', on ? 'Make it small' : 'Fill the screen');
  });
  if (window.api.isBeside) {
    document.body.classList.add('beside');
    const tools = $('tools'), name = $('look-name'), swap = $('look-open'), close = $('look-close');
    tools.prepend(name);
    tools.append(Object.assign(document.createElement('div'), { className: 'look-ends' }));
    tools.lastElementChild.append(swap, close);
    swap.className = 'icon';
    swap.innerHTML = icon('swap');
    swap.title = 'Swap the two files';
    swap.setAttribute('aria-label', swap.title);
    close.title = 'Close';
    window.api.onLookAgain((path) => path === state.path && openPath(path, true));
  }
  // Before the page's own keys, of which only those for reading are left.
  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (window.api.isBeside) {
      if (e.target.matches('input') || e.key === 'F3' || e.key === 'Escape' || (mod && !e.shiftKey && Languages.shortcutKey(e) === 'f')) return;
      // The rest is for the main page: another file, the sidebar, and so on.
      if ((mod && !['c', 'a', '=', '+', '-', '0', '1', 'Control'].includes(e.key)) || /^F\d+$/.test(e.key) || (e.altKey && e.key.startsWith('Arrow'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const { key, code, ctrlKey, shiftKey, altKey, metaKey } = e;
        return window.api.lookKey({ key, code, ctrlKey, shiftKey, altKey, metaKey });
      }
    }
    if (mod && ['c', 'a', '=', '+', '-', '0', '1'].includes(e.key)) return;
    if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Control|Shift)$/.test(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (window.api.isBeside) return;
    if (e.key === ' ' || e.key === 'Escape') window.api.lookHide();
    else if (e.key === 'Enter') window.api.lookOpen();
    else if (e.key === 'F11') window.api.lookResize();
  }, true);
  window.api.onLook(quickLook);
  // Not yet: start.js, which comes next, has some of what opening a file takes.
  document.addEventListener('DOMContentLoaded', () => window.api.lookReady());
}
