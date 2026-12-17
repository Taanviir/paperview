// Buttons, keys and drops, then start-up. Loaded last, once every function exists.

// ---------- wiring ----------

$('btn-open').onclick = openDialog;
$('btn-open-empty').onclick = openDialog;
$('btn-open-folder').onclick = openFolderDialog;
$('btn-open-folder-empty').onclick = openFolderDialog;
$('doc-filter').addEventListener('input', renderList);
$('doc-filter').addEventListener('keydown', onFilterKey);
$('doc-list').addEventListener('keydown', onTreeKey);
$('doc-list').addEventListener('click', (e) => {
  const li = e.target.closest('[role=treeitem]');
  if (li) activateRow(Number(li.dataset.index));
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
$('folder-menu').addEventListener('keydown', (e) => onMenuKey(e));
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) closeMenu(); });
$('hidden-note').onclick = () => { fillHiddenList(); $('hidden-dialog').showModal(); };
$('btn-cards').onclick = openCards;
$('cards-close').onclick = () => $('cards-dialog').close();
$('cards-search').addEventListener('input', drawCards);
$('cards-dialog').addEventListener('keydown', onCardsKey);
// Esc first clears the search, then closes.
$('cards-dialog').addEventListener('cancel', (e) => {
  if (!$('cards-search').value) return;
  e.preventDefault();
  $('cards-search').value = '';
  drawCards();
});
$('cards-dialog').addEventListener('close', () => { closeMenu(); $('folder-menu').isConnected && document.body.append($('folder-menu')); });
$('cards-grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const i = Number(card.dataset.index);
  if (e.target.closest('.hide')) {
    const r = e.target.closest('.hide').getBoundingClientRect();
    return showFolderMenu(cards.items[i], card, r.left, r.bottom + 4);
  }
  activateCard(i);
});
$('cards-grid').addEventListener('contextmenu', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  e.preventDefault();
  cardMenu(Number(card.dataset.index), card, e.clientX, e.clientY);
});
let drawFrame;
const drawSoon = () => { cancelAnimationFrame(drawFrame); drawFrame = requestAnimationFrame(() => drawRows()); };
$('sidebar').addEventListener('scroll', drawSoon, { passive: true });
new ResizeObserver(drawSoon).observe($('sidebar'));
$('btn-prev').onclick = () => stepFile(-1);
$('btn-next').onclick = () => stepFile(1);
$('btn-sign').onclick = openSignature;
$('btn-text').onclick = addText;
$('btn-date').onclick = addDate;
$('btn-every').onclick = copyToEveryPage;
$('btn-save').onclick = save;
$('btn-pdf').onclick = exportPdf;
$('btn-browser').onclick = () => window.api.openInBrowser(state.path).catch((e) => toast(e.message, 5000));
$('btn-zoom-in').onclick = () => zoomBy(0.1);
$('btn-zoom-out').onclick = () => zoomBy(-0.1);
$('btn-fit').onclick = () => (state.fit ? zoomTo(1) : fit());
$('btn-sidebar').onclick = () => setSidebar(!sidebarShown());
$('btn-keys').onclick = () => $('keys-dialog').showModal();
$('btn-wsl').onclick = openWslPicker;
$('btn-wsl-empty').onclick = openWslPicker;

viewer.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.stamp')) select(null);
});

viewer.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || !state.path) return;
  e.preventDefault();
  onZoomWheel(e);
}, { passive: false });

document.addEventListener('keydown', (e) => {
  const el = document.activeElement;
  const editing = el && (el.isContentEditable || el.matches('input, textarea, select'));
  const mod = e.ctrlKey || e.metaKey;
  if (document.querySelector('dialog[open]')) return;
  if (onPresentKey(e)) return;
  const k = e.key.toLowerCase();
  if (mod && e.shiftKey && k === 'o') { e.preventDefault(); openFolderDialog(); }
  else if (mod && k === 'o') { e.preventDefault(); openDialog(); }
  else if (mod && k === 'l') { e.preventDefault(); openWslPicker(); }
  else if (mod && k === 'w') { e.preventDefault(); closeFile(); }
  else if (mod && k === 'b') { e.preventDefault(); setSidebar(!sidebarShown()); }
  else if (mod && e.shiftKey && k === 'g') { e.preventDefault(); askPage(); }
  else if (mod && k === 'g') { e.preventDefault(); openCards(); }
  else if (mod && !e.shiftKey && k === 'p') { e.preventDefault(); openQuick(); }
  else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); goHistory(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (mod && k === 'h') {
    e.preventDefault();
    const r = $('doc-list').contains(document.activeElement) ? tree.rows[tree.focus] : null;
    if (r?.folder) hideFolder(e.shiftKey ? 'name' : 'path', r);
    else toast('Select a folder in the file list or the card view, then press Ctrl+H.');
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
  else if (mod && e.key === '1') { e.preventDefault(); zoomTo(1); }
  else if (mod && k === 's') { e.preventDefault(); save(); }
  else if (mod && k === 'e') { e.preventDefault(); exportPdf(); }
  else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(0.1); }
  else if (mod && e.key === '-') { e.preventDefault(); zoomBy(-0.1); }
  else if (mod && e.key === '0') { e.preventDefault(); fit(); }
  else if (e.key === 'Escape' && state.selected) { stopEditing(state.selected); select(null); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected && !editing) removeStamp(state.selected);
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.altKey && !editing && !state.selected && !$('sign-dialog').open) {
    e.preventDefault();
    stepFile(e.key === 'ArrowLeft' ? -1 : 1);
  }
});

// Links in documents: in-page anchors scroll, web and mail links open in the browser
// (via the main process), and anything else does nothing.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || a.getAttribute('href').startsWith('#')) return;
  e.preventDefault();
  if (/^(https?|mailto):/i.test(a.href)) window.open(a.href);
});

document.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
document.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  const files = Array.from(e.dataTransfer.files);
  const f = files.find((x) => kindOf(x.name)) || files[0];
  if (f) openAny(window.api.pathForFile(f));
});

window.addEventListener('beforeunload', (e) => {
  saveSession();
  if (state.stamps.length) e.preventDefault();
});

// Paperview reopens where it was closed: the folder, its folded folders and the open file,
// which goes back to its own place. Closing to update it costs a second, not your place.
function saveSession() {
  savePlace();
  localStorage.setItem('session', JSON.stringify({ root: state.root, path: state.path, collapsed: [...state.collapsed] }));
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
  // The file goes back to its own place, as any file does when opened.
  if (s.path && (!s.root || state.root === s.root)) await openPath(s.path);
}

window.api.onOpenPath(openAny);
window.api.onFileChanged(onFileChanged);
findWsl();
setDocLoaded(false);
// A file or folder Paperview was started with wins over the last session.
window.api.initialFile().then((p) => (p ? openAny(p) : restoreSession()));
