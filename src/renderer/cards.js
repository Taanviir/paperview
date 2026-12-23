// Browsing folders in the window (Ctrl+G), in place of the open file.

// One folder at a time, like Explorer's large icons: subfolders as cards with their file
// counts, files as cards with a preview. Showing one level keeps it quick in a tree of
// tens of thousands of files; search looks through all of them.
//
// The folder shown is its own thing: it can be above or beside the one the list on the left
// holds, which stays put.
//
// dir: the folder shown. key: the same relative to the list's folder, null outside it.
// at: the file or folder the keyboard starts on. files: the list the cards were drawn from.
// listing: what's really in the folder shown. picked: the paths selected for moving.
const cards = { open: false, dir: '', key: '', at: '', items: [], picked: new Set(), files: null, focus: 0, showHidden: localStorage.getItem('showHidden') === 'yes', listing: null };
const MAX_CARDS = 1500;

const browsing = () => cards.open;
// A folder relative to the list's ("a/b"), '' for that one itself, null outside it.
const keyOf = (dir) => (trimSep(dir) === listRoot() ? '' : isInside(dir, listRoot()) ? dir.slice(listRoot().length + 1).split('\\').join('/') : null);

// at: what to start on, else where we came from.
function showFolder(dir, { focus = true, at } = {}) {
  if (!dir) { toast('Open a folder first.'); return false; }
  const from = browsing() ? cards.dir : null;
  cards.at = at ?? (from && dirName(from) === dir ? from : state.path);
  cards.dir = dir;
  cards.key = keyOf(dir);
  cards.open = true;
  state.view?.media?.behind();
  cards.listing = null;
  cards.picked.clear();
  $('cards-search').value = '';
  $('cards-search').hidden = true;
  $('folder-view').hidden = false;
  viewer.inert = true;
  drawCards();
  rememberVisit({ root: listDir(), folder: dir });
  if (cards.key) reveal(dir);
  showBrowsing();
  if (focus) focusCard();
  return true;
}

// Back to the open file, if there is one.
function leaveFolder() {
  if (!state.path) return;
  endBrowsing();
  rememberVisit(state.path);
  showBrowsing();
}

function endBrowsing() {
  if (!browsing()) return;
  cards.open = false;
  $('folder-view').hidden = $('cards-search').hidden = $('cards-picked').hidden = true;
  viewer.inert = false;
  document.body.classList.remove('browsing');
  markPin();
}

function showBrowsing() {
  document.body.classList.toggle('browsing', browsing());
  markPin();
  showTitle();
  syncEditor();
  renderList();
}

function showTitle() {
  const name = browsing() ? baseName(trimSep(cards.dir)) || cards.dir : state.path && baseName(state.path);
  document.title = name ? name + ' — Paperview' : 'Paperview';
  drawPath();
}

// The folder in the window: the one being browsed, else the open file's.
const placeShown = () => (browsing() ? cards.dir : state.path ? dirName(state.path) : '');

// The path of that folder in the top bar, each part clickable: the folders below the list's
// one, that one, and up to three above, or the last four when it's somewhere else. An open
// file's name ends it. What's further up, or doesn't fit, is behind the ⋯ before it.
let pathDrawn = '';
function drawPath() {
  const dir = placeShown();
  $('cards-list').hidden = !browsing() || cards.key !== null;
  $('cards-up').hidden = !dir;
  followChanges();
  markChange();
  $('cards-up').disabled = browsing() && isTop(trimSep(dir));
  const file = browsing() ? null : state.path;
  if (pathDrawn === (pathDrawn = [dir, file, unsaved(file), listRoot()].join('|'))) return;
  const arrow = () => Object.assign(document.createElement('span'), { textContent: '›', className: 'sep' });
  const crumbs = [];
  for (let d = trimSep(dir); d; d = trimSep(dirName(d))) {
    crumbs.unshift(d);
    if (isTop(d)) break;
  }
  $('cards-path').replaceChildren(...crumbs.flatMap((d, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = baseName(d) || d;
    b.dataset.folder = /^[a-z]:$/i.test(d) ? d + '\\' : d;
    b.className = keyOf(d) === null ? 'above' : '';
    b.title = d;
    b.onclick = () => goTo(b.dataset.folder);
    return i ? [arrow(), b] : [b];
  }));
  if (file) {
    const name = Object.assign(document.createElement('span'), { className: 'file' + (unsaved(file) ? ' unsaved' : ''), title: file + (unsaved(file) ? '\nNot saved' : '') });
    // A long name gives way before its ending: "Report for the….pdf".
    const end = baseName(file).match(/\S{0,12}\.[^.\s]{1,8}$/)?.[0] || '';
    const part = (text, className) => Object.assign(document.createElement('span'), { textContent: text, className });
    name.append(part(baseName(file).slice(0, baseName(file).length - end.length), 'start'), part(end, 'end'));
    $('cards-path').append(arrow(), name);
  }
  fitPath();
}

// Takes folders off the front until the rest fits; the last one and the file always stay.
function fitPath() {
  const path = $('cards-path');
  const folders = [...path.querySelectorAll('button')];
  const show = (b, on) => { b.hidden = !on; if (b.nextSibling) b.nextSibling.hidden = !on; };
  const inList = folders.filter((b) => !b.classList.contains('above')).length;
  const from = Math.max(0, folders.length - (inList ? inList + 3 : 4));
  folders.forEach((b, i) => show(b, i >= from));
  path.classList.remove('tight');
  $('path-more').hidden = !from;
  for (let i = from; i < folders.length - 1 && path.scrollWidth > path.clientWidth; i++) {
    show(folders[i], false);
    $('path-more').hidden = false;
  }
  path.classList.toggle('tight', path.scrollWidth > path.clientWidth);
}
new ResizeObserver(fitPath).observe($('cards-head'));
$('path-more').onclick = () => {
  const folders = [...$('cards-path').querySelectorAll('button[hidden]')].reverse();
  $('path-menu').replaceChildren(...folders.map((b) => {
    const item = Object.assign(document.createElement('button'), { type: 'button', textContent: b.textContent, title: b.title });
    item.role = 'menuitem';
    item.onclick = () => { closeMenu(); goTo(b.dataset.folder); };
    return item;
  }));
  toggleMenu($('path-menu'), $('path-more'));
};

const fileFolder = () => (state.path ? dirName(state.path) : listDir());

function toggleFolder() {
  if (browsing()) leaveFolder();
  else showFolder(fileFolder());
}

// From a file to its folder, and from a folder to the one it's in.
function goUp() {
  if (!browsing()) return showFolder(fileFolder());
  if (isTop(trimSep(cards.dir))) toast('This is the top. Ctrl+O goes anywhere else.');
  else goTo(dirName(trimSep(cards.dir)));
}

// A drive, or a WSL distribution or network share: nothing above it to list.
const isTop = (dir) => /^([a-z]:\\?|\\\\[^\\]+(\\[^\\]*)?)$/i.test(dir);

// Shows a folder at or above this one. Outside the opened folders, the main process has to
// allow it first.
async function goTo(dir) {
  const from = trimSep(placeShown());
  if (samePath(from, dir)) return browsing() ? undefined : showFolder(dir);
  if (!(await window.api.openAbove(from, dir))) return;
  const next = from.slice(trimSep(dir).length + 1).split('\\')[0];
  showFolder(dir, { at: next ? trimSep(dir) + '\\' + next : undefined });
}

// Puts the folder shown in the list on the left.
const listThisFolder = () => (browsing() && cards.key !== '' ? openFolder(cards.dir) : undefined);

const focusCard = () => ($('cards-grid').querySelector('.card[tabindex="0"]') || $('cards-path').lastElementChild).focus();

const showingHidden = () => cards.showHidden && Boolean(state.root);

// From a file: its folder, with the hidden ones among the rest.
function showHiddenFolders() {
  if (!cards.showHidden) {
    cards.showHidden = true;
    localStorage.setItem('showHidden', 'yes');
  }
  showFolder(state.path && !isLeftOut(state.path) ? fileFolder() : listDir());
}

// The box shows once it's wanted: from the menu, Ctrl+F, or by typing on a card.
function searchCards() {
  $('cards-search').hidden = false;
  $('cards-search').focus();
}

function toggleHiddenCards() {
  cards.showHidden = !cards.showHidden;
  localStorage.setItem('showHidden', cards.showHidden ? 'yes' : 'no');
  cards.listing = null;
  drawCards();
  focusCard();
}

// Reads the folder shown as it is now: new files, empty folders, and hidden ones if wanted.
// Only this one, since hidden ones such as node_modules can be huge.
async function readCardFolder(dir) {
  const listing = (cards.listing = { dir, dirs: [], files: [], reading: true });
  const r = await window.api.listFolder(dir).catch(() => null);
  if (cards.listing !== listing || !browsing()) return;
  Object.assign(listing, r, { reading: false, failed: !r });
  if ($('cards-search').value.trim()) return;
  // Usually the list already knew what's in it, and nothing needs drawing again.
  const names = (items) => items.map((it) => it.name).join('/');
  if (!cards.items.length || names(folderItems().slice(0, MAX_CARDS)) !== names(cards.items)) redrawCards();
}

// After the files changed: the same card keeps the keyboard, and the grid its place.
function redrawCards() {
  const at = document.activeElement;
  const title = at.closest?.('.card')?.title;
  const inGrid = title !== undefined || at === document.body || $('cards-path').contains(at);
  const top = $('cards-grid').scrollTop;
  const missed = !cards.items.some(isStart);
  drawCards();
  $('cards-grid').scrollTop = top;
  if (!inGrid) return;
  const same = missed && cards.items.some(isStart) ? null : [...$('cards-grid').children].find((c) => c.title === title);
  if (same) {
    $('cards-grid').querySelector('[tabindex="0"]').tabIndex = -1;
    same.tabIndex = 0;
    same.focus();
  } else {
    focusCard();
  }
}

const isStart = (it) => it.path === cards.at;

// What's in the folder shown: from the list at once, then as it was just read.
function folderItems() {
  let node = cards.key === null ? null : folderTree(state.files, listRoot(), '');
  for (const part of cards.key ? cards.key.split('/') : []) node = node?.dirs.get(part);
  const known = node?.dirs || new Map();
  const read = !cards.listing.reading && !cards.listing.failed;
  const inside = trimSep(cards.dir);
  let folders = (read ? cards.listing.dirs : [...known.keys()]).map((name) => {
    const path = inside + '\\' + name;
    return { folder: true, name, path, key: keyOf(path), count: known.get(name)?.count, by: hiddenBy(name, path), system: isSystemFolder(name) };
  });
  if (!showingHidden()) folders = folders.filter((f) => !f.by.length && !f.system);
  const files = read ? cards.listing.files.map((name) => ({ folder: false, path: inside + '\\' + name, name }))
    : (node?.files || []).map((f) => ({ folder: false, path: f.path, name: f.full }));
  // By date, the tree's order stands and what it doesn't know follows.
  const order = state.sort === 'date' ? new Map([...known.keys(), ...(node?.files || []).map((f) => f.full)].map((n, i) => [n, i])) : null;
  const sort = (a, b) => (order ? (order.get(a.name) ?? 1e9) - (order.get(b.name) ?? 1e9) : 0) || byName(a.name, b.name);
  return [...folders.sort(sort), ...files.sort(sort)];
}

function drawCards() {
  cards.files = state.files;
  const root = listRoot();
  const query = $('cards-search').value.trim().toLowerCase();
  if (cards.listing?.dir !== cards.dir) readCardFolder(cards.dir);
  $('cards-search').placeholder = cards.key === null ? 'Search this folder' : 'Search all files';
  $('cards-hidden').hidden = !state.root;
  $('cards-hidden').textContent = cards.showHidden ? 'Leave out hidden folders' : 'Show hidden folders';

  let items;
  if (query && cards.key === null) {
    items = folderItems().filter((it) => it.name.toLowerCase().includes(query));
  } else if (query) {
    folderTree(state.files, root, '');
    items = treeCache.order
      .filter((p) => p.slice(root.length + 1).toLowerCase().includes(query))
      .map((p) => ({ folder: false, path: p, name: baseName(p), where: dirName(p).slice(root.length + 1) || baseName(root) }));
  } else {
    items = folderItems();
  }
  $('cards-note').hidden = items.length <= MAX_CARDS && items.length > 0;
  $('cards-note').textContent = !items.length ? (query ? 'No files match.' : cards.listing.reading ? 'Reading…' : cards.listing.failed ? 'This folder could not be read.' : 'This folder is empty.')
    : `Showing ${MAX_CARDS.toLocaleString()} of ${items.length.toLocaleString()}. Search to narrow them down.`;
  cards.items = items.slice(0, MAX_CARDS);
  cards.focus = Math.max(0, cards.items.findIndex(isStart));
  thumbsSeen.disconnect();
  $('cards-grid').replaceChildren(...cards.items.map(cardElement));
  $('cards-grid').scrollTop = 0;
  cards.from = null;
  showPicked();
}

function cardElement(it, i) {
  const card = document.createElement('div');
  const hidden = Boolean(it.by?.length || it.system);
  card.className = 'card' + (it.folder ? ' folder' : '') + (hidden ? ' hidden-one' : '');
  card.tabIndex = i === cards.focus ? 0 : -1;
  card.dataset.index = i;
  card.role = 'button';
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  thumb.innerHTML = icon(it.folder ? 'folder' : iconOf(it.path));
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = it.name;
  if (it.count) name.append(Object.assign(document.createElement('span'), { className: 'count', textContent: it.count.toLocaleString() }));
  card.append(thumb, name);
  // Found by a search, it says where it is.
  if (it.where) card.append(Object.assign(document.createElement('div'), { className: 'sub', textContent: it.where }));
  card.title = it.path;
  card.draggable = true;
  card.dataset.drag = it.path;
  if (moving.cut.has(card.dataset.drag)) card.classList.add('cut');
  markRow(card);
  if (it.folder) {
    card.dataset.folder = card.dataset.drag;
    if (!it.system && state.root && it.key !== null) card.append(hideButton(it.name, hidden));
  } else {
    if (it.path === state.path) card.classList.add('current');
    if (THUMB_KINDS.has(kindOf(it.path))) {
      card.thumbPath = it.path;
      thumbsSeen.observe(card);
    }
  }
  return card;
}

function cardMenu(i, card, x, y) {
  const it = cards.items[i];
  if (it?.folder) showFolderMenu(it, card, x, y);
  else if (it) showFileMenu(it.path, card, x, y);
}

// Picking cards to move together, as Explorer selects files: Ctrl+click or Ctrl+Space one,
// Shift+click or Shift+arrows a run, Ctrl+A all.
function pickCards(items) {
  cards.picked = new Set(items.map((it) => it.path));
  showPicked();
}

function togglePick(i) {
  const p = cards.items[i].path;
  if (!cards.picked.delete(p)) cards.picked.add(p);
  cards.from = i;
  showPicked();
}

function pickTo(i) {
  const from = cards.from ?? cards.focus;
  pickCards(cards.items.slice(Math.min(from, i), Math.max(from, i) + 1));
}

function showPicked() {
  for (const el of $('cards-grid').children) {
    const on = cards.picked.has(el.dataset.drag);
    el.classList.toggle('picked', on);
    el.setAttribute('aria-pressed', on);
  }
  const n = cards.picked.size;
  $('cards-picked').hidden = !n;
  $('cards-picked').textContent = `${n} selected`;
}

function activateCard(i) {
  const it = cards.items[i];
  if (!it) return;
  if (it.folder) return showFolder(it.path);
  if (it.path !== state.path) openPath(it.path);
  else leaveFolder();
}

// On a hidden folder it does the opposite, and shows it again.
async function hideCardFolder(i, how) {
  const it = cards.items[i];
  if (!it?.folder) return;
  if (it.key === null) return toast('Only folders in the sidebar can be hidden.');
  if (it.system) return toast('Paperview always hides this folder.');
  if (it.by?.length) {
    for (const [kind, value] of it.by) await showHiddenAgain(kind, value);
    toast(it.by.some(([kind]) => kind === 'names') ? `Folders named "${it.name}" are back in the sidebar.` : `"${it.name}" is back in the sidebar.`);
  } else {
    hideFolder(how, it, true);
  }
  drawCards();
  $('cards-grid').querySelector(`[data-index="${Math.min(i, cards.items.length - 1)}"]`)?.focus();
}

// Arrow keys move through the grid by its columns; Enter opens; Backspace goes up a folder.
function onCardsKey(e) {
  if (!browsing()) return;  // the path shows for a file too
  const card = e.target.closest('.card');
  const grid = $('cards-grid');
  const mod = e.ctrlKey || e.metaKey;
  if (e.altKey) return;
  if (e.key === 'Escape') {
    if (!$('cards-search').value) return;  // back to the file, in start.js
    e.preventDefault();
    $('cards-search').value = '';
    $('cards-search').hidden = true;
    drawCards();
    focusCard();
    return;
  }
  if (mod && e.key.toLowerCase() === 'h') {
    e.preventDefault();
    if (card) hideCardFolder(Number(card.dataset.index), e.shiftKey ? 'name' : 'path');
    return;
  }
  if (e.target === $('cards-search')) {
    if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); grid.querySelector('.card')?.focus(); }
    return;
  }
  // An empty folder has no card to go up from.
  if (e.key === 'Backspace') { e.preventDefault(); return goUp(); }
  if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); return pickCards(cards.items); }
  if (!card) return;
  const i = Number(card.dataset.index);
  const all = [...grid.children];
  const cols = Math.max(1, all.filter((c) => c.offsetTop === all[0].offsetTop).length);
  const go = (j) => {
    const next = grid.querySelector(`[data-index="${j}"]`);
    if (!next) return;
    card.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
    cards.focus = j;
    if (e.shiftKey) { cards.from ??= i; pickTo(j); }
    else {
      cards.from = null;
      if (!mod && cards.picked.size) pickCards([]);
    }
  };
  switch (e.key) {
    case 'ArrowRight': go(i + 1); break;
    case 'ArrowLeft': go(i - 1); break;
    case 'ArrowDown': go(Math.min(cards.items.length - 1, i + cols)); break;
    case 'ArrowUp': go(i - cols); break;
    case 'Home': go(0); break;
    case 'End': go(cards.items.length - 1); break;
    case ' ': if (mod) { togglePick(i); break; } // falls through
    case 'Enter': activateCard(i); break;
    case 'ContextMenu': cardMenu(i, card); break;
    case 'F10': if (!e.shiftKey) return; cardMenu(i, card); break;
    default:
      // Typing searches.
      if (e.key.length !== 1 || mod) return;
      searchCards();
      return;
  }
  e.preventDefault();
}

// Previews: a picture's own pixels, or the first page of a PDF, shrunk to 320px. Made
// as cards scroll into view, three at a time, and kept for the session.
const THUMB_KINDS = new Set(['image', 'pdf']);
const thumbCache = new Map();
const thumbQueue = [];
let thumbsRunning = 0;
const thumbsSeen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    thumbsSeen.unobserve(e.target);
    thumbQueue.push(e.target);
  }
  pumpThumbs();
}, { root: $('cards-grid'), rootMargin: '400px 0px' });

function pumpThumbs() {
  while (thumbsRunning < 3 && thumbQueue.length) {
    const card = thumbQueue.shift();
    if (!card.isConnected) continue;
    thumbsRunning++;
    thumbFor(card.thumbPath)
      .then((url) => {
        if (!url || !card.isConnected) return;
        const img = new Image();
        img.src = url;
        img.alt = '';
        card.querySelector('.thumb').replaceChildren(img);
        card.classList.add('has-thumb');
      })
      .catch(() => {})
      .finally(() => { thumbsRunning--; pumpThumbs(); });
  }
}

async function thumbFor(path) {
  if (thumbCache.has(path)) return thumbCache.get(path);
  const bytes = await window.api.readPreview(path);
  if (!bytes) return null;
  const c = document.createElement('canvas');
  const W = 320;
  if (kindOf(path) === 'pdf') {
    const pdfjs = await loadPdf();
    const task = pdfjs.getDocument({
      data: bytes, isEvalSupported: false, enableXfa: false,
      cMapUrl: NODE_MODULES + 'pdfjs-dist/cmaps/', standardFontDataUrl: NODE_MODULES + 'pdfjs-dist/standard_fonts/',
      wasmUrl: NODE_MODULES + 'pdfjs-dist/wasm/', iccUrl: NODE_MODULES + 'pdfjs-dist/iccs/',
    });
    try {
      const doc = await task.promise;
      const page = await doc.getPage(1);
      const vp = page.getViewport({ scale: W / page.getViewport({ scale: 1 }).width });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      await page.render({ canvas: c, viewport: vp }).promise;
    } finally {
      task.destroy();
    }
  } else {
    const url = URL.createObjectURL(new Blob([bytes], extOf(path) === 'svg' ? { type: 'image/svg+xml' } : {}));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 320, h = img.naturalHeight || 240;
      const k = Math.min(1, W / w, W / h);
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85));
  const url = URL.createObjectURL(blob);
  thumbCache.set(path, url);
  // Keep the newest 600.
  if (thumbCache.size > 600) {
    const [old, oldUrl] = thumbCache.entries().next().value;
    URL.revokeObjectURL(oldUrl);
    thumbCache.delete(old);
  }
  return url;
}
