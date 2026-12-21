// Files in the list and among the cards: the right-click menu (open with, show in Explorer,
// copy path, rename), new folders, sorting by date, and refreshing.

// ---------- the file menu ----------

// Opens a menu at (x, y), else under the row or card it's for.
let menuReturn = null;
function showMenu(menu, anchor, x, y) {
  menuReturn = document.activeElement;
  menu.hidden = false;
  const box = anchor.getBoundingClientRect();
  menu.style.left = Math.min(x ?? box.left + 24, innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = Math.min(y ?? box.bottom, innerHeight - menu.offsetHeight - 8) + 'px';
  menu.querySelector('li:not([hidden]) button').focus();
}

function closeMenu() {
  $('folder-menu').hidden = $('file-menu').hidden = true;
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

// Something picked stands for everything picked.
const pickedWith = (p) => (browsing() && cards.picked.has(p) ? [...cards.picked] : [p]);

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
    else if (what === 'cut') cut(pickedWith(p));
    else if (what === 'move') moveTo(pickedWith(p));
  } catch (e) {
    toast(plainError(e), 5000);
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

// ---------- renaming, and new folders ----------

const plainError = (err) => err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// Asks for a name. act gets it, and what it throws shows under the box.
let nameAct = null;
function askName(title, button, name, act) {
  nameAct = act;
  $('name-title').textContent = title;
  $('name-ok').textContent = button;
  $('name-error').textContent = '';
  const input = $('name-input');
  input.value = name;
  $('name-dialog').showModal();
  // Select the name without its extension, as Explorer does.
  input.setSelectionRange(0, Math.max(0, name.lastIndexOf('.')) || name.length);
}
$('name-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await nameAct($('name-input').value);
  } catch (err) {
    $('name-error').textContent = plainError(err);
  }
});
$('name-cancel').onclick = () => $('name-dialog').close();

function askRename(from) {
  if (from === state.path && state.stamps.length) return toast('Save or remove the items on this file first.', 4000);
  if (edit.files.get(from)?.dirty) return toast('Save your changes to this file first.', 4000);
  askName('Rename', 'Rename', baseName(from), async (name) => {
    await endEditing(from);
    const to = await window.api.renameFile(from, name);
    $('name-dialog').close();
    const open = state.path;
    followMove(from, to);
    renderList();
    drawTabs();
    if (from === open) await openPath(to, true);
    cards.listing = null;
    if (browsing()) redrawCards();
  });
}

// In the folder shown, or the one the keyboard is on in the list.
function askNewFolder() {
  const r = !browsing() && $('doc-list').contains(document.activeElement) ? tree.rows[tree.focus] : null;
  const dir = browsing() ? cards.dir : r?.folder ? folderPath(r.key) : fileFolder();
  if (!dir) return toast('Open a folder first.');
  askName(`New folder in "${baseName(trimSep(dir)) || dir}"`, 'Create', 'New folder', async (name) => {
    const made = await window.api.makeFolder(dir, name);
    $('name-dialog').close();
    showFolder(dir, { at: made });
  });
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
  if (browsing()) redrawCards();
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
