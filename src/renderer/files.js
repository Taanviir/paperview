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

// The bar over the file: at its start what can be done with a file of this kind, in the middle the page and the zoom,
// and at its end what goes for all. Saving shows once there's something to save; the rest is under More.
function updateTools() {
  const file = Boolean(state.path) && !browsing();
  document.body.classList.toggle('code-file', file && Boolean(state.view?.code) && !compare);
  const can = (file && CAN[state.kind]) || {};
  const editable = file && canEdit();
  $('tools').hidden = showing() === 'nothing' && !shows.list.length;
  // Beside another file or version, it's the comparison that's worked on.
  const single = !ownCompare();
  const isPdf = file && state.kind === 'pdf' && showing() === 'file' && !compare && !docEl.querySelector('.pv-cannot');
  if (!isPdf) endPdfEdit();
  $('btn-edit').hidden = !isPdf && (!editable || !single || state.data.length > FileTypes.EDIT_LIMIT);
  $('btn-diff').hidden = !file || kindOfChange(state.path) !== 'edited' || state.kind === 'media';
  state.view?.form?.allow(showing() === 'file');
  $('btn-save').hidden = !can.save || !(notSaved() || state.rotation);
  $('btn-save').title = `${can.save} (Ctrl+S)`;
  $('btn-edit-save').hidden = !(file && editActive() && edit.files.get(state.path).dirty);
  const paging = showing() === 'pages';
  $('more-file').hidden = !file || paging;
  $('btn-pages').hidden = state.kind !== 'pdf' || showing() !== 'file';
  // A PDF's own tools hold these.
  const signs = can.sign && !compare && !paging;
  $('btn-mark').hidden = !signs || state.kind === 'pdf';
  $('btn-note').hidden = state.kind !== 'pdf';
  if (!signs) showMarkBar(false);
  $('btn-comments-pdf').hidden = state.kind !== 'pdf' || remarks.items.every((i) => i.lost);
  drawPanel();
  drawTheBar();
  drawSheetBar();
  $('btn-read').hidden = !canRead();
  if (!canRead()) stopReading();
  $('btn-compare').hidden = state.kind === 'media';
  $('btn-find').hidden = !file || paging || ['media', 'image'].includes(state.kind) || Boolean(docEl.querySelector('.pv-cannot'));
  if (state.view?.changes || state.kind === 'archive') $('btn-compare').hidden = true;
  $('btn-history').hidden = !file || !hasHistory();
  $('btn-web').hidden = !file || state.kind !== 'html' || ['editor', 'changes'].includes(showing());
  $('btn-copy').hidden = state.kind !== 'image';
  $('btn-browser').hidden = state.kind !== 'html';
  $('btn-pdf').hidden = !can.print;
  $('btn-print').hidden = !can.print || paging || editActive();
  $('btn-turn').hidden = !file || showing() !== 'file' || !['image', 'pdf'].includes(state.kind);
  $('cards-new').hidden = !browsing();
  // Slides, and a PDF that looks like them. Shift+F5 works for the rest.
  $('btn-present').hidden = !can.sign || !(state.kind === 'pptx' || (state.kind === 'pdf' && pages().length > 1 && pages()[0].offsetWidth > pages()[0].offsetHeight));
  $('more-folder').hidden = !browsing();
  $('btn-sort').hidden = !state.root;
  $('btn-back').hidden = !alone.on || !alone.from || editActive();
  $('btn-back').lastElementChild.textContent = `Back to ${aloneFrom()}`;
  // For what Paperview only shows, the app that does the rest.
  $('btn-beside').hidden = !file || paging || editActive() || !single || gitDiff() || ['btn-compare', 'btn-diff', 'btn-history'].every((id) => $(id).hidden);
  const waiting = (file ? remarks.count : 0) + shows.list.length;
  $('btn-notes').hidden = !waiting;
  $('btn-notes').lastElementChild.textContent = waiting;
  $('btn-split').hidden = !file || paging;
  $('btn-usual').hidden = !file || showing() !== 'file' || kindOf(state.path) === 'other' || isDeleted(state.path) || ['btn-edit', 'btn-mark', 'btn-read', 'btn-web'].some((id) => !$(id).hidden);
}

function toggleMenu(menu, button) {
  if (menu.hidden) showMenu(menu, button);
  else closeMenu();
}
$('btn-more').onclick = () => toggleMenu($('more-menu'), $('btn-more'));
for (const id of ['more-menu', 'beside-menu']) $(id).addEventListener('click', closeMenu);
// With one thing to compare with, it's that.
$('btn-beside').onclick = () => {
  const there = [...$('beside-menu').children].filter((b) => !b.hidden);
  there.length === 1 ? there[0].onclick() : toggleMenu($('beside-menu'), $('btn-beside'));
};

$('btn-find').onclick = openFind;
$('btn-usual').onclick = () => fileAction('open', state.path);
$('btn-copy').onclick = () => fileAction('copy-image', state.path);
$('btn-print').onclick = () => printDoc();
$('btn-present').onclick = () => present();

// Something picked stands for everything picked.
const pickedWith = (p) => (tree.picked.has(p) ? [...tree.picked] : browsing() && cards.picked.has(p) ? [...cards.picked] : [p]);

let fileMenuPath = null;
function showFileMenu(filePath, anchor, x, y) {
  fileMenuPath = filePath;
  // For a script or program, its usual app would run it.
  $('file-menu').querySelector('[data-do="open"]').parentElement.hidden = kindOf(filePath) === 'other';
  $('file-menu').querySelector('[data-do="beside"]').parentElement.hidden = !state.path;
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
    if (what === 'beside') await openBeside(p);
    else if (what === 'open') { const to = await window.api.openDefault(p); if (to) toast(`Saved ${baseName(to)} in ${baseName(dirName(to))}, and opened it there.`, 5000); }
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

// The menu of what's on the page. groups: lists of { label, key, run }, with a line between them.
function showActs(groups, x, y) {
  $('page-menu').replaceChildren(...groups.filter((acts) => acts.length).map((acts) => {
    const group = document.createElement('div');
    group.role = 'group';
    group.append(...acts.map(({ label, key, run }) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', role: 'menuitem', textContent: label, onclick: () => { closeMenu(); run(); } });
      if (key) b.dataset.key = key;
      return b;
    }));
    return group;
  }));
  showMenu($('page-menu'), docEl, x, y);
}

// A right-click on a document: what can be done with the selection or the link under the pointer, then with the file.
viewer.addEventListener('contextmenu', (e) => {
  const at = showing();
  if (e.defaultPrevented || window.api.looking || !state.path || !['file', 'changes', 'comparison'].includes(at) || state.view?.media || e.target.closest('input, textarea, [contenteditable]')) return;
  e.preventDefault();
  const range = selectedText(), link = e.target.closest('a[href]')?.href, act = (what) => () => fileAction(what, state.path);
  const again = () => { if (range) { getSelection().removeAllRanges(); getSelection().addRange(range); } };
  showActs([
    [
      range && { label: 'Copy', key: 'Ctrl+C', run: () => { again(); document.execCommand('copy'); } },
      range && at === 'file' && state.kind === 'pdf' && { label: 'Highlight', run: () => { again(); addMark(); } },
      range && canRead() && { label: 'Read aloud', key: 'Ctrl+Shift+U', run: () => { again(); readAloud(); } },
      /^(https?|mailto):/i.test(link || '') && { label: 'Copy link', run: () => window.api.copyLink(link) },
    ].filter(Boolean),
    [
      { label: 'Find', key: 'Ctrl+F', run: openFind },
      at === 'file' && CAN[state.kind].print && { label: 'Print…', key: 'Ctrl+P', run: printDoc },
      at === 'file' && { label: 'Details', key: 'Ctrl+I', run: () => setInfo(true) },
    ].filter(Boolean),
    [
      kindOf(state.path) !== 'other' && { label: 'Open in its usual app', run: act('open') },
      { label: onLinux ? 'Show in folder' : 'Show in Explorer', key: 'Ctrl+Shift+E', run: act('show') },
      { label: 'Copy path', run: act('copy') },
    ].filter(Boolean),
  ], e.clientX, e.clientY);
});

// ---------- renaming, and new folders ----------

const plainError = (err) => err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// Asks for a name. act gets it, and what it throws shows under the box.
let nameAct = null;
function askName(title, button, name, act, isFolder = false) {
  nameAct = act;
  $('name-title').textContent = title;
  $('name-ok').textContent = button;
  $('name-error').textContent = '';
  const input = $('name-input');
  input.value = name;
  $('name-dialog').showModal();
  // Select a file's name without its extension, as Explorer does.
  input.setSelectionRange(0, (!isFolder && Math.max(0, name.lastIndexOf('.'))) || name.length);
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
  await followMoves([{ from, to }]);
  return to;
}

// In its row where there is one, else in a box.
function startRename(path) {
  const i = tree.rows.findIndex((r) => pathOf(r) === path);
  if (i >= 0 && !document.activeElement.closest('.card') && sidebarShown()) return renameRow(i);
  askName('Rename', 'Rename', baseName(path), async (name) => {
    await renamePath(path, name);
    $('name-dialog').close();
  }, (tree.rows[i] || cards.items.find((it) => it.path === path))?.folder);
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
  const dir = browsing() ? cards.dir : r?.folder ? pathOf(r) : fileFolder();
  if (!dir) return toast('Open a folder first.');
  askName(`New folder in "${baseName(trimSep(dir)) || dir}"`, 'Create', 'New folder', async (name) => {
    const made = await window.api.makeFolder(dir, name);
    $('name-dialog').close();
    showFolder(dir, { at: made });
  });
}

// ---------- sort and refresh ----------

let timesTook = 0;  // ms, the last time
let timesSeq = 0;
async function loadTimes(quiet = false) {
  const from = performance.now();
  const { files } = state, seq = ++timesSeq;
  const asked = window.api.fileTimes(files, state.root);
  const found = await (quiet ? asked : busy(asked)).catch(() => []);
  if (seq !== timesSeq) return;  // another folder's are asked for since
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

$('btn-sort').onclick = () => setSort(state.sort === 'date' ? 'name' : 'date');
$('btn-refresh').onclick = rereadFolder;
const showSort = () => ($('btn-sort').textContent = state.sort === 'date' ? 'Sort by name' : 'Sort by newest');
showSort();
