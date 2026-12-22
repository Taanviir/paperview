// Buttons, keys and drops, then start-up. Loaded last, once every function exists.

// ---------- wiring ----------

for (const id of ['btn-open', 'btn-open-too', 'btn-open-empty']) $(id).onclick = openPicker;
$('btn-filter').onclick = () => ($('doc-filter').hidden ? focusFilter() : closeFilter());
$('doc-filter').addEventListener('input', renderList);
$('doc-filter').addEventListener('keydown', onFilterKey);
$('doc-list').addEventListener('keydown', onTreeKey);
$('doc-list').addEventListener('click', (e) => {
  const li = e.target.closest('[role=treeitem]');
  if (!li) return;
  const i = Number(li.dataset.index);
  const r = tree.rows[i];
  if (e.target.closest('.hide')) hideFolder('path', r);
  else if (e.target.closest('.chev')) foldRow(i);
  else if (r.folder && e.detail > 1) return;  // the second half of a double-click
  else if ((e.ctrlKey || e.metaKey) && !r.folder) openInNewTab(r.path);
  else activateRow(i);
});
$('doc-list').addEventListener('auxclick', (e) => {
  const r = tree.rows[Number(e.target.closest('[role=treeitem]')?.dataset.index)];
  if (e.button === 1 && r && !r.folder) openInNewTab(r.path);
});
$('doc-list').addEventListener('dblclick', (e) => {
  const r = tree.rows[Number(e.target.closest('[role=treeitem]')?.dataset.index)];
  if (r && !r.folder) keepTab(r.path);
});
$('doc-list').addEventListener('contextmenu', (e) => {
  const li = e.target.closest('[role=treeitem]');
  if (!li) return;
  e.preventDefault();
  tree.focus = Number(li.dataset.index);
  const r = tree.rows[tree.focus];
  if (r.folder) showFolderMenu(r, li, e.clientX, e.clientY);
  else showFileMenu(r.path, li, e.clientX, e.clientY);
});
$('doc-list').addEventListener('dragstart', dragOut);
$('cards-grid').addEventListener('dragstart', dragOut);
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu, [aria-haspopup]')) closeMenu(); });
$('btn-browse').onclick = () => showFolder(listDir());
// The folder the list is of, and those in the path over the cards, have a menu too.
const placeMenu = (e, dir) => {
  if (!dir) return;
  e.preventDefault();
  showFolderMenu({ folder: true, place: true, key: null, path: dir, name: baseName(trimSep(dir)) || dir }, e.target, e.clientX, e.clientY);
};
$('btn-side').addEventListener('contextmenu', (e) => placeMenu(e, listDir()));
$('cards-path').addEventListener('contextmenu', (e) => placeMenu(e, e.target.closest('[data-folder]')?.dataset.folder));
$('cards-list').onclick = listThisFolder;
$('cards-new').onclick = askNewFolder;
$('cards-up').onclick = goUp;
$('cards-find').onclick = searchCards;
$('cards-search').addEventListener('blur', () => { if (!$('cards-search').value) $('cards-search').hidden = true; });
$('doc-list').addEventListener('pointerover', (e) => pointAt(tree.rows[e.target.closest('[role=treeitem]')?.dataset.index]?.path));
for (const type of ['pointerover', 'focusin']) $('cards-grid').addEventListener(type, (e) => { const it = cards.items[e.target.closest('.card')?.dataset.index]; pointAt(it?.folder ? null : it?.path); });
$('cards-hidden').onclick = toggleHiddenCards;
$('cards-search').addEventListener('input', drawCards);
$('folder-view').addEventListener('keydown', onCardsKey);
$('cards-grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  // The second half of a double-click would land on a card in the folder just opened.
  if (!card) return pickCards([]);
  if (e.detail > 1) return;
  const i = Number(card.dataset.index);
  if (e.target.closest('.hide')) return hideCardFolder(i, 'path');
  if (e.ctrlKey || e.metaKey) return togglePick(i);
  if (e.shiftKey) return pickTo(i);
  activateCard(i);
});
$('cards-grid').addEventListener('auxclick', (e) => {
  const it = cards.items[e.target.closest('.card')?.dataset.index];
  if (e.button === 1 && it && !it.folder) openInNewTab(it.path);
});
$('cards-grid').addEventListener('contextmenu', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  e.preventDefault();
  cardMenu(Number(card.dataset.index), card, e.clientX, e.clientY);
});
let drawFrame;
const drawSoon = () => { cancelAnimationFrame(drawFrame); drawFrame = requestAnimationFrame(() => drawRows()); };
$('side-list').addEventListener('scroll', drawSoon, { passive: true });
new ResizeObserver(drawSoon).observe($('side-list'));
$('btn-sign').onclick = openSignature;
$('btn-text').onclick = addText;
$('btn-date').onclick = addDate;
$('btn-note').onclick = addNote;
$('btn-every').onclick = copyToEveryPage;
$('btn-save').onclick = save;
$('btn-pdf').onclick = exportPdf;
$('btn-browser').onclick = () => window.api.openInBrowser(state.path).catch((e) => toast(e.message, 5000));
$('btn-fit').onclick = () => (webShown() ? zoomWeb(1) : state.fit ? zoomTo(1) : fit());
$('btn-sidebar').onclick = () => setSidebar(!sidebarShown());
$('btn-keys').onclick = () => $('keys-dialog').showModal();

viewer.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.stamp')) select(null);
});

viewer.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || !state.path) return;
  e.preventDefault();
  onZoomWheel(e);
}, { passive: false });

// While browsing a folder, only the keys that don't act on the open file.
function onBrowseKey(e, mod, k) {
  if (e.key === 'Escape') cards.picked.size ? pickCards([]) : leaveFolder();
  else if (mod && !e.shiftKey && k === 'v') paste();
  else if (mod && e.altKey && k === 'h') toggleHiddenCards();
  else if (mod && !e.shiftKey && k === 'w') leaveFolder();
  else if (mod && !e.shiftKey && k === 'f') searchCards();
  else if (mod) return !(/^(o|b|h|tab|pageup|pagedown|\/)$/.test(k) || (e.shiftKey ? /^[fn]$/.test(k) : /^[gp]$/.test(k)));
  else return !(e.altKey || (!e.shiftKey && ['F1', 'F5', 'F11'].includes(e.key)));
  e.preventDefault();
  return true;
}

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  const el = document.activeElement;
  const editing = el && (el.isContentEditable || el.matches('input, textarea, select'));
  const mod = e.ctrlKey || e.metaKey;
  if (document.querySelector('dialog[open]')) return;
  if (onPresentKey(e)) return;
  const k = e.key.toLowerCase();
  // Moving files, from the list or the cards.
  if (mod && !e.shiftKey && !e.altKey && !editing) {
    const listed = $('doc-list').contains(el);
    if ((k === 'x' || k === 'm') && movable().length) { e.preventDefault(); return k === 'x' ? cut() : moveTo(); }
    if (k === 'v' && listed) { e.preventDefault(); return paste(); }
    if (k === 'z' && !editActive() && moving.undo.length) { e.preventDefault(); return undoMove(); }
  }
  if (browsing() && !(editing && mod && 'xvcza'.includes(k)) && onBrowseKey(e, mod, k)) return;
  if (mod && e.shiftKey && k === 'n') { e.preventDefault(); askNewFolder(); }
  else if (mod && e.shiftKey && k === 'o') { e.preventDefault(); listThisFolder(); }
  else if (mod && k === 'o') { e.preventDefault(); openPicker(); }
  else if (mod && k === 'd') { e.preventDefault(); pickCompare(); }
  else if (e.key === 'F7' && compare) { e.preventDefault(); stepChange(e.shiftKey ? -1 : 1); }
  else if (e.key === 'Escape' && compare && !state.selected && !findOpen()) closeCompare();
  else if (mod && k === 'w') { e.preventDefault(); state.path && closeTab(state.path); }
  else if (mod && (e.key === 'Tab' || e.key === 'PageDown' || e.key === 'PageUp')) { e.preventDefault(); stepTab(e.key === 'PageUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1); }
  else if (mod && k === 'b') { e.preventDefault(); setSidebar(!sidebarShown()); }
  else if (mod && e.shiftKey && k === 'g') { e.preventDefault(); askPage(); }
  else if (mod && k === 'g') { e.preventDefault(); toggleFolder(); }
  else if (mod && !e.shiftKey && k === 'p') { e.preventDefault(); openQuick(); }
  else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); goUp(); }
  else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); goHistory(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (mod && e.altKey && k === 'h') { e.preventDefault(); showHiddenFolders(); }
  else if (mod && k === 'h') {
    e.preventDefault();
    const r = $('doc-list').contains(document.activeElement) ? tree.rows[tree.focus] : null;
    if (r?.folder) hideFolder(e.shiftKey ? 'name' : 'path', r);
    else toast('Select a folder in the file list or among the cards, then press Ctrl+H.');
  }
  else if (mod && e.shiftKey && k === 'f') { e.preventDefault(); focusFilter(); }
  else if (mod && k === 'f') { e.preventDefault(); openFind(); }
  else if (e.key === 'F3') { e.preventDefault(); findOpen() ? stepFind(e.shiftKey ? -1 : 1) : openFind(); }
  else if (e.key === 'F5' && e.shiftKey) { e.preventDefault(); present(); }
  else if (e.key === 'F5') { e.preventDefault(); rereadFolder(); }
  else if (mod && k === 'i') { e.preventDefault(); setInfo(!infoShown()); }
  else if (mod && k === 'r') { e.preventDefault(); rotate(e.shiftKey ? -90 : 90); }
  else if (mod && e.shiftKey && k === 'p') { e.preventDefault(); printDoc(); }
  else if (e.key === 'F1' || (mod && e.key === '/')) { e.preventDefault(); $('keys-dialog').showModal(); }
  else if (e.key === 'F11') {
    e.preventDefault();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }
  else if (mod && e.key === '1') { e.preventDefault(); webShown() ? zoomWeb(1) : zoomTo(1); }
  else if (mod && e.shiftKey && k === 'v') { e.preventDefault(); toggleCode(); }
  else if (mod && k === 's') { e.preventDefault(); save(); }
  else if (mod && k === 'e') { e.preventDefault(); editActive() || canEdit() ? toggleEdit() : exportPdf(); }
  else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(0.1); }
  else if (mod && e.key === '-') { e.preventDefault(); zoomBy(-0.1); }
  else if (mod && e.key === '0') { e.preventDefault(); editActive() ? window.api.editDo('zoom', 0) : webShown() ? zoomWeb(1) : fit(); }
  else if (e.key === 'Escape' && state.selected) { stopEditing(state.selected); select(null); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected && !editing) removeStamp(state.selected);
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.altKey && !editing && !state.selected && !$('sign-dialog').open) {
    e.preventDefault();
    stepFile(e.key === 'ArrowLeft' ? -1 : 1, e.repeat);
  }
});
document.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) openFollowed(); });

// Links in documents: in-page anchors scroll, web and mail links open in the browser
// (via the main process), and anything else does nothing.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a) return;
  e.preventDefault();
  const href = a.getAttribute('href');
  if (href.startsWith('#')) {
    const id = decodeURIComponent(href.slice(1));
    const to = docEl.querySelector(`[id="${CSS.escape(id)}"], [name="${CSS.escape(id)}"]`);
    if (to) viewer.scrollTop += to.getBoundingClientRect().top - viewer.getBoundingClientRect().top - 16;
  } else if (a.dataset.local) openAny(a.dataset.local);
  else if (/^(https?|mailto):/i.test(a.href)) window.open(a.href);
});

window.addEventListener('beforeunload', (e) => {
  saveSession();
  if (state.stamps.length) e.preventDefault();
});

// Paperview reopens where it was closed: the folder, its folded folders and the open file,
// which goes back to its own place. Closing to update it costs a second, not your place.
function saveSession() {
  savePlace();
  localStorage.setItem('session', JSON.stringify({ root: state.root, path: state.path, folder: browsing() ? cards.dir : null, collapsed: [...state.collapsed], tabs: tabs.list }));
}

async function restoreSession() {
  let s;
  try { s = JSON.parse(localStorage.getItem('session')); } catch { return; }
  if (!s) return;
  if (s.root) await openFolder(s.root, true);
  if (s.root && state.root === s.root && Array.isArray(s.collapsed)) {
    state.collapsed = new Set(s.collapsed);
    renderList();
  }
  if (Array.isArray(s.tabs)) tabs.list = s.tabs.filter((t) => typeof t?.path === 'string').map((t) => ({ path: t.path, kept: Boolean(t.kept) }));
  // The file goes back to its own place, as any file does when opened.
  if (s.path && (!s.root || state.root === s.root)) {
    openQuietly = true;
    await openPath(s.path).finally(() => (openQuietly = false));
  }
  drawTabs();
  if (state.root && (!state.path || typeof s.folder === 'string')) showFolder(s.folder || state.root);
}

// The theme item steps through as Windows is set, light and dark, and the menu stays for more.
const THEMES = { system: 'as Windows is set', light: 'light', dark: 'dark' };
let theme = 'system';
function showTheme(now) {
  theme = now in THEMES ? now : 'system';
  $('btn-theme').textContent = 'Theme: ' + THEMES[theme];
}
$('btn-theme').onclick = async (e) => {
  e.stopPropagation();
  const order = Object.keys(THEMES);
  const next = order[(order.indexOf(theme) + 1) % order.length];
  await window.api.setTheme(next);
  showTheme(next);
};
window.api.getTheme().then(showTheme);

window.api.onOpenPath(openAny);
window.api.onFileChanged(onFileChanged);
setDocLoaded(false);
// A file or folder Paperview was started with wins over the last session.
window.api.initialFile().then((p) => (p ? openAny(p) : restoreSession())).then(recoverEdits);
