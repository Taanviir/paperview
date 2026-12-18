// Files in the list and the card view: the right-click menu (open with, show in Explorer,
// copy path, rename), dragging a file out to another app, sorting by date, and refreshing.

// ---------- the file menu ----------

let fileMenuPath = null;
function showFileMenu(filePath, anchor, x, y) {
  const menu = $('file-menu');
  fileMenuPath = filePath;
  menuReturn = document.activeElement;
  (anchor.closest('dialog') || document.body).append(menu);
  menu.hidden = false;
  const box = anchor.getBoundingClientRect();
  menu.style.left = Math.min(x ?? box.left + 24, innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = Math.min(y ?? box.bottom, innerHeight - menu.offsetHeight - 8) + 'px';
  menu.querySelector('button').focus();
}

async function fileAction(what, p) {
  try {
    if (what === 'open') await window.api.openDefault(p);
    else if (what === 'show') await window.api.showInFolder(p);
    else if (what === 'copy') { await window.api.copyPath(p); toast('Path copied.', 1500); }
    else if (what === 'rename') askRename(p);
  } catch (e) {
    toast(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 5000);
  }
}

$('file-menu').onclick = (e) => {
  const what = e.target.closest('button')?.dataset.do;
  if (!what) return;
  closeMenu();
  fileAction(what, fileMenuPath);
};

// One key handler for both menus: arrows move, Esc and Tab close.
function onMenuKey(e) {
  const menu = e.currentTarget;
  const items = [...menu.querySelectorAll('button')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  else if (e.key === 'Escape' || e.key === 'Tab') { closeMenu(); menuReturn?.focus(); }
  else return;
  e.preventDefault();
  e.stopPropagation();
}
$('file-menu').addEventListener('keydown', onMenuKey);

// ---------- renaming ----------

let renaming = null;
function askRename(p) {
  if (p === state.path && state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  renaming = p;
  const name = baseName(p);
  const input = $('rename-input');
  input.value = name;
  $('rename-error').textContent = '';
  $('rename-dialog').showModal();
  // Select the name without its extension, as Explorer does.
  input.setSelectionRange(0, Math.max(0, name.lastIndexOf('.')) || name.length);
}

$('rename-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const from = renaming;
  try {
    const to = await window.api.renameFile(from, $('rename-input').value);
    $('rename-dialog').close();
    // Keep what Paperview remembers about the file under its new name.
    history_.stack = history_.stack.map((p) => (p === from ? to : p));
    const all = places();
    if (all[from]) { all[to] = all[from]; delete all[from]; localStorage.setItem(PLACES, JSON.stringify(all)); }
    const dir = state.root || dirName(to);
    if (await loadFiles(dir, Boolean(state.root))) renderList();
    if (from === state.path) await openPath(to, true);
    if ($('cards-dialog').open) drawCards();
  } catch (err) {
    $('rename-error').textContent = err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  }
});
$('rename-cancel').onclick = () => $('rename-dialog').close();

// ---------- dragging a file out ----------

// Starts a real file drag, so a file can be dropped into an email, a chat or Explorer.
function dragOut(e) {
  const p = e.target.closest('[draggable="true"]')?.dataset.drag;
  if (!p) return;
  e.preventDefault();
  window.api.startDrag(p);
}

// ---------- sort and refresh ----------

async function loadTimes(dir) {
  state.times = await busy(window.api.fileTimes(dir, state.files)).catch(() => ({}));
}

async function setSort(sort) {
  state.sort = sort;
  localStorage.setItem('sort', sort);
  $('btn-sort').textContent = sort === 'date' ? 'Newest' : 'A–Z';
  $('btn-sort').title = sort === 'date' ? 'Sorted by date modified, newest first. Click for A to Z.' : 'Sorted by name. Click for newest first.';
  const dir = state.root || (state.path && dirName(state.path));
  if (sort === 'date' && dir) await loadTimes(dir);
  renderList();
  if ($('cards-dialog').open) drawCards();
}

// The refresh button: read the folder again, as VS Code's Refresh Explorer does.
async function refreshFolder() {
  const dir = state.root || (state.path && dirName(state.path));
  if (!dir) return;
  $('btn-refresh').classList.add('spin');
  try {
    if (await loadFiles(dir, Boolean(state.root))) renderList();
  } finally {
    $('btn-refresh').classList.remove('spin');
  }
}

$('btn-sort').onclick = () => setSort(state.sort === 'date' ? 'name' : 'date');
$('btn-refresh').onclick = refreshFolder;
$('btn-collapse').onclick = collapseAll;
$('btn-sort').textContent = state.sort === 'date' ? 'Newest' : 'A–Z';
