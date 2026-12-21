// Browsing folders in the window (Ctrl+G), in place of the open file.

// One folder at a time, like Explorer's large icons: subfolders as cards with their file
// counts, files as cards with a preview. Showing one level keeps it quick in a tree of
// tens of thousands of files; search looks through all of them.
//
// at: the file or folder the keyboard starts on. files: the list the cards were drawn from.
// listing: what's really in the folder shown, read when hidden folders are shown too.
const cards = { open: false, key: '', at: '', items: [], files: null, focus: 0, showHidden: localStorage.getItem('showHidden') === 'yes', listing: null };
const MAX_CARDS = 1500;

const browsing = () => cards.open;
const parentKey = (key) => key.split('/').slice(0, -1).join('/');
// The folder of a file, relative to the opened one.
const folderKey = (path) => (isInside(path, listRoot()) ? path.slice(listRoot().length + 1).split(/[\\/]/).slice(0, -1).join('/') : '');

// key: the folder, relative to the opened one. at: what to start on, else where we came from.
function showFolder(key, { focus = true, at } = {}) {
  if (!listDir()) { toast('Open a folder first.'); return false; }
  const from = browsing() ? cards.key : null;
  cards.at = at || (from && parentKey(from) === key ? from : state.path);
  cards.key = key;
  cards.open = true;
  cards.listing = null;
  $('cards-search').value = '';
  $('folder-view').hidden = false;
  viewer.inert = true;
  drawCards();
  rememberVisit({ root: listDir(), folder: cards.key });
  if (cards.key) reveal(folderPath(cards.key));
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
  $('folder-view').hidden = true;
  viewer.inert = false;
  document.body.classList.remove('browsing');
}

function showBrowsing() {
  document.body.classList.toggle('browsing', browsing());
  showTitle();
  drawTabs();
  syncEditor();
  renderList();
}

function showTitle() {
  const name = browsing() ? baseName(cards.key) || baseName(listRoot()) || listRoot() : state.path && baseName(state.path);
  document.title = name ? name + ' — Paperview' : 'Paperview';
}

function toggleFolder() {
  if (browsing()) leaveFolder();
  else showFolder(state.path ? folderKey(state.path) : '');
}

// From a file to its folder, and from a folder to the one it's in.
function goUp() {
  if (!browsing()) return showFolder(state.path ? folderKey(state.path) : '');
  if (cards.key) showFolder(parentKey(cards.key));
  else toast('This is the folder you opened. Ctrl+O opens another.');
}

const focusCard = () => ($('cards-grid').querySelector('.card[tabindex="0"]') || $('cards-path').lastElementChild).focus();

const showingHidden = () => cards.showHidden && Boolean(state.root);

function toggleHiddenCards() {
  cards.showHidden = !cards.showHidden;
  localStorage.setItem('showHidden', cards.showHidden ? 'yes' : 'no');
  cards.listing = null;
  drawCards();
  focusCard();
}

// Only the folder shown is read: hidden ones such as node_modules can be huge.
async function readCardFolder(dir) {
  const listing = (cards.listing = { dir, dirs: [], files: [], reading: true });
  const r = await window.api.listFolder(dir).catch(() => null);
  if (cards.listing !== listing) return;
  Object.assign(listing, r, { reading: false, failed: !r });
  if (browsing() && !$('cards-search').value.trim()) redrawCards();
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

const isStart = (it) => (it.folder ? it.key : it.path) === cards.at;

// The folder's cards with the hidden folders among them. node: the folder in the list's
// tree, missing when it's hidden itself.
function withHidden(node) {
  const { dirs, files } = cards.listing;
  const known = node?.dirs || new Map();
  const folders = [...new Set([...known.keys(), ...dirs])].map((name) => {
    const key = cards.key ? cards.key + '/' + name : name;
    const by = hiddenBy(name, folderPath(key));
    return { folder: true, name, key, count: known.get(name)?.count, by, system: isSystemFolder(name) };
  });
  // By date, the tree's order stands and the folders it doesn't know follow.
  if (state.sort !== 'date') folders.sort((a, b) => byName(a.name, b.name));
  const inside = folderPath(cards.key);
  return [...folders, ...(node ? node.files.map((f) => ({ folder: false, path: f.path, name: f.full }))
    : [...files].sort(byName).map((name) => ({ folder: false, path: inside + '\\' + name, name })))];
}

function drawCards() {
  cards.files = state.files;
  const root = listRoot();
  const top = folderTree(state.files, root, '');
  const query = $('cards-search').value.trim().toLowerCase();
  let node = top;
  for (const part of cards.key ? cards.key.split('/') : []) node = node?.dirs.get(part);
  const all = showingHidden();
  if (!node && !all) [node, cards.key] = [top, ''];
  $('cards-up').disabled = !cards.key;
  $('cards-close').hidden = !state.path;
  $('cards-hidden').hidden = !state.root;
  $('cards-hidden').setAttribute('aria-pressed', cards.showHidden);

  // The path: the opened folder, then each folder down to this one, each one clickable.
  const crumbs = [['', baseName(root) || root], ...cards.key.split('/').filter(Boolean)
    .map((part, i, all) => [all.slice(0, i + 1).join('/'), part])];
  $('cards-path').replaceChildren(...crumbs.flatMap(([key, name], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.onclick = () => showFolder(key);
    return i ? [Object.assign(document.createElement('span'), { textContent: '›', className: 'sep' }), b] : [b];
  }));
  $('cards-path').hidden = Boolean(query);

  let items;
  if (query) {
    items = (treeCache.order || [])
      .filter((p) => p.slice(root.length + 1).toLowerCase().includes(query))
      .map((p) => ({ folder: false, path: p, name: baseName(p), where: dirName(p).slice(root.length + 1) || baseName(root) }));
  } else if (all) {
    if (cards.listing?.dir !== folderPath(cards.key)) readCardFolder(folderPath(cards.key));
    items = withHidden(node);
  } else {
    items = [
      ...[...node.dirs].map(([name, child]) => ({ folder: true, name, key: cards.key ? cards.key + '/' + name : name, count: child.count })),
      ...node.files.map((f) => ({ folder: false, path: f.path, name: f.full })),
    ];
  }
  $('cards-note').hidden = items.length <= MAX_CARDS && items.length > 0;
  $('cards-note').textContent = !items.length ? (query ? 'No files match.' : all && cards.listing.reading ? 'Reading…' : all && cards.listing.failed ? 'This folder could not be read.' : 'This folder is empty.')
    : `Showing ${MAX_CARDS.toLocaleString()} of ${items.length.toLocaleString()}. Search to narrow them down.`;
  cards.items = items.slice(0, MAX_CARDS);
  cards.focus = Math.max(0, cards.items.findIndex(isStart));
  thumbsSeen.disconnect();
  $('cards-grid').replaceChildren(...cards.items.map(cardElement));
  $('cards-grid').scrollTop = 0;
}

function cardElement(it, i) {
  const card = document.createElement('div');
  const hidden = Boolean(it.by?.length || it.system);
  card.className = 'card ' + (it.folder ? 'folder' : 'file kind-' + kindOf(it.path)) + (hidden ? ' hidden-one' : '');
  card.tabIndex = i === cards.focus ? 0 : -1;
  card.dataset.index = i;
  card.role = 'button';
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  thumb.innerHTML = icon(it.folder ? 'folder' : kindOf(it.path));
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = it.name;
  const sub = document.createElement('div');
  sub.className = 'sub';
  sub.textContent = hidden ? 'Hidden' : it.folder && it.count === undefined ? 'Folder' : it.folder ? (it.count === 1 ? '1 file' : `${it.count.toLocaleString()} files`) : it.where || extOf(it.path).toUpperCase();
  card.append(thumb, name, sub);
  card.title = it.folder ? it.key : it.path;
  if (it.folder) {
    if (!it.system) card.append(hideButton(it.name, hidden));
  } else {
    card.draggable = true;
    card.dataset.drag = it.path;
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
  if (it?.by?.length || it?.system) return;
  if (it?.folder) showFolderMenu(it, card, x, y);
  else if (it) showFileMenu(it.path, card, x, y);
}

function activateCard(i, newTab = false) {
  const it = cards.items[i];
  if (!it) return;
  if (it.folder) return showFolder(it.key);
  if (newTab) openInNewTab(it.path);
  else if (it.path !== state.path) openPath(it.path);
  else leaveFolder();
}

// On a hidden folder it does the opposite, and shows it again.
async function hideCardFolder(i, how) {
  const it = cards.items[i];
  if (!it?.folder) return;
  if (it.system) return toast('Paperview always leaves this folder out of the list.');
  if (it.by?.length) {
    for (const [kind, value] of it.by) await showHiddenAgain(kind, value);
    toast(it.by.some(([kind]) => kind === 'names') ? `Folders named "${it.name}" are back in the list.` : `"${it.name}" is back in the list.`);
  } else {
    hideFolder(how, it, true);
  }
  drawCards();
  $('cards-grid').querySelector(`[data-index="${Math.min(i, cards.items.length - 1)}"]`)?.focus();
}

// Arrow keys move through the grid by its columns; Enter opens; Backspace goes up a folder.
function onCardsKey(e) {
  const card = e.target.closest('.card');
  const grid = $('cards-grid');
  const mod = e.ctrlKey || e.metaKey;
  if (e.altKey) return;
  if (e.key === 'Escape') {
    if (!$('cards-search').value) return;  // back to the file, in start.js
    e.preventDefault();
    $('cards-search').value = '';
    drawCards();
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
  };
  switch (e.key) {
    case 'ArrowRight': go(i + 1); break;
    case 'ArrowLeft': go(i - 1); break;
    case 'ArrowDown': go(Math.min(cards.items.length - 1, i + cols)); break;
    case 'ArrowUp': i < cols ? $('cards-search').focus() : go(i - cols); break;
    case 'Home': go(0); break;
    case 'End': go(cards.items.length - 1); break;
    case 'Enter':
    case ' ': activateCard(i, mod); break;
    case 'ContextMenu': cardMenu(i, card); break;
    case 'F10': if (!e.shiftKey) return; cardMenu(i, card); break;
    default:
      // Typing searches.
      if (e.key.length !== 1 || mod) return;
      $('cards-search').focus();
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
