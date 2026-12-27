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
const keyOf = (dir) => (trimSep(dir) === listRoot() ? '' : isInside(dir, listRoot()) ? dir.slice(listRoot().length + 1).split(SEP).join('/') : null);

// at: what to start on, else where we came from.
function showFolder(dir, { focus = true, at } = {}) {
  if (!dir) { toast('Open a folder first.'); return false; }
  const from = browsing() ? cards.dir : null;
  endPresent();
  cards.at = at ?? (from && dirName(from) === dir ? from : state.path);
  cards.dir = dir;
  cards.key = keyOf(dir);
  cards.open = true;
  state.view?.media?.behind();
  cards.listing = null;
  cards.picked.clear();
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
  drawComments();
}

function endBrowsing() {
  if (!browsing()) return;
  cards.open = false;
  $('folder-view').hidden = $('cards-picked').hidden = true;
  viewer.inert = pageTools.on;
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

// The panel in the top bar: what's open, after the folder it's in or the file it came out of. A file right in
// the folder that the sidebar lists needs neither while that shows. The whole path shows when it's pointed at.
let pathDrawn = '';
function drawPath() {
  const dir = placeShown(), file = browsing() ? null : state.path, folder = trimSep(dir), root = listRoot();
  $('cards-list').hidden = !browsing() || cards.key !== null;
  followChanges();
  if (pathDrawn === (pathDrawn = [dir, file, unsaved(file), root].join('|'))) return;
  const holder = file && cameFrom.get(file);
  const within = holder || (!file ? !isTop(folder) && dirName(folder) : dir) || '';
  const parts = [];
  if (within) {
    const to = /^[a-z]:$/i.test(trimSep(within)) ? trimSep(within) + '\\' : within, name = baseName(trimSep(within)) || trimSep(within) || SEP;
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name, title: to, onclick: () => (holder ? openPath(holder) : goTo(to)) });
    if (!holder) b.dataset.folder = to;
    parts.push(b, Object.assign(document.createElement('span'), { textContent: '›', className: 'sep' }));
    if (file && !holder && samePath(folder, root)) for (const el of parts) el.classList.add('listed');
  }
  const full = file ? baseName(file) : dir && (baseName(folder) || folder || SEP);
  const name = Object.assign(document.createElement('span'), { className: full ? 'file' + (unsaved(file) ? ' unsaved' : '') : 'none' });
  // A long name gives way before its ending: "Report for the….pdf".
  const end = file && full.match(/\S{0,12}\.[^.\s]{1,8}$/)?.[0] || '';
  const part = (text, className) => Object.assign(document.createElement('span'), { textContent: text, className });
  if (full) name.append(part(full.slice(0, full.length - end.length), 'start'), part(end, 'end'));
  else name.textContent = 'Find a file';
  $('cards-path').replaceChildren(...parts, name);
  $('btn-search').title = [file || dir, unsaved(file) && 'Not saved', 'Find a file (Ctrl+O)'].filter(Boolean).join('\n');
}

const fileFolder = () => (state.path ? dirName(state.path) : listDir());

function toggleFolder() {
  if (browsing()) leaveFolder();
  else showFolder(fileFolder());
}

// From a file to its folder, and from a folder to the one it's in.
function goUp() {
  if (!browsing()) return cameFrom.has(state.path) ? openPath(cameFrom.get(state.path)) : showFolder(fileFolder());
  if (isTop(trimSep(cards.dir))) toast('This is the top. Ctrl+O twice goes anywhere else.');
  else goTo(dirName(trimSep(cards.dir)));
}

// A drive, a WSL distribution, a network share, or / on Linux, which has no name without its slash: nothing above it to list.
const isTop = (dir) => !dir || /^([a-z]:\\?|\\\\[^\\]+(\\[^\\]*)?)$/i.test(dir);

// Shows a folder at or above this one. Outside the opened folders, the main process has to
// allow it first.
async function goTo(dir) {
  const from = trimSep(placeShown());
  if (samePath(from, dir)) return browsing() ? undefined : showFolder(dir);
  if (!(await window.api.openAbove(from, dir))) return;
  const next = from.slice(trimSep(dir).length + 1).split(SEP)[0];
  showFolder(dir, { at: next ? trimSep(dir) + SEP + next : undefined });
}

// Puts the folder shown in the list on the left.
const listThisFolder = () => (browsing() && cards.key !== '' ? openFolder(cards.dir) : undefined);

const focusCard = () => ($('cards-grid').querySelector('.card[tabindex="0"]') || $('cards-grid')).focus();

const showingHidden = () => cards.showHidden && Boolean(state.root);

// From a file: its folder, with the hidden ones among the rest.
function showHiddenFolders() {
  if (!cards.showHidden) {
    cards.showHidden = true;
    localStorage.setItem('showHidden', 'yes');
  }
  showFolder(state.path && !isLeftOut(state.path) ? fileFolder() : listDir());
}

function toggleHiddenCards() {
  cards.showHidden = !cards.showHidden;
  localStorage.setItem('showHidden', cards.showHidden ? 'yes' : 'no');
  drawCards();
  focusCard();
}

// Reads the folder shown as it is now: new files, empty folders, and the hidden ones, which
// folderItems leaves out. Only this one, since hidden ones such as node_modules can be huge.
async function readCardFolder(dir) {
  const listing = (cards.listing = { dir, dirs: [], files: [], reading: true });
  const r = await window.api.listFolder(dir).catch(() => null);
  if (cards.listing !== listing || !browsing()) return;
  Object.assign(listing, r, { reading: false, failed: !r });
  // Usually the list already knew what's in it, and nothing needs drawing again.
  const names = (items) => items.map((it) => it.name).join('/');
  if (!cards.items.length || names(folderItems().slice(0, MAX_CARDS)) !== names(cards.items)) redrawCards();
}

// After the files changed: the same card keeps the keyboard, and the grid its place.
function redrawCards() {
  const at = document.activeElement;
  const title = at.closest('.card')?.title;
  const inGrid = title !== undefined || at === document.body || at === $('cards-grid') || $('cards-path').contains(at);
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
    cards.focus = Number(same.dataset.index);
  } else {
    focusCard();
  }
}

const isStart = (it) => it.path === cards.at;

// What's in the folder shown: from the list at once, then as it was just read.
function folderItems() {
  let node = cards.key === null ? null : folderTree(state.files, listRoot());
  for (const part of cards.key ? cards.key.split('/') : []) node = node?.dirs.get(part);
  const known = node?.dirs || new Map();
  const read = !cards.listing.reading && !cards.listing.failed;
  const inside = trimSep(cards.dir);
  let folders = (read ? cards.listing.dirs : [...known.keys()]).map((name) => {
    const path = inside + SEP + name;
    return { folder: true, name, path, key: keyOf(path), count: known.get(name)?.count, by: hiddenBy(name, path), system: isSystemFolder(name) };
  });
  if (!showingHidden()) folders = folders.filter((f) => !f.by.length && !f.system);
  const files = read ? cards.listing.files.map((name) => ({ folder: false, path: inside + SEP + name, name }))
    : (node?.files || []).map((f) => ({ folder: false, path: f.path, name: f.full }));
  // By date, the tree's order stands and what it doesn't know follows.
  const order = state.sort === 'date' ? new Map([...known.keys(), ...(node?.files || []).map((f) => f.full)].map((n, i) => [n, i])) : null;
  const sort = (a, b) => (order ? (order.get(a.name) ?? 1e9) - (order.get(b.name) ?? 1e9) : 0) || byName(a.name, b.name);
  return [...folders.sort(sort), ...files.sort(sort)];
}

function drawCards() {
  cards.files = state.files;
  if (cards.listing?.dir !== cards.dir) readCardFolder(cards.dir);
  $('cards-hidden').hidden = !state.root;
  $('cards-hidden').textContent = cards.showHidden ? 'Leave out hidden folders' : 'Show hidden folders';

  const items = folderItems();
  $('cards-note').hidden = items.length <= MAX_CARDS;
  $('cards-note').textContent = `Showing ${MAX_CARDS.toLocaleString()} of ${items.length.toLocaleString()}. Ctrl+O finds the rest.`;
  // Nothing is said while it's being read: that's over before it could be, or the bar along the top shows.
  $('cards-none').hidden = items.length > 0 || cards.listing.reading;
  if (!items.length) quiet($('cards-none'), 'folder', cards.listing.failed ? 'This folder can\'t be read' : 'This folder is empty');
  cards.items = items.slice(0, MAX_CARDS);
  cards.focus = Math.max(0, cards.items.findIndex(isStart));
  thumbsSeen.disconnect();
  forgetSmall();
  $('cards-grid').replaceChildren(...cards.items.map(cardElement));
  $('cards-grid').querySelector('.card:not(.folder)')?.classList.add('first-file');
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
    if (THUMB_KINDS.has(kindOf(it.path)) || drawsSmall(it.path)) {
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
  if (it.folder) return showFolder(it.path);
  if (it.path !== state.path) openPath(it.path);
  else leaveFolder();
}

// On a hidden folder it does the opposite, and shows it again.
async function hideCardFolder(i, how) {
  const it = cards.items[i];
  if (!it?.folder) return;
  if (!state.root || it.key === null) return toast('Only folders in the sidebar can be hidden.');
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
  if (mod && e.key.toLowerCase() === 'h') {
    e.preventDefault();
    if (card) hideCardFolder(Number(card.dataset.index), e.shiftKey ? 'name' : 'path');
    return;
  }
  // An empty folder has no card to go up from.
  if (e.key === 'Backspace') { e.preventDefault(); return goUp(); }
  if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); return pickCards(cards.items); }
  if (e.key === 'Delete' && movable().length) { e.preventDefault(); return void deleteFiles(); }
  if (e.key === 'F2' && card) { e.preventDefault(); return startRename(card.dataset.drag); }
  if (!card) return;
  const i = Number(card.dataset.index);
  const all = [...grid.children];
  // Up and down go to the card in the next row that's nearest: the folders' last row isn't always full.
  const beside = (way) => {
    const rows = [...new Set(all.map((c) => c.offsetTop))], row = rows[rows.indexOf(card.offsetTop) + way];
    const there = all.filter((c) => c.offsetTop === row).sort((a, b) => Math.abs(a.offsetLeft - card.offsetLeft) - Math.abs(b.offsetLeft - card.offsetLeft))[0];
    return there ? Number(there.dataset.index) : -1;
  };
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
    case 'ArrowDown': go(beside(1)); break;
    case 'ArrowUp': go(beside(-1)); break;
    case 'Home': go(0); break;
    case 'End': go(cards.items.length - 1); break;
    case ' ': if (mod) { togglePick(i); break; } // falls through
    case 'Enter': activateCard(i); break;
    case 'ContextMenu': cardMenu(i, card); break;
    case 'F10': if (!e.shiftKey) return; cardMenu(i, card); break;
    default:
      // Typing searches.
      if (e.key.length !== 1 || mod) return;
      openQuick();
      return;
  }
  e.preventDefault();
}

// Previews: a picture's own pixels, or the first page of a PDF, shrunk to 320px. Made
// as cards scroll into view, three at a time, and kept until the file changes.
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
    if (!THUMB_KINDS.has(kindOf(card.thumbPath))) { drawSmall(card); continue; }
    thumbsRunning++;
    const kept = thumbCache.get(card.thumbPath)?.url;
    const put = (url) => {
      if (!url || !card.isConnected) return;
      const img = new Image();
      img.src = url;
      img.alt = '';
      card.querySelector('.thumb').replaceChildren(img);
      card.classList.add('has-thumb');
      card.classList.toggle('paper', kindOf(card.thumbPath) === 'pdf');
    };
    put(kept);
    thumbFor(card.thumbPath)
      .then((url) => url !== kept && put(url))
      .catch(() => {})
      .finally(() => { thumbsRunning--; pumpThumbs(); });
  }
}

async function thumbFor(path) {
  const time = await timeOf(path);
  const kept = thumbCache.get(path);
  if (kept?.time === time) return kept.url;
  const bytes = await readPreview(path);
  if (!bytes) return null;
  const c = document.createElement('canvas');
  const W = 320;
  if (kindOf(path) === 'pdf') {
    const task = startPdf(await loadPdf(), bytes);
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
    const url = URL.createObjectURL(isHeic(path) ? await jpegOf(bytes) : new Blob([bytes], extOf(path) === 'svg' ? { type: 'image/svg+xml' } : {}));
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
  if (kept) URL.revokeObjectURL(kept.url);
  thumbCache.delete(path);
  thumbCache.set(path, { time, url });
  // Keep the newest 600.
  if (thumbCache.size > 600) {
    const [old, { url: oldUrl }] = thumbCache.entries().next().value;
    URL.revokeObjectURL(oldUrl);
    thumbCache.delete(old);
  }
  return url;
}
