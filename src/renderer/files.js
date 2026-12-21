// Files in the list and the card view: the right-click menu (open with, show in Explorer,
// copy path, rename), dragging a file out to another app, sorting by date, and refreshing.

// ---------- the file menu ----------

// Opens a menu at (x, y), else under the row or card it's for. From the card view it has
// to live in that dialog: a modal dialog blocks everything outside.
let menuReturn = null;
function showMenu(menu, anchor, x, y) {
  menuReturn = document.activeElement;
  (anchor.closest('dialog') || document.body).append(menu);
  menu.hidden = false;
  const box = anchor.getBoundingClientRect();
  menu.style.left = Math.min(x ?? box.left + 24, innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = Math.min(y ?? box.bottom, innerHeight - menu.offsetHeight - 8) + 'px';
  menu.querySelector('li:not([hidden]) button').focus();
}

function closeMenu() {
  for (const menu of [$('folder-menu'), $('file-menu')]) {
    menu.hidden = true;
    if (menu.parentElement !== document.body) document.body.append(menu);
  }
}

// The eye on a folder that hides it with one click.
function hideButton(name, hidden = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'hide';
  b.tabIndex = -1;
  b.title = hidden ? 'Stop hiding this folder (Ctrl+H)' : 'Hide this folder (Ctrl+H)';
  b.setAttribute('aria-label', (hidden ? 'Stop hiding ' : 'Hide ') + name);
  b.innerHTML = icon(hidden ? 'eye' : 'eyeOff');
  return b;
}

let fileMenuPath = null;
function showFileMenu(filePath, anchor, x, y) {
  fileMenuPath = filePath;
  // For a script or program, its usual app would run it.
  $('file-menu').querySelector('[data-do="open"]').parentElement.hidden = kindOf(filePath) === 'other';
  showMenu($('file-menu'), anchor, x, y);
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

// One key handler for both menus: arrows move, Esc and Tab close. Other keys stop here,
// so ← and → don't step through files behind an open menu.
function onMenuKey(e) {
  e.stopPropagation();
  const menu = e.currentTarget;
  const items = [...menu.querySelectorAll('li:not([hidden]) button')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  else if (e.key === 'Escape' || e.key === 'Tab') { closeMenu(); menuReturn?.focus(); }
  else return;
  e.preventDefault();
}
$('file-menu').addEventListener('keydown', onMenuKey);
$('folder-menu').addEventListener('keydown', onMenuKey);

// ---------- renaming ----------

let renaming = null;
function askRename(p) {
  if (p === state.path && state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  if (edit.files.get(p)?.dirty) return toast('Save your changes to this file first.', 4000);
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
  await endEditing(from);
  try {
    const to = await window.api.renameFile(from, $('rename-input').value);
    $('rename-dialog').close();
    // Keep what Paperview remembers about the file under its new name.
    history_.stack = history_.stack.map((p) => (p === from ? to : p));
    renameTab(from, to);
    const all = places();
    if (all[from]) { all[to] = all[from]; delete all[from]; localStorage.setItem(PLACES, JSON.stringify(all)); }
    if (await loadFiles(state.root || dirName(to), Boolean(state.root))) renderList();
    if (from === state.path) await openPath(to, true);
    cards.listing = null;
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

async function loadTimes() {
  state.times = await busy(window.api.fileTimes(state.files)).catch(() => ({}));
}

async function setSort(sort) {
  state.sort = sort;
  localStorage.setItem('sort', sort);
  $('btn-sort').textContent = sort === 'date' ? 'Newest' : 'A–Z';
  $('btn-sort').title = sort === 'date' ? 'Sorted by date modified, newest first. Click for A to Z.' : 'Sorted by name. Click for newest first.';
  if (sort === 'date' && listDir()) await loadTimes();
  renderList();
  if ($('cards-dialog').open) drawCards();
}

// The refresh button: read the folder again, as VS Code's Refresh Explorer does.
async function refreshFolder() {
  if (!listDir()) return;
  $('btn-refresh').classList.add('spin');
  try {
    if (await loadFiles(listDir(), Boolean(state.root))) renderList();
  } finally {
    $('btn-refresh').classList.remove('spin');
  }
}

$('btn-sort').onclick = () => setSort(state.sort === 'date' ? 'name' : 'date');
$('btn-refresh').onclick = refreshFolder;
$('btn-collapse').onclick = collapseAll;
$('btn-sort').textContent = state.sort === 'date' ? 'Newest' : 'A–Z';
