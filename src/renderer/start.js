// Buttons, keys and drops, then start-up. Loaded last, once every function exists.

// ---------- wiring ----------

$('btn-open-empty').onclick = openPicker;
$('doc-list').addEventListener('keydown', onTreeKey);
// The list, and the folders kept at the top of it.
const rowAt = (e) => { const li = e.target.closest('.side-list li'); return li ? Number(li.dataset.index) : -1; };
$('side-list').addEventListener('click', (e) => {
  const i = rowAt(e), r = tree.rows[i];
  if (!r) return;
  if (e.target.closest('.chev')) foldRow(i);
  else if (e.target.closest('#side-parents')) goToParent(i);
  else clickRow(i, e);
});
$('side-list').addEventListener('dblclick', (e) => {
  const i = rowAt(e);
  if (tree.rows[i]?.folder && !e.target.closest('.chev, #side-parents') && !e.ctrlKey && !e.shiftKey) activateRow(i);
});
$('side-list').addEventListener('contextmenu', (e) => {
  const i = rowAt(e);
  if (i < 0) return;
  e.preventDefault();
  if (!e.target.closest('#side-parents')) tree.focus = i;
  showRowMenu(i, e.target.closest('li'), e.clientX, e.clientY);
});
$('side-list').addEventListener('dragstart', dragOut);
$('cards-grid').addEventListener('dragstart', dragOut);
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu, [aria-haspopup]')) closeMenu(); });
// The folder the list is of, and those in the path over the cards, have a menu too.
const placeMenu = (e, dir) => {
  if (!dir) return;
  e.preventDefault();
  showFolderMenu({ folder: true, place: true, key: null, path: dir, name: baseName(trimSep(dir)) || dir }, e.target, e.clientX, e.clientY);
};
$('bar-panel').addEventListener('contextmenu', (e) => {
  const dir = e.target.closest('[data-folder]')?.dataset.folder || (browsing() && cards.dir);
  if (dir || !state.path) return placeMenu(e, dir);
  e.preventDefault();
  showFileMenu(state.path, $('btn-search'), e.clientX, e.clientY);
});
$('cards-list').onclick = listThisFolder;
$('cards-new').onclick = askNewFolder;
$('btn-search').onclick = search;
$('doc-list').addEventListener('pointerover', (e) => pointAt(tree.rows[e.target.closest('[role=treeitem]')?.dataset.index]?.path));
for (const type of ['pointerover', 'focusin']) $('cards-grid').addEventListener(type, (e) => { const it = cards.items[e.target.closest('.card')?.dataset.index]; pointAt(it?.folder ? null : it?.path); });
$('cards-hidden').onclick = toggleHiddenCards;
for (const id of ['folder-view', 'cards-path']) $(id).addEventListener('keydown', onCardsKey);
$('cards-grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  // The second half of a double-click would land on a card in the folder just opened.
  if (!card) return pickCards([]);
  if (e.detail > 1) return;
  const i = Number(card.dataset.index);
  if (e.ctrlKey || e.metaKey) return togglePick(i);
  if (e.shiftKey) return pickTo(i);
  activateCard(i);
});
$('cards-grid').addEventListener('contextmenu', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  e.preventDefault();
  cardMenu(Number(card.dataset.index), card, e.clientX, e.clientY);
});
docEl.addEventListener('contextmenu', (e) => {
  if (state.kind !== 'image' || !e.target.closest('.pv-image')) return;
  e.preventDefault();
  showFileMenu(state.path, docEl, e.clientX, e.clientY);
});
let drawFrame;
const drawSoon = () => { cancelAnimationFrame(drawFrame); drawFrame = requestAnimationFrame(() => drawRows()); };
$('side-list').addEventListener('scroll', drawSoon, { passive: true });
new ResizeObserver(drawSoon).observe($('side-list'));
$('btn-sign').onclick = openSignature;
$('btn-text').onclick = addText;
$('btn-date').onclick = addDate;
$('btn-note').onclick = addNote;
$('btn-comments-pdf').onclick = () => savePdf(remarksForPdf());
$('btn-every').onclick = copyToEveryPage;
$('btn-save').onclick = save;
$('btn-pdf').onclick = exportPdf;
$('btn-smaller').onclick = () => zoomBy(-0.1);
$('btn-larger').onclick = () => zoomBy(0.1);
$('btn-fit').onclick = () => (webShown() ? zoomWeb(1) : state.fit ? zoomTo(1) : fit());
$('btn-sidebar').onclick = () => setSidebar(!sidebarShown());
$('btn-keys').onclick = () => { $('settings-dialog').close(); showKeys(); };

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
  else if (mod && !e.shiftKey && k === 'w') leaveFolder();
  else if (mod && !e.shiftKey && k === 'f') openQuick();
  else if (mod) return !(/^(o|b|tab|\/|,)$/.test(k) || (e.shiftKey ? /^[fn]$/ : /^g$/).test(k));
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
  if (onPresentKey(e) || onSheetKey(e)) return;
  const k = Languages.shortcutKey(e);
  if (mod && !e.shiftKey && !e.altKey && k === 'z' && (undoItems(el) || undoField(el))) return e.preventDefault();
  if (mod && !e.altKey && k === (e.shiftKey ? 'z' : 'y') && redoChange(el)) return e.preventDefault();
  // Moving files, from the list or the cards.
  if (mod && !e.shiftKey && !e.altKey && !editing) {
    const listed = $('doc-list').contains(el);
    if ((k === 'x' || k === 'm') && movable().length) { e.preventDefault(); return k === 'x' ? cut() : moveTo(); }
    if (k === 'v' && listed) { e.preventDefault(); return paste(); }
    if (k === 'z' && !editActive() && showing() !== 'pages' && moving.undo.length) { e.preventDefault(); return undoMove(); }
  }
  if (browsing() && !(editing && mod && 'xvcza'.includes(k)) && onBrowseKey(e, mod, k)) return;
  if (!editing && onPagesKey(e, mod, k)) return;
  if (onPdfEditKey(e, mod, k)) return;
  if (mod && e.shiftKey && k === 'n') { e.preventDefault(); askNewFolder(); }
  else if (mod && e.shiftKey && k === 'o') { e.preventDefault(); listThisFolder(); }
  else if (mod && k === 'o') { e.preventDefault(); search(); }
  else if (mod && k === 'd') { e.preventDefault(); pickCompare(); }
  else if (e.key === 'F7' && (compare || state.view?.changes)) { e.preventDefault(); stepChange(e.shiftKey ? -1 : 1); }
  else if (e.key === 'Escape' && compare && !state.selected && !findOpen()) closeCompare();
  else if (mod && (e.key === 'PageDown' || e.key === 'PageUp') && !$('sheet-bar').hidden) { e.preventDefault(); stepSheet(e.key === 'PageDown' ? 1 : -1); }
  else if (mod && k === 'w') { e.preventDefault(); closeOpenFile(); }
  else if (mod && k === 'b') { e.preventDefault(); setSidebar(!sidebarShown()); }
  else if (mod && e.shiftKey && k === 'g') { e.preventDefault(); askPage(); }
  else if (mod && k === 'g') { e.preventDefault(); toggleFolder(); }
  else if (e.altKey && !mod && k === 'z' && state.view?.code) { e.preventDefault(); toggleCodeWrap(); }
  else if (e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    // In a folder up is the one it's in, and from a file in a zip or an email it's that.
    if (!browsing() && !cameFrom.has(state.path)) stepFile(e.key === 'ArrowUp' ? -1 : 1, e.repeat);
    else if (e.key === 'ArrowUp') goUp();
  }
  else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); goHistory(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (mod && !e.shiftKey && k === 'f') { e.preventDefault(); openFind(); }
  else if (e.key === 'F3') { e.preventDefault(); findOpen() ? stepFind(e.shiftKey ? -1 : 1) : openFind(); }
  else if (e.key === 'F5' && e.shiftKey) { e.preventDefault(); present(); }
  else if (e.key === 'F5') { e.preventDefault(); rereadFolder(); }
  else if (mod && !e.shiftKey && !e.altKey && k === 'c' && state.kind === 'image' && !editing && !state.selected && getSelection().isCollapsed) { e.preventDefault(); fileAction('copy-image', state.path); }
  else if (mod && k === 'i') { e.preventDefault(); setInfo(!infoShown(), true); }
  else if (mod && k === 'r') { e.preventDefault(); rotate(e.shiftKey ? -90 : 90); }
  else if (mod && k === 'p') { e.preventDefault(); if (!e.shiftKey) printDoc(); }
  else if (e.key === 'F1') { e.preventDefault(); showKeys(); }
  else if (e.key === 'F11') {
    e.preventDefault();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }
  else if (mod && e.key === '1') { e.preventDefault(); webShown() ? zoomWeb(1) : zoomTo(1); }
  else if (mod && e.shiftKey && k === 'v') { e.preventDefault(); toggleCode(); }
  else if (mod && k === 's') { e.preventDefault(); e.shiftKey ? exportPdf() : save(); }
  else if (mod && k === ',') { e.preventDefault(); showSettings(); }
  else if (mod && k === 'e') {
    e.preventDefault();
    if (e.shiftKey) state.path && fileAction('show', state.path);
    else if (editActive() || canEdit()) toggleEdit();
    else if (state.kind === 'pdf') togglePdfEdit();
    else if (state.path) toast('Only PDFs and text can be edited. Ctrl+Shift+S exports a PDF.');
  }
  else if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomBy(0.1); }
  else if (mod && k === '-') { e.preventDefault(); zoomBy(-0.1); }
  else if (mod && e.key === '0') { e.preventDefault(); editActive() ? window.api.editDo('zoom', 0) : webShown() ? zoomWeb(1) : fit(); }
  else if (e.key === 'Escape' && state.selected) select(null);
  else if (e.key === 'Escape' && marking()) { e.preventDefault(); showMarkBar(false); }
  else if (e.key === 'Escape' && panel.shown) { e.preventDefault(); showPanel(false, true); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected && !editing) removeStamp(state.selected);
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.altKey && !editing && !state.selected) {
    e.preventDefault();
    const way = e.key === 'ArrowLeft' ? -1 : 1;
    // They act on what's in view, and stop at its edge or its last page: only among pictures do they go to
    // another file. At once, since a press cuts short the smooth scrolling of the one before it.
    if (viewer.scrollWidth > viewer.clientWidth + 1) viewer.scrollLeft += way * 80;
    else if (state.kind === 'image') stepFile(way, e.repeat);
    else stepPage(way);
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
    const id = plainAddress(href.slice(1));
    const to = docEl.querySelector(`[id="${CSS.escape(id)}"], [name="${CSS.escape(id)}"]`);
    if (to) viewer.scrollTop += to.getBoundingClientRect().top - viewer.getBoundingClientRect().top - 16;
  } else if (a.dataset.local) openAny(a.dataset.local);
  else if (/^(https?|mailto):/i.test(a.href)) window.open(a.href);
});

window.api.onSaveAndClose?.(async () => {
  await save({ leaving: true });
  if (!notSaved()) window.close();
});
window.addEventListener('beforeunload', (e) => {
  saveSession();
  if (notSaved() && !updating) e.preventDefault();
});

// Paperview reopens where it was closed, or where it was before a file that was open alone: the folder and the open file,
// which goes back to its own place. Closing to update it costs a second, not your place.
function saveSession() {
  if (!$('setup').hidden) return;  // closed partway through the first start: it asks again
  if (alone.from?.session) return;  // it's still what to go back to
  savePlace();
  keepFolds();
  localStorage.setItem('session', JSON.stringify({ root: state.root, ...(alone.on ? { path: null, folder: null, ...alone.from } : { path: cameFrom.get(state.path) || state.path, folder: browsing() ? cards.dir : null }) }));
}

// Without its file if that may be what stopped the page; returns the name of the one left out.
async function restoreSession(withFile = true) {
  const s = stored('session');
  if (!s) return;
  const left = !withFile && s.path ? baseName(s.path) : null;
  if (left) s.path = null;
  if (s.root) await openFolder(s.root, true);
  // The file goes back to its own place, as any file does when opened.
  if (s.path && (!s.root || state.root === s.root)) {
    quietFile = s.path;
    await openPath(s.path).finally(() => (quietFile = null));
  }
  if (state.root && (!state.path || typeof s.folder === 'string')) showFolder(s.folder || state.root);
  return left;
}

window.api.onOpenPath(async (p, line, outside) => { await openAny(p, outside); if (line) goToLine(p, line); });
window.api.onFileChanged(onFileChanged);
setDocLoaded(false);
// A file or folder Paperview was started with wins over the last session.
// The first start asks a few things, unless there's a file to show.
// Returns what to say about it, if anything.
async function start() {
  keeper.left = new Set(await window.api.itemsLeft());
  const how = await window.api.restarted();  // after the page stopped
  if (how) {
    const left = await restoreSession(how === 'same');
    if (!left) return 'Paperview had a problem and started again.';
    keeper.later = true;
    return `Paperview stopped on "${left}", so that file is closed for now.${keeper.left.size ? ' What you didn\'t save comes back when you open it.' : ''}`;
  }
  const p = await window.api.initialFile();
  const line = p && await window.api.initialLine();
  const session = stored('session');
  await (p ? openFirst(p, session).then(() => line && goToLine(p, line)) : firstStart().then(() => restoreSession()));
  return '';
}
async function openFirst(p, session) {
  if (await window.api.isFolder(p)) return openFolder(p);
  // The file that was open last time has nothing else to go back to.
  if (session?.root && p === session.path && isInside(p, session.root)) {
    await openFolder(session.root, true);
    return openPath(p);
  }
  return openAndList(p, true, session?.root ? { path: session.path, folder: session.folder, session } : null);
}
window.api.getPins().then((list) => { pins.list = list; renderList(); });
const starting = window.api.looking ? null : start().finally(windowReady).then(async (said) => { await reopenKept(); return recoverEdits(notSaved() ? `Your changes to "${baseName(state.path)}" are back.` : said); });
window.api.onProblem((text) => toast(text || 'Something went wrong. If Paperview acts up, close it and open it again.', 7000));
