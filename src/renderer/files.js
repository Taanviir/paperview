// Files in the list and among the cards: the right-click menu (open with, show in Explorer,
// copy, rename), new folders, sorting by date, and refreshing.

// ---------- the file menu ----------

// Opens a menu at (x, y), else under the row or card it's for.
let menuReturn = null;
function showMenu(menu, anchor, x, y) {
  menuReturn = document.activeElement;
  menu.hidden = false;
  const box = anchor.getBoundingClientRect();
  menu.style.left = Math.min(x ?? box.left + 24, innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = Math.min(y ?? box.bottom, innerHeight - menu.offsetHeight - 8) + 'px';
  menuItems(menu)[0]?.focus();
}

const menuItems = (menu) => [...menu.querySelectorAll('button')].filter((b) => b.offsetParent);

// The keyboard goes back to where it was, or the closed menu would swallow the next key.
function closeMenu() {
  if (document.activeElement.closest('.menu')) menuReturn?.isConnected ? menuReturn.focus() : document.activeElement.blur();
  for (const menu of document.querySelectorAll('.menu')) menu.hidden = true;
}

// ---------- the toolbar and its menus ----------

// The toolbar holds what reading takes, and one button for what a file of this kind is most
// likely opened for. Saving shows once there's something to save; the rest is under More.
function updateTools() {
  const file = Boolean(state.path) && !browsing();
  document.body.classList.toggle('code-file', file && Boolean(state.view?.code) && !compare);
  const can = (file && CAN[state.kind]) || {};
  const editable = file && canEdit();
  const isPdf = file && state.kind === 'pdf' && showing() === 'file' && !compare && !docEl.querySelector('.pv-cannot');
  $('btn-edit').hidden = !isPdf && (!editable || state.data.length > FileTypes.EDIT_LIMIT);
  if (isPdf) {
    $('btn-edit').textContent = pdfEdit.on ? 'Done' : 'Edit';
    $('btn-edit').title = pdfEdit.on ? 'Back to reading (Ctrl+E)' : 'Edit this PDF (Ctrl+E)';
  } else if (pdfEdit.on) endPdfEdit();
  $('btn-diff').hidden = !file || kindOfChange(state.path) !== 'edited' || state.kind === 'media' || editActive();
  $('btn-diff').textContent = wantsDiff(state.path) ? 'Show file' : 'Show changes';
  state.view?.form?.allow(showing() === 'file');
  $('btn-save').hidden = !can.save || !notSaved();
  $('btn-save').title = `${can.save} (Ctrl+S)`;
  $('btn-edit-save').hidden = !(file && editActive() && edit.files.get(state.path).dirty);
  const paging = showing() === 'pages';
  $('more-file').hidden = !file || paging;
  $('btn-pages').hidden = state.kind !== 'pdf' || showing() !== 'file';
  $('btn-comments-pdf').hidden = state.kind !== 'pdf' || !remarks.items.length;
  drawPanel();
  drawSheetBar();
  $('btn-read').hidden = !canRead();
  if (!canRead()) stopReading();
  $('btn-find').hidden = $('btn-compare').hidden = $('btn-present').hidden = state.kind === 'media';
  if (state.view?.changes || state.kind === 'archive') $('btn-compare').hidden = true;
  $('btn-history').hidden = !file || !hasHistory();
  $('btn-web').hidden = state.kind !== 'html' || ['editor', 'changes'].includes(showing());
  $('btn-copy').hidden = state.kind !== 'image';
  $('btn-browser').hidden = state.kind !== 'html';
  $('btn-pdf').hidden = $('btn-print').hidden = !can.print;
  $('btn-present').hidden = !can.sign;
  $('tools-sign').hidden = !can.sign || Boolean(compare) || paging;
  $('btn-note').hidden = state.kind !== 'pdf';
  $('more-folder').hidden = !browsing();
}

function toggleMenu(menu, button) {
  if (menu.hidden) showMenu(menu, button);
  else closeMenu();
}
$('btn-more').onclick = () => toggleMenu($('more-menu'), $('btn-more'));
$('btn-side').onclick = () => toggleMenu($('side-menu'), $('btn-side'));
for (const id of ['more-menu', 'side-menu']) $(id).addEventListener('click', closeMenu);
$('btn-find').onclick = openFind;
$('btn-copy').onclick = () => fileAction('copy-image', state.path);
$('btn-print').onclick = () => printDoc();
$('btn-present').onclick = () => present();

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
const pickedWith = (p) => (tree.picked.has(p) ? [...tree.picked] : browsing() && cards.picked.has(p) ? [...cards.picked] : [p]);

let fileMenuPath = null;
function showFileMenu(filePath, anchor, x, y) {
  fileMenuPath = filePath;
  // For a script or program, its usual app would run it.
  $('file-menu').querySelector('[data-do="open"]').parentElement.hidden = kindOf(filePath) === 'other';
  $('file-menu').querySelector('[data-do="copy-image"]').parentElement.hidden = kindOf(filePath) !== 'image';
  // Of several picked, only what can be done to them all.
  const many = pickedWith(filePath).length;
  if (many > 1) for (const b of $('file-menu').querySelectorAll('[data-do]')) b.parentElement.hidden = !['cut', 'move', 'delete'].includes(b.dataset.do);
  else for (const what of ['show', 'copy', 'rename']) $('file-menu').querySelector(`[data-do="${what}"]`).parentElement.hidden = false;
  $('file-menu').querySelector('[data-do="delete"]').textContent = many > 1 ? `Delete ${many} items` : 'Delete';
  showMenu($('file-menu'), anchor, x, y);
}

async function fileAction(what, p) {
  try {
    if (what === 'open') await window.api.openDefault(p);
    else if (what === 'show') await window.api.showInFolder(p);
    else if (what === 'copy') { await window.api.copyPath(p); toast('Path copied.', 1500); }
    else if (what === 'copy-image') await copyImage(p);
    else if (what === 'rename') startRename(p);
    else if (what === 'delete') await deleteFiles(pickedWith(p));
    else if (what === 'cut') cut(pickedWith(p));
    else if (what === 'move') moveTo(pickedWith(p));
    else if (what === 'pin') await togglePin(p);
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

// One key handler for every menu: arrows move, Esc and Tab close. Other keys stop here,
// so ← and → don't step through files behind an open menu.
function onMenuKey(e) {
  e.stopPropagation();
  const menu = e.currentTarget;
  const items = menuItems(menu);
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  else if (e.key === 'Escape' || e.key === 'Tab') closeMenu();
  else return;
  e.preventDefault();
}
for (const menu of document.querySelectorAll('.menu')) menu.addEventListener('keydown', onMenuKey);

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

// Gives a file or folder another name in its folder. Throws if it can't have that one.
async function renamePath(from, name) {
  if (name === baseName(from) || !(await letGoOf([from]))) return;
  const to = await window.api.renameFile(from, name);
  const open = state.path;
  followMove(from, to);
  cards.listing = null;
  if (cards.dir && isAmong(cards.dir, [from])) cards.dir = movedPath(cards.dir, from, to);
  if (isAmong(open, [from])) await openPath(movedPath(open, from, to), true);
  renderList();
  drawPath();
  if (browsing()) redrawCards();
  followChanges(true);
  return to;
}

// In its row where there is one, else in a box.
function startRename(path) {
  const i = tree.rows.findIndex((r) => pathOf(r) === path);
  if (i >= 0 && !document.activeElement.closest('.card') && sidebarShown()) return renameRow(i);
  askName('Rename', 'Rename', baseName(path), async (name) => {
    await renamePath(path, name);
    $('name-dialog').close();
  });
}

function renameRow(i) {
  focusRow(i);
  const r = tree.rows[i], path = pathOf(r), li = drawn.get(i);
  const input = Object.assign(document.createElement('input'), { className: 'rename-row', value: baseName(path), spellcheck: false });
  input.setAttribute('aria-label', 'New name');
  tree.renaming = path;
  li.draggable = false;
  li.querySelector(r.folder ? '.name' : '.label').replaceWith(input);
  input.focus();
  input.setSelectionRange(0, (!r.folder && Math.max(0, input.value.lastIndexOf('.'))) || input.value.length);
  const end = async (name) => {
    if (tree.renaming !== path) return;
    tree.renaming = null;
    const to = name && await renamePath(path, name).catch((e) => toast(plainError(e), 5000));
    renderList();
    const now = tree.rows.findIndex((x) => pathOf(x) === (to || path));
    if (now >= 0) focusRow(now);
  };
  input.onblur = () => end(input.value.trim());
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') end(input.value.trim());
    else if (e.key === 'Escape') end('');
    else return;
    e.preventDefault();
  };
  for (const type of ['click', 'dblclick', 'contextmenu']) input.addEventListener(type, (e) => e.stopPropagation());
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

let timesTook = 0;  // ms, the last time
async function loadTimes(quiet = false) {
  const from = performance.now();
  const { files } = state;
  const asked = window.api.fileTimes(files, state.root);
  const found = await (quiet ? asked : busy(asked)).catch(() => []);
  state.times = Object.fromEntries(files.flatMap((f, i) => (found[i] ? [[f, found[i]]] : [])));
  timesTook = performance.now() - from;
}

async function setSort(sort) {
  state.sort = sort;
  localStorage.setItem('sort', sort);
  showSort();
  if (sort === 'date' && listDir()) await loadTimes();
  renderList();
  if (browsing()) redrawCards();
}

// The refresh button: read the folder again, as VS Code's Refresh Explorer does.
async function refreshFolder() {
  if (!listDir()) return;
  if (await loadFiles(listDir(), Boolean(state.root))) renderList();
  followChanges(true);
}

$('btn-sort').onclick = () => setSort(state.sort === 'date' ? 'name' : 'date');
$('btn-refresh').onclick = refreshFolder;
$('btn-collapse').onclick = collapseAll;
const showSort = () => ($('btn-sort').textContent = state.sort === 'date' ? 'Sort by name' : 'Sort by newest');
showSort();
