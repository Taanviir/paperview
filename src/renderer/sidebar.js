// The file list: the folder tree, hiding folders, opening folders, showing and resizing.

// The sidebar: a folder tree under the opened folder (or the open file's own folder).
// Folders come first, then files, both in natural order. Any folder can be folded; opening
// a file unfolds the folders above it, as VS Code does. The filter shows only folders with
// matches, all expanded.
//
// A folder can hold tens of thousands of files, so the tree is kept as data (tree.rows)
// and only the rows in view are drawn, each 28px high. Laying out every row made each
// resize and each rebuild take hundreds of milliseconds.
const ROW = 28;
const tree = { rows: [], focus: -1, shown: null };  // shown: the open file last scrolled to

// What the filter holds. It opens every folder with a match, so folding waits until it's clear.
const filterText = () => (state.root ? $('doc-filter').value.trim().toLowerCase() : '');

function renderList() {
  $('btn-filter').hidden = !state.root;
  if (!state.root) $('doc-filter').hidden = true;
  const dir = listDir();
  $('btn-browse').hidden = !dir;
  $('side-title').textContent = dir ? baseName(trimSep(dir)) || dir : 'Open';
  $('btn-side').title = state.root ? `${state.root}\n${state.reading ? 'Reading…' : `${state.files.length.toLocaleString()} files`}` : '';

  const query = filterText();
  $('btn-collapse').disabled = Boolean(query);
  const top = folderTree(state.files, listRoot(), query);

  // Only open folders are walked, so folding a big folder makes this cheap.
  const rows = [];
  (function walk(node, depth, prefix) {
    const size = node.dirs.size + node.files.length;  // for screen readers, which see only the rows drawn
    let pos = 0;
    for (const [name, child] of node.dirs) {
      const key = prefix ? prefix + '/' + name : name;
      const open = Boolean(query) || !state.collapsed.has(key);
      rows.push({ folder: true, depth, key, name, open, pos: ++pos, size });
      if (open) walk(child, depth + 1, key);
    }
    for (const f of node.files) rows.push(Object.assign(f, { pos: ++pos, size }));
  })(top, 0, '');

  const list = $('doc-list');
  const hadFocus = list.contains(document.activeElement);
  const focused = tree.rows[tree.focus];
  tree.rows = rows;
  const here = browsing() && !follow.path ? 'folder ' + cards.dir : herePath();
  const current = rows.findIndex(isCurrentRow);
  const opened = here !== tree.shown;
  // The row that takes Tab focus: the one that had it, else the open file, else the
  // first. When another file opens, focus on a file moves to it, so stepping with ← →
  // carries it along.
  const same = focused ? rows.findIndex((r) => r.key === focused.key) : -1;
  const keep = same >= 0 && (focused.folder || !opened || current < 0);
  tree.focus = keep ? same : current >= 0 ? current : rows.length ? 0 : -1;
  list.dataset.empty = rows.length ? '' : state.root ? (query ? 'No matches.' : 'No files here.') : '';
  list.style.height = (rows.length || (list.dataset.empty ? 1 : 0)) * ROW + 'px';
  // Only for a newly opened file: any other redraw leaves the list where the user put it.
  if (opened && current >= 0) scrollRowIntoView(current);
  if (current >= 0 || !here) tree.shown = here;
  drawRows(true);
  if (hadFocus) drawn.get(tree.focus)?.focus({ preventScroll: true });
  lookAhead();
  if (browsing() && cards.files !== state.files) redrawCards();
}

// The row of what's in the window: the open file, or the folder being browsed.
const isCurrentRow = (r) => (browsing() && !follow.path ? r.folder && r.key === cards.key : r.path === herePath());

// Each file's path below root in lower case, for searching, kept until the files change.
const lowerCache = new WeakMap();
function lowerPaths(files, root) {
  let known = lowerCache.get(files);
  if (known?.root !== root) lowerCache.set(files, (known = { root, paths: files.map((f) => f.slice(root.length + 1).toLowerCase()) }));
  return known.paths;
}

// The files as a tree of folders, each sorted once. Rebuilt only when the files, the
// opened folder or the filter change; folding and opening files reuse it. The whole tree is
// kept beside the filtered one.
let treeCache = {}, wholeTree = {};
function folderTree(files, root, query) {
  const { sort, times } = state;
  const fits = (t) => t.files === files && t.root === root && t.query === query && t.sort === sort && t.times === times;
  if (fits(wholeTree)) treeCache = wholeTree;
  if (fits(treeCache)) return treeCache.top;
  const byDate = sort === 'date';
  const top = { dirs: new Map(), files: [], count: 0 };
  for (const name of state.stubs) if (!query) top.dirs.set(name, { dirs: new Map(), files: [] });
  // Taken from the whole tree, by name, what matches is in order already.
  const sorted = query && !byDate && folderTree(files, root, '') && treeCache.order;
  const from = sorted || files;
  const lower = query && lowerPaths(from, root);
  let last, node;  // files of one folder mostly come together
  from.forEach((f, i) => {
    if (query && !lower[i].includes(query)) return;
    const cut = Math.max(f.lastIndexOf('\\'), f.lastIndexOf('/'));
    const dir = f.slice(root.length + 1, Math.max(cut, root.length + 1));
    if (dir !== last) {
      node = top;
      for (const part of dir ? dir.split(/[\\/]/) : []) {
        let child = node.dirs.get(part);
        if (!child) node.dirs.set(part, (child = { dirs: new Map(), files: [], count: 0 }));
        node = child;
      }
      last = dir;
    }
    const name = f.slice(cut + 1);
    const dot = name.lastIndexOf('.');
    node.files.push({ folder: false, key: f, path: f, name: dot > 0 ? name.slice(0, dot) : name, ext: dot > 0 ? name.slice(dot) : '', full: name });
  });
  // How many files are below each folder. By date: newest first, and folders by their newest
  // file, so recent work rises to the top at every level. Ties and unknown times fall back
  // to the name.
  const time = (f) => times[f.path] || 0;
  (function sum(node) {
    const stub = !('count' in node);
    let count = node.files.length;
    node.latest = 0;
    if (byDate) for (const f of node.files) node.latest = Math.max(node.latest, time(f));
    for (const child of node.dirs.values()) {
      count += sum(child);
      node.latest = Math.max(node.latest, child.latest);
    }
    if (!stub) node.count = count;
    return count;
  })(top);
  // order: every file in the order the tree shows them with all folders open.
  const order = [];
  (function walk(node, depth) {
    if (!sorted) {
      node.dirs = new Map([...node.dirs].sort((a, b) => (byDate && b[1].latest - a[1].latest) || byName(a[0], b[0])));
      node.files.sort((a, b) => (byDate && time(b) - time(a)) || byName(a.full, b.full));
    }
    for (const child of node.dirs.values()) walk(child, depth + 1);
    for (const f of node.files) { f.depth = depth; order.push(f.path); }
  })(top, 0);
  treeCache = { files, root, query, sort, times, top, order };
  if (!query) wholeTree = treeCache;
  return top;
}

function rowElement(r, i) {
  const li = document.createElement('li');
  li.className = r.folder ? 'folder' : 'file';
  li.style.setProperty('--depth', r.depth);
  li.style.top = i * ROW + 'px';
  li.dataset.index = i;
  li.role = 'treeitem';
  li.setAttribute('aria-level', r.depth + 1);
  li.setAttribute('aria-posinset', r.pos);
  li.setAttribute('aria-setsize', r.size);
  li.tabIndex = i === tree.focus ? 0 : -1;
  li.title = r.folder ? r.key : r.path;
  if (!r.folder) {
    li.draggable = true;
    li.dataset.drag = r.path;
  }
  if (r.folder) {
    li.setAttribute('aria-expanded', r.open);
    li.innerHTML = `${icon('chevron', 'chev')}<span class="name"></span>`;
    li.querySelector('.name').textContent = r.name;
    li.dataset.folder = folderPath(r.key);
    li.draggable = true;
    li.dataset.drag = li.dataset.folder;
    if (state.root) li.append(hideButton(r.name));
  } else {
    li.innerHTML = `${icon(iconOf(r.path), 'kind')}<span class="label"><span class="name"></span><span class="ext"></span></span>`;
    li.querySelector('.name').textContent = r.name;
    li.querySelector('.ext').textContent = r.ext;
  }
  if (isCurrentRow(r)) li.classList.add('current');
  if (moving.cut.has(li.dataset.drag)) li.classList.add('cut');
  return li;
}

// Draws the rows in view plus a screen's worth either side, and the focused row wherever
// it is, so Tab always has a row to land on. As in VS Code's list, scrolling only adds the
// rows coming into view and removes the ones leaving; rebuild redraws all after a change.
const drawn = new Map();  // row index -> its <li>
function drawRows(rebuild = false) {
  const side = $('side-list');
  const list = $('doc-list');
  if (rebuild) {
    drawn.clear();
    list.replaceChildren();
  }
  const from = Math.max(0, Math.floor((side.scrollTop - list.offsetTop) / ROW) - 30);
  const to = Math.min(tree.rows.length, Math.ceil((side.scrollTop + side.clientHeight - list.offsetTop) / ROW) + 30);
  const want = (i) => (i >= from && i < to) || i === tree.focus;
  for (const [i, li] of drawn) if (!want(i)) { li.remove(); drawn.delete(i); }
  const add = [];
  for (let i = from; i < to; i++) if (!drawn.has(i)) add.push(i);
  if (tree.focus >= 0 && !drawn.has(tree.focus) && !add.includes(tree.focus)) add.push(tree.focus);
  for (const i of add) {
    const li = rowElement(tree.rows[i], i);
    drawn.set(i, li);
    list.append(li);
  }
  for (const [i, li] of drawn) li.tabIndex = i === tree.focus ? 0 : -1;
}

function scrollRowIntoView(i) {
  const side = $('side-list');
  const y = $('doc-list').offsetTop + i * ROW;
  if (y < side.scrollTop + ROW) side.scrollTop = y - ROW;
  else if (y + ROW > side.scrollTop + side.clientHeight - ROW) side.scrollTop = y + 2 * ROW - side.clientHeight;
}

function focusRow(i) {
  if (!tree.rows[i]) return;
  tree.focus = i;
  scrollRowIntoView(i);
  drawRows();
  $('doc-list').querySelector(`[data-index="${i}"]`)?.focus({ preventScroll: true });
}

// A click or Enter on a row shows it: the file, or what's in the folder. On a folder
// that's already shown, it folds or unfolds.
function activateRow(i) {
  const r = tree.rows[i];
  if (!r) return;
  tree.focus = i;
  stopFollowing();
  if (r.folder) {
    if (isCurrentRow(r)) return foldRow(i);
    if (!filterText()) state.collapsed.delete(r.key);
    showFolder(folderPath(r.key), { focus: false });
  } else if (r.path !== state.path) {
    openPath(r.path);
  } else if (browsing()) {
    leaveFolder();
  } else {
    keepTab();
  }
}

function foldRow(i) {
  const r = tree.rows[i];
  if (!r?.folder || filterText()) return;
  tree.focus = i;
  if (state.collapsed.has(r.key)) state.collapsed.delete(r.key);
  else state.collapsed.add(r.key);
  renderList();
}

// Files show as the arrows reach them. With the key held down, the highlight moves at every
// press and the files keep up as well as they can: quick kinds show in passing, the rest,
// which stop the window while they're drawn, only where the key is let go.
// path: where the arrows are, until that file shows. opening: the one being opened.
const follow = { path: null, opening: null, timer: 0, forward: true };
const QUICK = new Set(['text', 'image', 'other']);
const herePath = () => follow.path || state.path;

function stopFollowing() {
  clearTimeout(follow.timer);
  follow.path = follow.opening = null;
}

function lookAt(path, held = false) {
  clearTimeout(follow.timer);
  follow.path = path;
  if (!held) return openFollowed();
  markHere();
  if (!sidebarShown()) toast(baseName(path), 700);
  if (!follow.opening && QUICK.has(kindOf(path))) openFollowed();
  follow.timer = setTimeout(openFollowed, 120);  // for when the key's release goes unseen
}

async function openFollowed() {
  clearTimeout(follow.timer);
  const { path } = follow;
  if (!path || follow.opening === path) return;
  follow.opening = path;
  if (path !== state.path) await openPath(path);
  else if (browsing()) leaveFolder();
  if (follow.opening !== path) return;
  follow.opening = null;
  if (follow.path !== path) return;
  follow.path = null;
  if (state.path !== path) renderList();  // it didn't open: the highlight goes back
}

// Moves the highlight without drawing the list again.
function markHere() {
  const i = tree.rows.findIndex(isCurrentRow);
  if (i < 0) return;
  scrollRowIntoView(i);
  drawRows();
  for (const [j, li] of drawn) li.classList.toggle('current', j === i);
}

function stepTo(i, held) {
  if (!tree.rows[i]) return;
  follow.forward = i > tree.focus;
  focusRow(i);
  const r = tree.rows[i];
  // Opening another file would drop items not saved yet, or end a comparison.
  if (r.folder || state.stamps.length || compare) return stopFollowing();
  lookAt(r.path, held);
}

// Arrow keys in the file list: up and down move and show the file they reach, Enter opens
// a folder or keeps the file's tab, Space folds. On a folder, right and left unfold and fold it; on a file they step to the next or previous file, as everywhere
// else. Typing a letter jumps to the next row starting with it.
function onTreeKey(e) {
  const li = e.target.closest('[role=treeitem]');
  if (!li) return;
  const rows = tree.rows;
  const i = Number(li.dataset.index);
  const r = rows[i];
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !r.folder) {
    e.preventDefault();
    return openInNewTab(r.path);
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.key) {
    case 'ArrowDown': stepTo(i + 1, e.repeat); break;
    case 'ArrowUp': i === 0 && !$('doc-filter').hidden ? focusFilter() : stepTo(i - 1, e.repeat); break;
    case 'Home': stepTo(0); break;
    case 'End': stepTo(rows.length - 1); break;
    case 'PageDown': stepTo(Math.min(rows.length - 1, i + 10), e.repeat); break;
    case 'PageUp': stepTo(Math.max(0, i - 10), e.repeat); break;
    // Enter again on the folder shown goes into it.
    case 'Enter': isCurrentRow(r) && r.folder ? focusCard() : activateRow(i); break;
    case ' ': r.folder ? foldRow(i) : activateRow(i); break;
    case 'ContextMenu': r.folder ? showFolderMenu(r, li) : showFileMenu(r.path, li); break;
    case 'F10': if (!e.shiftKey) return; r.folder ? showFolderMenu(r, li) : showFileMenu(r.path, li); break;
    case 'ArrowRight':
      if (!r.folder) return;
      if (!r.open) foldRow(i);
      else if (rows[i + 1]?.depth > r.depth) focusRow(i + 1);
      break;
    case 'ArrowLeft': {
      if (!r.folder) return;
      if (r.open && !filterText()) foldRow(i);
      else focusRow(rows.slice(0, i).findLastIndex((x) => x.depth < r.depth));
      break;
    }
    default: {
      if (e.key.length !== 1 || !/\S/.test(e.key)) return;
      const k = e.key.toLowerCase();
      const order = [...rows.keys()].slice(i + 1).concat([...rows.keys()].slice(0, i));
      const hit = order.find((j) => rows[j].name.toLowerCase().startsWith(k));
      if (hit !== undefined) stepTo(hit, e.repeat);
    }
  }
  e.preventDefault();
  e.stopPropagation();
}

// ---------- hiding folders ----------

// Folders the user hid from the file list: every folder with a name ("dist", "venv"), or
// one folder by its full path. They're skipped when a folder is read, so hiding a big
// one also makes opening its parent faster.
function hiddenFolders() {
  try {
    const h = JSON.parse(localStorage.getItem('hiddenFolders'));
    return { names: h?.names || [], paths: h?.paths || [] };
  } catch {
    return { names: [], paths: [] };
  }
}

const saveHidden = (h) => localStorage.setItem('hiddenFolders', JSON.stringify(h));

// The path of a folder row, from the opened folder and the row's key ("a/b").
const folderPath = (key) => (key ? [listRoot(), ...key.split('/')].join('\\') : listDir());

// Folders the list always skips, as skipDir in main.js.
const isSystemFolder = (name) => /^[.$]/.test(name) || name === 'node_modules';

// The entries that hide this very folder: [kind, value] as in hiddenFolders().
function hiddenBy(name, path) {
  const h = hiddenFolders();
  const same = (kind, x) => h[kind].filter((v) => v.toLowerCase() === x.toLowerCase()).map((v) => [kind, v]);
  return [...same('names', name), ...same('paths', path)];
}

// A file the card view can open that the list leaves out.
const isLeftOut = (f) => isHiddenFile(f, hiddenFolders())
  || f.slice(listRoot().length + 1).split(/[\\/]/).slice(0, -1).some(isSystemFolder);

function isHiddenFile(f, h) {
  const lower = f.toLowerCase();
  if (h.paths.some((p) => lower.startsWith(p.toLowerCase() + '\\'))) return true;
  const dirs = f.slice(trimSep(state.root || '').length + 1).split(/[\\/]/).slice(0, -1);
  return dirs.some((d) => h.names.some((n) => n.toLowerCase() === d.toLowerCase()));
}

function hideFolder(how, r, fromCards = false) {
  const h = hiddenFolders();
  const at = tree.rows.findIndex((x) => x.folder && x.key === r.key);
  const wasHidden = state.path && state.root && isHiddenFile(state.path, h);
  if (how === 'name' && !h.names.some((n) => n.toLowerCase() === r.name.toLowerCase())) h.names.push(r.name);
  if (how === 'path') h.paths.push(folderPath(r.key));
  saveHidden(h);
  state.files = state.files.filter((f) => !isHiddenFile(f, h));
  if (state.path && state.root && !wasHidden && isHiddenFile(state.path, h) && !edit.files.has(state.path)) closeFile();
  renderList();
  // On to the row that took its place, so several can be hidden in a row by keyboard.
  if (!fromCards) {
    focusRow(Math.min(Math.max(0, at), tree.rows.length - 1));
  }
  toast((how === 'name' ? `Folders named "${r.name}" are hidden.` : `"${r.name}" is hidden.`) + ' Ctrl+Alt+H shows hidden folders.', 3500);
}

async function showHiddenAgain(kind, value) {
  const h = hiddenFolders();
  h[kind] = h[kind].filter((x) => x !== value);
  saveHidden(h);
  if (state.root && (await loadFiles(state.root, true))) renderList();
}

// The menu for a folder ({ name, key }), from the file list or the card view. place: the
// one the list or the cards are of, which stays where it is.
function showFolderMenu(r, anchor, x, y) {
  if (!r?.folder) return;
  const menu = $('folder-menu');
  const path = r.path || folderPath(r.key);
  for (const b of menu.querySelectorAll('[data-how]')) b.parentElement.hidden = !state.root || r.key === null || r.system || Boolean(r.by?.length);
  for (const b of menu.querySelectorAll('[data-do="cut"], [data-do="move"]')) b.parentElement.hidden = Boolean(r.place);
  menu.querySelector('[data-do="pin"]').textContent = pinOf(path) < 0 ? 'Pin to sidebar' : 'Unpin from sidebar';
  menu.querySelector('[data-how="path"]').textContent = `Hide "${r.name}"`;
  menu.querySelector('[data-how="name"]').textContent = `Hide every folder named "${r.name}"`;
  menu.onclick = (e) => {
    const { how, do: what } = e.target.closest('button')?.dataset || {};
    if (!how && !what) return;
    closeMenu();
    if (what) return fileAction(what, path);
    const card = browsing() ? cards.items.indexOf(r) : -1;
    if (card >= 0) hideCardFolder(card, how);
    else hideFolder(how, r);
  };
  showMenu(menu, anchor, x, y);
}

function focusFilter() {
  if (!state.root) return focusRow(Math.max(0, tree.focus));
  setSidebar(true);
  $('doc-filter').hidden = false;
  $('btn-filter').setAttribute('aria-pressed', true);
  $('doc-filter').focus();
  $('doc-filter').select();
}

function closeFilter() {
  const had = filterText();
  $('doc-filter').value = '';
  $('doc-filter').hidden = true;
  $('btn-filter').setAttribute('aria-pressed', false);
  if (had) renderList();
}

// In the filter: Down goes into the list, Enter opens the first match, Esc clears it, then puts it away.
function onFilterKey(e) {
  const filter = $('doc-filter');
  if (e.key === 'ArrowDown' && tree.rows.length) focusRow(0);
  else if (e.key === 'Enter') activateRow(tree.rows.findIndex((r) => !r.folder));
  else if (e.key === 'Escape' && filter.value) { filter.value = ''; renderList(); }
  else if (e.key === 'Escape') { closeFilter(); focusRow(Math.max(0, tree.focus)); }
  else return;
  e.preventDefault();
  e.stopPropagation();
}

// The files before and after the open one, in the order the sidebar shows them (filter
// included). Files in folded folders are skipped, even when the open file is one of them.
function neighbours(path = state.path) {
  const near = state.beside.indexOf(path);
  if (near >= 0) return { prev: state.beside[near - 1] || null, next: state.beside[near + 1] || null };
  const shown = new Set(tree.rows.filter((r) => !r.folder).map((r) => r.path));
  const order = treeCache.order || [];
  const i = order.indexOf(path);
  if (i < 0) return { prev: null, next: null };
  let prev = null, next = null;
  for (let j = i - 1; j >= 0 && !prev; j--) if (shown.has(order[j])) prev = order[j];
  for (let j = i + 1; j < order.length && !next; j++) if (shown.has(order[j])) next = order[j];
  return { prev, next };
}

// Folds every folder, nested ones too, as VS Code's Collapse Folders does.
function collapseAll() {
  (function walk(node, prefix) {
    for (const [name, child] of node.dirs) {
      const key = prefix ? prefix + '/' + name : name;
      state.collapsed.add(key);
      walk(child, key);
    }
  })(folderTree(state.files, listRoot(), ''), '');
  renderList();
}

// Unfolds the folders above a file, so opening it shows it in the list.
function reveal(path) {
  if (!state.root || !isInside(path, state.root)) return;
  const parts = path.slice(trimSep(state.root).length + 1).split(/[\\/]/).slice(0, -1);
  for (let n = 1; n <= parts.length; n++) state.collapsed.delete(parts.slice(0, n).join('/'));
}

function stepFile(delta, held = false) {
  if (held && state.stamps.length) return;  // opening another file asks about them
  const target = neighbours(herePath())[delta < 0 ? 'prev' : 'next'];
  follow.forward = delta > 0;
  if (target) lookAt(target, held);
}

// quiet: the list follows something else, such as the last session or a file. A folder that's
// gone or no longer allowed is simply skipped, and a hidden list stays hidden.
async function openFolder(dir, quiet = false) {
  if (!dir) return;
  const unreadable = () => quiet || toast('That folder could not be read.');
  // What's right in it comes at once. The rest usually does too; if it takes longer than a
  // blink, the top level shows meanwhile.
  let whole;
  const reading = loadFiles(dir, true).then((r) => (whole = { listed: r }));
  const seq = listSeq;
  await Promise.race([reading, new Promise((r) => setTimeout(r, 120))]);
  let top;
  if (!whole) top = await window.api.listFolder(dir);
  if (seq !== listSeq) return;
  if (whole ? !whole.listed : !top) return unreadable();
  if (!whole) {
    state.files = top.files.map((n) => trimSep(dir) + '\\' + n);
    state.reading = true;
    state.stubs = top.dirs.filter((n) => !isSystemFolder(n) && !hiddenBy(n, trimSep(dir) + '\\' + n).length);
    reading.then(() => whole.listed && restRead(!quiet));
  }
  state.root = dir;
  if (!quiet) setSidebar(true);
  state.collapsed = new Set(state.stubs);
  tree.shown = null;
  closeFilter();
  renderList();
  if (!quiet) showFolder(dir);
}

// A big folder has been read to the end. Its folders stay folded: there are too many to
// show them all open.
function restRead(fold) {
  if (fold) {
    (function walk(node, prefix) {
      for (const [name, child] of node.dirs) {
        if (prefix) state.collapsed.add(prefix + name);
        walk(child, prefix + name + '/');
      }
    })(folderTree(state.files, listRoot(), ''), '');
    if (state.path) reveal(state.path);
    if (browsing() && cards.key) reveal(cards.dir);
  }
  renderList();
}

const readRest = (dir) => loadFiles(dir, true).then((listed) => listed && renderList());

const openAny = async (p) => ((await window.api.isFolder(p)) ? openFolder(p) : openAndList(p));

// Opens a file that may be from anywhere: Explorer, a drop, a tab. If the list doesn't hold
// it, the list goes to the folder it had with that file before, else to the file's own.
async function openAndList(path, open = openPath) {
  const ok = await open(path);
  if (!ok || path !== state.path || !state.root || isInside(path, state.root)) return ok;
  const before = history_.roots.get(path);
  await openFolder(before && isInside(path, before) ? before : dirName(path), true);
  if (path === state.path) history_.roots.set(path, state.root);
  return ok;
}

// ---------- the file list: showing, hiding, resizing ----------

const SIDEBAR_WIDTH = 250;
function setSidebar(shown) {
  document.body.classList.toggle('side-hidden', !shown);
  $('btn-sidebar').setAttribute('aria-pressed', shown);
  localStorage.setItem('sidebarHidden', shown ? '' : '1');
}
const sidebarShown = () => !document.body.classList.contains('side-hidden');

// Set on the sidebar itself: a variable on <body> would restyle the whole page each move.
function setSidebarWidth(w, keep = true) {
  w = Math.round(Math.min(Math.max(w, 180), Math.min(560, innerWidth - 320)));
  $('sidebar').style.setProperty('--side-w', w + 'px');
  if (keep) localStorage.setItem('sidebarWidth', w);
}

(function setupSidebar() {
  setSidebarWidth(Number(localStorage.getItem('sidebarWidth')) || SIDEBAR_WIDTH);
  setSidebar(!localStorage.getItem('sidebarHidden'));
  // No animation on the first paint, only when toggled.
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('animate')));
  const edge = $('sidebar-edge');
  edge.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    edge.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const left = $('sidebar').getBoundingClientRect().left;
    const move = (ev) => setSidebarWidth(ev.clientX - left, false);
    edge.addEventListener('pointermove', move);
    edge.addEventListener('pointerup', (ev) => {
      edge.removeEventListener('pointermove', move);
      document.body.classList.remove('resizing');
      setSidebarWidth(ev.clientX - left);
    }, { once: true });
  });
  edge.addEventListener('dblclick', () => setSidebarWidth(SIDEBAR_WIDTH));
  edge.tabIndex = 0;
  edge.addEventListener('keydown', (e) => {
    const w = $('sidebar').offsetWidth;
    if (e.key === 'ArrowLeft') setSidebarWidth(w - 20);
    else if (e.key === 'ArrowRight') setSidebarWidth(w + 20);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
})();

function confirmDiscard() {
  return !state.stamps.length || confirm('You have added items that are not saved. Discard them?');
}

const openPicker = () => window.api.showPicker(listDir());
