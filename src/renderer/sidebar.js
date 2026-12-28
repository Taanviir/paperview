// The file list: the folder tree, hiding folders, opening folders, showing and resizing.

// The sidebar: a folder tree under the opened folder (or the open file's own folder).
// Folders come first, then files, both in natural order. Any folder can be folded; opening
// a file unfolds the folders above it, as VS Code does.
//
// A folder can hold tens of thousands of files, so the tree is kept as data (tree.rows)
// and only the rows in view are drawn, each 28px high. Laying out every row made each
// resize and each rebuild take hundreds of milliseconds.
const ROW = 28;
// shown: the open file last scrolled to. top: where to scroll to at the
// next drawing. kept: where it was before only the changes were listed. picked: the paths picked to move or delete together, and from where a run of
// them starts. renaming: the path whose name is being typed.
const tree = { rows: [], focus: -1, shown: null, top: null, kept: 0, picked: new Set(), from: null, renaming: null };

// What the tree is of: the opened folder's files, or only the changed ones of a repository. Each
// has its own folded folders.
function listed() {
  const repo = changesListed();
  return repo ? { files: repo.paths, root: trimSep(repo.root), folded: changes.folded } : { files: state.files, root: listRoot(), folded: state.collapsed };
}

function renderList() {
  if (tree.renaming) return;  // it's drawn once the name is typed
  drawPath();
  const { files, root, folded } = listed(), repo = changesListed();
  const top = folderTree(files, root);

  // Only open folders are walked, so folding a big folder makes this cheap.
  const rows = [];
  const walk = (node, depth, prefix) => {
    const size = node.dirs.size + node.files.length;  // for screen readers, which see only the rows drawn
    let pos = 0;
    for (const [name, child] of node.dirs) {
      const key = prefix ? prefix + '/' + name : name;
      const open = !folded.has(key);
      rows.push({ folder: true, depth, key, name, open, pos: ++pos, size });
      if (open) walk(child, depth + 1, key);
    }
    for (const f of node.files) rows.push(Object.assign(f, { pos: ++pos, size }));
  };
  if (repo) {
    rows.push({ folder: true, top: true, back: true, depth: 0, key: 'back', path: repo.root, name: `Changes in ${baseName(trimSep(repo.root))}`, open: true, pos: 1, size: 1, where: '' });
    walk(top, 1, '');
  } else for (const r of topRows()) {
    rows.push(r);
    if (r.open) walk(top, 1, '');
  }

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
  list.dataset.empty = rows.length ? '' : 'Folders you open or pin are listed here.';
  list.style.height = (rows.length || (list.dataset.empty ? 1 : 0)) * ROW + 'px';
  if (tree.top !== null) $('side-list').scrollTop = tree.top;
  tree.top = null;
  // Only for a newly opened file: any other redraw leaves the list where the user put it.
  if (opened && current >= 0) scrollRowIntoView(current);
  if (current >= 0 || !here) tree.shown = here;
  drawRows(true);
  if (hadFocus) drawn.get(tree.focus)?.focus({ preventScroll: true });
  lookAhead();
  if (browsing() && cards.files !== state.files) redrawCards();
}

// The row of what's in the window: the open file, or the folder being browsed.
const isCurrentRow = (r) => (browsing() && !follow.path ? r.folder && !r.back && samePath(pathOf(r), cards.dir) : !r.folder && r.path === herePath());

// Each file's path below root in lower case, for searching, kept until the files change.
const lowerCache = new WeakMap();
function lowerPaths(files, root) {
  let known = lowerCache.get(files);
  if (known?.root !== root) lowerCache.set(files, (known = { root, paths: files.map((f) => f.slice(root.length + 1).toLowerCase()) }));
  return known.paths;
}

// The files as a tree of folders, each sorted once. Rebuilt only when the files or the opened
// folder change; folding and opening files reuse it.
const trees = new WeakMap();  // files -> { root, sort, times, top, order }
const folderTree = (files, root) => treeOf(files, root).top;
function treeOf(files, root) {
  const { sort, times } = state;
  const t = trees.get(files);
  if (t?.root === root && t.sort === sort && t.times === times) return t;
  const byDate = sort === 'date';
  const top = { dirs: new Map(), files: [], count: 0 };
  if (files === state.files) for (const name of state.stubs) top.dirs.set(name, { dirs: new Map(), files: [] });
  let last, node;  // files of one folder mostly come together
  for (const f of files) {
    const cut = Math.max(f.lastIndexOf('\\'), f.lastIndexOf('/'));
    // Files of a review with no folder in common have no root, and no folders either.
    const dir = root || onLinux ? f.slice(root.length + 1, Math.max(cut, root.length + 1)) : '';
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
  }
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
    node.dirs = new Map([...node.dirs].sort((a, b) => (byDate && b[1].latest - a[1].latest) || byName(a[0], b[0])));
    node.files.sort((a, b) => (byDate && time(b) - time(a)) || byName(a.full, b.full));
    for (const child of node.dirs.values()) walk(child, depth + 1);
    for (const f of node.files) { f.depth = depth; order.push(f.path); }
  })(top, 1);
  const made = { root, sort, times, top, order };
  trees.set(files, made);
  return made;
}

function rowElement(r, i) {
  const li = document.createElement('li');
  li.className = (r.folder ? 'folder' : 'file') + (r.top ? ' top' : '');
  li.style.setProperty('--depth', r.depth);
  li.style.top = i * ROW + 'px';
  li.dataset.index = i;
  li.role = 'treeitem';
  li.setAttribute('aria-level', r.depth + 1);
  li.setAttribute('aria-posinset', r.pos);
  li.setAttribute('aria-setsize', r.size);
  li.tabIndex = i === tree.focus ? 0 : -1;
  li.title = r.back ? 'Back to all files' : r.top ? r.path : r.folder ? r.key : r.path;
  li.dataset.drag = pathOf(r);
  li.draggable = canPick(r);  // a folder at the top is only a way in, and dragged off it would move
  if (r.folder) {
    li.setAttribute('aria-expanded', r.open);
    li.innerHTML = r.back ? `${icon('left', 'chev')}<span class="name"></span>` : `${icon('chevron', 'chev')}${r.top ? pinIcon(r.name, true) : ''}<span class="name"></span>`;
    li.querySelector('.name').textContent = r.name;
    if (r.where) li.append(Object.assign(document.createElement('span'), { className: 'where', textContent: r.where }));
    li.dataset.folder = li.dataset.drag;
  } else {
    li.innerHTML = `${icon(iconOf(r.path), 'kind')}<span class="label"><span class="name"></span><span class="ext"></span></span>`;
    li.querySelector('.name').textContent = r.name;
    li.querySelector('.ext').textContent = r.ext;
  }
  if (isCurrentRow(r)) li.classList.add('current');
  if (moving.cut.has(li.dataset.drag)) li.classList.add('cut');
  if (tree.picked.has(li.dataset.drag)) li.classList.add('picked');
  if (!r.folder && unsaved(r.path)) li.classList.add('unsaved');
  markRow(li);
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
  drawParents(rebuild);
}

// The folders the first row in view is in stay at the top of the list, as in VS Code, so it's
// always clear where one is.
const MAX_PARENTS = 5;
let parentsDrawn = '';
function drawParents(rebuild = false) {
  const side = $('side-list');
  const most = Math.min(MAX_PARENTS, Math.floor(side.clientHeight / ROW / 3));
  const first = Math.floor(side.scrollTop / ROW);
  const above = [];
  while (side.scrollTop > 0 && above.length < most) {
    const depth = above.length;
    // Under those already there, the row in view, and the folder at this depth it's in.
    let i = Math.min(first + depth, tree.rows.length - 1);
    if (!(tree.rows[i]?.depth > depth) && !(tree.rows[i]?.depth === depth && tree.rows[i].open && i * ROW < side.scrollTop + depth * ROW)) break;
    while (i > 0 && !(tree.rows[i].folder && tree.rows[i].depth === depth)) i--;
    above.push(i);
  }
  if (parentsDrawn === (parentsDrawn = above.join()) && !rebuild) return;
  $('side-parents').replaceChildren(...above.map((i, n) => {
    const li = rowElement(tree.rows[i], i);
    li.style.top = n * ROW + 'px';
    li.tabIndex = -1;
    li.removeAttribute('role');
    return li;
  }));
}

// A click on one of those goes to where the folder is.
function goToParent(i) {
  $('side-list').scrollTop = (i - tree.rows[i].depth) * ROW;
  focusRow(i);
}

// The folders files are in, as keys of the tree.
function foldersOf(files, root = listRoot()) {
  const from = root.length + 1;
  const keys = new Set();
  let last;
  for (const f of files) {
    const dir = f.slice(from, Math.max(from, f.lastIndexOf(SEP)));
    if (dir === last) continue;
    last = dir;
    for (let key = dir.replaceAll(SEP, '/'); key && !keys.has(key); key = key.slice(0, Math.max(0, key.lastIndexOf('/')))) keys.add(key);
  }
  return keys;
}

// Draws the list without moving what's in view, though rows above it came or went.
function keepingPlace(draw) {
  const side = $('side-list');
  const at = Math.max(0, Math.floor((side.scrollTop - $('doc-list').offsetTop) / ROW));
  const key = tree.rows[at]?.key;
  draw();
  const now = tree.rows.findIndex((r) => r.key === key);
  if (now >= 0 && now !== at) { side.scrollTop += (now - at) * ROW; drawRows(); }
}

function scrollRowIntoView(i) {
  const side = $('side-list');
  const y = $('doc-list').offsetTop + i * ROW;
  const over = (1 + Math.min(tree.rows[i]?.depth || 0, MAX_PARENTS)) * ROW;  // the folders kept at the top
  if (y < side.scrollTop + over) side.scrollTop = y - over;
  else if (y + ROW > side.scrollTop + side.clientHeight - ROW) side.scrollTop = y + 2 * ROW - side.clientHeight;
}

function focusRow(i) {
  if (!tree.rows[i]) return;
  tree.focus = i;
  scrollRowIntoView(i);
  drawRows();
  $('doc-list').querySelector(`[data-index="${i}"]`)?.focus({ preventScroll: true });
}

// A click opens a file, and folds or unfolds a folder, which leaves what's in the window alone.
function clickRow(i, e) {
  const r = tree.rows[i];
  const path = pathOf(r);
  if (e.shiftKey || e.ctrlKey) {
    tree.focus = i;
    e.shiftKey ? pickRun(i) : pickRow(path);
    return;
  }
  pickRows([]);
  tree.from = path;
  if (!r.folder) return activateRow(i);
  if (e.detail > 1) return;  // the second half of a double-click
  stopFollowing();
  foldRow(i);
}

// Enter on a row shows it: the file, or what's in the folder, as a double-click does.
function activateRow(i) {
  const r = tree.rows[i];
  tree.focus = i;
  stopFollowing();
  if (r.back) return void showChanges(false);
  if (r.top && !isListed(r.path)) return void openFolder(r.path);
  if (r.folder) {
    r.top ? (state.rootOpen = true) : listed().folded.delete(r.key);
    showFolder(pathOf(r), { focus: false });
  } else if (r.path !== state.path) {
    openPath(r.path);
  } else if (browsing()) {
    leaveFolder();
  }
}

function foldRow(i) {
  const r = tree.rows[i];
  tree.focus = i;
  if (r.back) return void showChanges(false);
  if (r.top && !isListed(r.path)) return void openFolder(r.path, true);
  if (r.top) {
    state.rootOpen = !state.rootOpen;
    return renderList();
  }
  const { folded } = listed();
  if (!folded.delete(r.key)) folded.add(r.key);
  renderList();
}

// ---------- picking several ----------

const pathOf = (r) => (r.folder && !r.top ? folderPath(r.key) : r.path);
const canPick = (r) => Boolean(r) && !r.top && !isDeleted(r.path);

function pickRows(paths) {
  tree.picked = new Set(paths);
  for (const li of drawn.values()) li.classList.toggle('picked', tree.picked.has(li.dataset.drag));
}

// Ctrl+click: one more or less. The file clicked before that counts as the first.
function pickRow(path) {
  const now = new Set(tree.picked.size || !tree.from || tree.from === path ? tree.picked : [tree.from]);
  if (!now.delete(path) && !isDeleted(path)) now.add(path);
  tree.from = path;
  pickRows(now);
}

// Shift: every row from the last one clicked to this.
function pickRun(i) {
  const from = tree.rows.findIndex((r) => pathOf(r) === tree.from);
  const a = from < 0 ? i : from;
  pickRows(tree.rows.slice(Math.min(a, i), Math.max(a, i) + 1).filter(canPick).map(pathOf));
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
  if (r.folder || notSaved() || (compare && !compare.before)) return stopFollowing();
  lookAt(r.path, held);
}

// Arrow keys in the file list: up and down move and show the file they reach, Enter opens
// it, Space folds. On a folder, right and left unfold and fold it; on a file they step to the next or previous file, as everywhere
// else. Typing a letter jumps to the next row starting with it.
function onTreeKey(e) {
  const li = e.target.closest('[role=treeitem]');
  if (!li) return;
  const rows = tree.rows;
  const i = Number(li.dataset.index);
  const r = rows[i];
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const to = i + (e.key === 'ArrowDown' ? 1 : -1);
    if (rows[to]) {
      if (!tree.picked.size) tree.from = pathOf(r);
      focusRow(to);
      pickRun(to);
    }
    e.preventDefault();
    return e.stopPropagation();
  }
  switch (e.key) {
    case 'Escape': if (!tree.picked.size) return; pickRows([]); break;
    case 'F2': if (canPick(r)) startRename(pathOf(r)); break;
    case 'Delete': deleteFiles(); break;
    case 'ArrowDown': stepTo(i + 1, e.repeat); break;
    case 'ArrowUp': stepTo(i - 1, e.repeat); break;
    case 'Home': stepTo(0); break;
    case 'End': stepTo(rows.length - 1); break;
    case 'PageDown': stepTo(Math.min(rows.length - 1, i + 10), e.repeat); break;
    case 'PageUp': stepTo(Math.max(0, i - 10), e.repeat); break;
    // Enter again on the folder shown goes into it.
    case 'Enter': r.folder && isCurrentRow(r) ? focusCard() : activateRow(i); break;
    case ' ': r.folder ? foldRow(i) : activateRow(i); break;
    case 'ContextMenu': showRowMenu(i, li); break;
    case 'F10': if (!e.shiftKey) return; showRowMenu(i, li); break;
    case 'ArrowRight':
      if (!r.folder) return;
      if (!r.open) foldRow(i);
      else if (rows[i + 1]?.depth > r.depth) focusRow(i + 1);
      break;
    case 'ArrowLeft': {
      if (!r.folder) return;
      if (r.open) foldRow(i);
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
const hiddenFolders = () => stored('hiddenFolders') || { names: [], paths: [] };
const saveHidden = (h) => localStorage.setItem('hiddenFolders', JSON.stringify(h));

// A review and a list of changes show their folders whatever is hidden.
const canHideRows = () => Boolean(state.root) && !changesListed();

// Two folders whose names differ only in case are one on Windows, and two on Linux and in WSL.
const pathKey = (p) => (onLinux || /^\\\\wsl(\.localhost|\$)\\/i.test(p) ? p : p.toLowerCase());

// The path of a folder row, from what's listed and the row's key ("a/b").
const folderPath = (key) => (key ? [listed().root, ...key.split('/')].join(SEP) : listDir());

// Folders the list always skips, as skipDir in src/walk.js.
const isSystemFolder = (name) => /^[.$]/.test(name) || name === 'node_modules';

// The entries that hide this very folder: [kind, value] as in hiddenFolders().
function hiddenBy(name, path) {
  const h = hiddenFolders();
  const same = (kind, x, key) => h[kind].filter((v) => key(v) === key(x)).map((v) => [kind, v]);
  return [...same('names', name, (n) => n.toLowerCase()), ...same('paths', path, pathKey)];
}

// A file the card view can open that the list leaves out.
const isLeftOut = (f) => isInside(f, listRoot()) && (isHiddenFile(f, hiddenFolders())
  || f.slice(listRoot().length + 1).split(/[\\/]/).slice(0, -1).some(isSystemFolder));

function isHiddenFile(f, h) {
  if (state.root && !isInside(f, state.root)) return false;
  const key = pathKey(f);
  if (h.paths.some((p) => key.startsWith(pathKey(p) + SEP))) return true;
  const dirs = f.slice(trimSep(state.root || '').length + 1).split(/[\\/]/).slice(0, -1);
  return dirs.some((d) => h.names.some((n) => n.toLowerCase() === d.toLowerCase()));
}

function hideFolder(r, fromCards = false) {
  const h = hiddenFolders();
  const at = tree.rows.findIndex((x) => x.folder && x.key === r.key);
  const wasHidden = state.path && state.root && isHiddenFile(state.path, h);
  h.paths.push(r.path || folderPath(r.key));
  saveHidden(h);
  state.files = state.files.filter((f) => !isHiddenFile(f, h));
  state.stubs = state.stubs.filter((n) => !hiddenBy(n, listRoot() + SEP + n).length);
  if (state.path && state.root && !wasHidden && isHiddenFile(state.path, h) && !edit.files.has(state.path)) closeFile();
  renderList();
  // On to the row that took its place, so several can be hidden in a row by keyboard.
  if (!fromCards) {
    focusRow(Math.min(Math.max(0, at), tree.rows.length - 1));
  }
  toast(`"${r.name}" is hidden. Show hidden folders, under ⋯ in its folder, brings it back.`, 4500);
}

async function showHiddenAgain(kind, value) {
  const h = hiddenFolders();
  h[kind] = h[kind].filter((x) => x !== value);
  saveHidden(h);
  if (state.root && (await loadFiles(state.root, true))) renderList();
}

// With several picked, the menu is for all of them.
function showRowMenu(i, li, x, y) {
  const r = tree.rows[i];
  if (r?.top) return r.back ? undefined : showFolderMenu({ ...r, place: true }, li, x, y);
  if (!canPick(r)) return;
  if (!tree.picked.has(pathOf(r))) pickRows([]);
  if (r.folder && tree.picked.size < 2) showFolderMenu(r, li, x, y);
  else showFileMenu(pathOf(r), li, x, y);
}

// The menu for a folder ({ name, key }), from the file list or the card view. place: the
// one the list or the cards are of, which stays where it is.
function showFolderMenu(r, anchor, x, y) {
  const menu = $('folder-menu');
  const path = r.path || folderPath(r.key);
  const hide = menu.querySelector('[data-do="hide"]');
  hide.parentElement.hidden = r.place || !(r.path ? state.root : canHideRows()) || r.key === null || r.system;
  hide.textContent = r.by?.length ? 'Stop hiding' : 'Hide';
  for (const b of menu.querySelectorAll('[data-do="cut"], [data-do="move"], [data-do="rename"], [data-do="delete"]')) b.parentElement.hidden = Boolean(r.place);
  // For one at the top of the list.
  const can = (what, on) => { menu.querySelector(`[data-do="${what}"]`).parentElement.hidden = !on; }, at = pinOf(path);
  can('fold', r.top && r.open);
  can('up', r.top && at > 0);
  can('down', r.top && at >= 0 && at < pins.list.length - 1);
  can('away', r.top && at < 0);
  menu.querySelector('[data-do="pin"]').textContent = pinOf(path) < 0 ? 'Pin to sidebar' : 'Unpin from sidebar';
  menu.onclick = (e) => {
    const what = e.target.closest('button')?.dataset.do;
    if (!what) return;
    closeMenu();
    if (what === 'fold') return collapseAll();
    if (what === 'up' || what === 'down') return void movePin(path, what === 'up' ? -1 : 1);
    if (what === 'away') return dropExtra();
    if (what !== 'hide') return fileAction(what, path);
    const card = browsing() ? cards.items.indexOf(r) : -1;
    if (card >= 0) hideCardFolder(card);
    else hideFolder(r);
  };
  showMenu(menu, anchor, x, y);
}

// The files before and after the open one, in the order the sidebar shows them.
// Files in folded folders are skipped, even when the open file is one of them.
function neighbours(path = state.path) {
  const near = changesListed() ? -1 : state.beside.indexOf(path);
  if (near >= 0) return { prev: state.beside[near - 1] || null, next: state.beside[near + 1] || null };
  const shown = new Set(tree.rows.filter((r) => !r.folder).map((r) => r.path));
  const { files, root } = listed();
  const { order } = treeOf(files, root);
  const i = order.indexOf(path);
  if (i < 0) return { prev: null, next: null };
  let prev = null, next = null;
  for (let j = i - 1; j >= 0 && !prev; j--) if (shown.has(order[j])) prev = order[j];
  for (let j = i + 1; j < order.length && !next; j++) if (shown.has(order[j])) next = order[j];
  return { prev, next };
}

// Folds every folder, nested ones too, as VS Code's Collapse Folders does.
function collapseAll() {
  const { files, root, folded } = listed();
  for (const key of [...foldersOf(files, root), ...state.stubs]) folded.add(key);
  renderList();
}

// Unfolds the folders above a file, so opening it shows it in the list.
function reveal(path) {
  const { root, folded } = listed();
  if (!root || !isInside(path, root)) return;
  state.rootOpen = true;
  const parts = path.slice(root.length + 1).split(/[\\/]/).slice(0, -1);
  for (let n = 1; n <= parts.length; n++) folded.delete(parts.slice(0, n).join('/'));
}

// Which folders are open in each folder listed before, so going back to one finds it as it was.
const FOLDS = 'folds';
const keptFolds = () => stored(FOLDS) || {};
function keepFolds() {
  if (!state.root || !listDone()) return;
  const { [state.root]: _before, ...others } = keptFolds();
  const open = [...foldersOf(state.files)].filter((key) => !state.collapsed.has(key));
  localStorage.setItem(FOLDS, JSON.stringify(Object.fromEntries([...Object.entries(others).slice(-19), [state.root, { open }]])));
}

// Folds the folders of the list just read: as they were left, else all of a big one, since
// that's too many to show open.
function foldAsKept(dir, big) {
  const kept = keptFolds()[dir];
  const open = new Set(kept?.open);
  state.collapsed = new Set(kept || big ? [...foldersOf(state.files, trimSep(dir))].filter((key) => !open.has(key)) : []);
}

function stepFile(delta, held = false) {
  if (held && notSaved()) return;  // opening another file asks about them
  const target = neighbours(herePath())[delta < 0 ? 'prev' : 'next'];
  follow.forward = delta > 0;
  if (target) lookAt(target, held);
}

// quiet: the list follows something else, such as the last session or a file. A folder that's
// gone or no longer allowed is simply skipped, and a hidden list stays hidden.
async function openFolder(dir, quiet = false) {
  if (!dir) return;
  const unreadable = () => quiet || toast('That folder could not be read.');
  keepFolds();
  // What's right in it comes at once. The rest usually does too; if it takes longer than a
  // blink, the top level shows meanwhile.
  let whole;
  const reading = loadFiles(dir, true).then((r) => (whole = { listed: r }));
  const seq = listSeq;
  await Promise.race([reading, new Promise((r) => setTimeout(r, 120))]);
  let top;
  if (!whole) top = await window.api.listFolder(dir);
  if (seq !== listSeq) return;
  if (whole && !whole.listed) return unreadable();
  if (state.listing === 'reading') {
    if (!top) return unreadable();
    state.files = top.files.map((n) => trimSep(dir) + SEP + n);
    state.listing = 'top';
    state.stubs = top.dirs.filter((n) => !isSystemFolder(n) && !hiddenBy(n, trimSep(dir) + SEP + n).length);
    reading.then(() => {
      if (whole.listed) {
        foldAsKept(dir, true);
        if (state.path) reveal(state.path);
        if (browsing() && cards.key) reveal(cards.dir);
        renderList();
      }
      else if (whole.listed === false) { renderList(); unreadable(); }
    });
  } else if (!whole) {
    // All of it is here, except for the times to sort it by.
    reading.then(() => seq === listSeq && renderList());
  }
  state.root = dir;
  state.rootOpen = true;
  if (pinOf(dir) < 0) pins.extra = dir;
  if (!quiet) setSidebar(true);
  if (state.listing === 'top') state.collapsed = new Set(state.stubs);
  else foldAsKept(dir, false);
  Object.assign(tree, { shown: null, picked: new Set(), from: null });
  renderList();
  // The folder and some of what's in it come into view.
  const at = tree.rows.findIndex((r) => r.top && isListed(r.path)), side = $('side-list');
  if (at * ROW < side.scrollTop || (at + 6) * ROW > side.scrollTop + side.clientHeight) { side.scrollTop = at * ROW; drawRows(); }
  if (!quiet) showFolder(dir);
}

const readRest = (dir) => loadFiles(dir, true).then((listed) => listed && renderList());

// outside: from outside Paperview, such as Explorer, a browser or a drop.
const openAny = async (p, outside = false) => ((await window.api.isFolder(p)) ? openFolder(p) : openAndList(p, outside));

// Opens a file that may be from anywhere. If the open folder doesn't hold it, the one at the top of the list that
// does is opened, and a file that none of them has gets the window to itself. So does one from outside: it's
// what was asked for, not its folder. from: what to go back to then.
async function openAndList(path, outside = false, from = whereNow()) {
  const ok = await openPath(path);
  if (!ok || path !== state.path || (state.root && isInside(path, state.root))) return ok;
  const root = !outside && [history_.roots.get(path), ...topFolders()].find((d) => d && isInside(path, trimSep(d)));
  if (!root) { goAlone(from); return ok; }
  await openFolder(root, true);
  if (path === state.path) { history_.roots.set(path, state.root); checkAlone(); }
  return ok;
}

// ---------- the file list: showing, hiding, resizing ----------

const SIDEBAR_WIDTH = 250;
function showSide(shown) {
  document.body.classList.toggle('side-hidden', !shown);
  $('btn-sidebar').setAttribute('aria-pressed', shown);
}
function setSidebar(shown) {
  showSide(shown);
  localStorage.setItem('sidebarHidden', shown ? '' : '1');
}
const sidebarShown = () => !document.body.classList.contains('side-hidden');

// Set on the sidebar and the top bar: a variable on <body> would restyle the whole page each move.
function setSidebarWidth(w, keep = true) {
  w = Math.round(Math.min(Math.max(w, 180), Math.min(560, innerWidth - 320)));
  for (const el of [$('sidebar'), document.querySelector('.toolbar')]) el.style.setProperty('--side-w', w + 'px');
  if (keep) localStorage.setItem('sidebarWidth', w);
}

(function setupSidebar() {
  setSidebarWidth(Number(localStorage.getItem('sidebarWidth')) || SIDEBAR_WIDTH);
  setSidebar(!localStorage.getItem('sidebarHidden'));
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
  return !notSaved() || confirm(pagesChanged() ? 'You have changed pages without saving. Discard the changes?' : fieldsChanged() && !state.stamps.length ? 'You have filled in fields without saving. Discard them?' : 'You have added items that are not saved. Discard them?');
}

const openPicker = () => window.api.showPicker(listDir());
