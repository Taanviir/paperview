// The pinned folders, as tiles at the top of the sidebar. The list under it is of the folder that's open.
// The main process keeps the pins, since those folders stay readable.

const pins = { list: [] };

const samePath = (a, b) => (onLinux ? trimSep(a) === trimSep(b) : trimSep(a).toLowerCase() === trimSep(b).toLowerCase());
const pinOf = (dir) => pins.list.findIndex((p) => samePath(p, dir));
const isListed = (dir) => Boolean(state.root) && samePath(dir, state.root);

// Two with the same name say where they are.
function drawPins() {
  const names = pins.list.map((p) => baseName(trimSep(p)) || p), now = JSON.stringify([pins.list, state.root]);
  $('pins').hidden = !pins.list.length;
  if (drawPins.last === (drawPins.last = now)) return;
  const had = $('pin-list').contains(document.activeElement) ? document.activeElement.dataset.folder : null;
  $('pin-list').replaceChildren(...pins.list.map((path, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${pinIcon(names[i])}<span class="name"></span>`;
    b.lastElementChild.textContent = names[i];
    if (names.filter((n) => n.toLowerCase() === names[i].toLowerCase()).length > 1) b.append(Object.assign(document.createElement('span'), { className: 'where', textContent: baseName(trimSep(dirName(trimSep(path)))) || dirName(path) }));
    b.title = path;
    b.dataset.folder = path;
    if (isListed(path)) b.setAttribute('aria-current', 'true');
    li.append(b);
    return li;
  }));
  if (had) [...$('pin-list').querySelectorAll('button')].find((b) => samePath(b.dataset.folder, had))?.focus();
}

// A click lists what's in it, and leaves the file in the window alone. On the one that's listed, or twice, it shows as cards.
const pinAt = (e) => e.target.closest('#pin-list button')?.dataset.folder;
$('pin-list').addEventListener('click', (e) => {
  const dir = pinAt(e);
  if (!dir || e.detail > 1) return;
  stopFollowing();
  isListed(dir) ? showFolder(dir, { focus: false }) : openFolder(dir, true);
});
$('pin-list').addEventListener('dblclick', (e) => { const dir = pinAt(e); if (dir && !browsing()) openFolder(dir); });
$('pin-list').addEventListener('contextmenu', (e) => {
  const path = pinAt(e);
  if (!path) return;
  e.preventDefault();
  showFolderMenu({ folder: true, place: true, key: null, path, name: baseName(trimSep(path)) || path }, e.target.closest('button'), e.clientX, e.clientY);
});
// The arrow keys go through them, and with Ctrl move one, as dragging does.
$('pin-list').addEventListener('keydown', (e) => {
  const all = [...$('pin-list').children], i = all.indexOf(e.target.closest('li')), cols = all.filter((li) => li.offsetTop === all[0].offsetTop).length;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (!step || e.altKey || e.shiftKey) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.ctrlKey) movePin(i, i + step);
  else if (all[i + step]) all[i + step].firstElementChild.focus();
  else if (e.key === 'ArrowDown') focusRow(0);
});

// The list holds the pointer meanwhile, so letting go of a dragged one doesn't click it.
let pinDrag = null;
$('pin-list').addEventListener('pointerdown', (e) => {
  const li = e.target.closest('#pin-list li');
  pinDrag = li && e.button === 0 ? { li, from: [...li.parentElement.children].indexOf(li), x: e.clientX, y: e.clientY, on: false } : null;
});
$('pin-list').addEventListener('pointermove', (e) => {
  if (!e.buttons) pinDrag = null;  // let go of outside the list before it was dragged
  if (!pinDrag || (!pinDrag.on && Math.hypot(e.clientX - pinDrag.x, e.clientY - pinDrag.y) < 5)) return;
  const { li } = pinDrag, list = $('pin-list');
  if (!pinDrag.on) {
    pinDrag.on = true;
    list.setPointerCapture(e.pointerId);
    li.classList.add('dragged');
  }
  const next = [...list.children].find((o) => { const r = o.getBoundingClientRect(); return o !== li && (e.clientY < r.top || (e.clientY < r.bottom && e.clientX < r.left + r.width / 2)); }) || null;
  if (li.nextElementSibling !== next) list.insertBefore(li, next);
});
const dropPin = (e) => {
  const d = pinDrag;
  pinDrag = null;
  if (!d?.on) return;
  const to = e.type === 'pointerup' ? [...$('pin-list').children].indexOf(d.li) : d.from;
  drawPins.last = null;
  to === d.from ? drawPins() : movePin(d.from, to);
};
for (const type of ['pointerup', 'pointercancel']) $('pin-list').addEventListener(type, dropPin);

// The open folder's own row, with what's in it under it.
const rootRow = () => ({ folder: true, top: true, depth: 0, key: 'top ' + state.root, path: state.root, name: baseName(trimSep(state.root)) || state.root, open: state.rootOpen, pos: 1, size: 1 });

async function setPins(list) {
  try {
    pins.list = await window.api.setPins(list);
  } catch (e) {
    toast(plainError(e), 5000);
  }
  renderList();
}

async function togglePin(dir) {
  const at = pinOf(dir), name = baseName(trimSep(dir)) || dir;
  if (at < 0 && pins.list.length >= 100) return toast('There\'s room for 100 pins. Unpin a folder first.', 4000);
  if (at < 0) await window.api.openAbove(trimSep(placeShown()), dir);
  await setPins(at < 0 ? [...pins.list, dir] : pins.list.filter((_p, i) => i !== at));
  if ((pinOf(dir) < 0) === (at < 0)) return;  // it couldn't, and said why
  if (at < 0) setSidebar(true);
  toast(at < 0 ? `"${name}" is pinned.` : `"${name}" is no longer pinned.`, 1800);
}

function movePin(from, to) {
  if (to < 0 || to >= pins.list.length) return;
  const list = [...pins.list];
  list.splice(to, 0, ...list.splice(from, 1));
  return setPins(list);
}

// ---------- a file by itself ----------

// A file from outside the listed folders, such as a download opened from the browser, has the window to itself. The
// list stays what it was, out of the way, and a button leads back. from: { path, folder, session } to go back to.
const alone = { on: false, from: null };

const whereNow = () => (state.path || browsing() ? { path: state.path, folder: browsing() ? cards.dir : null } : null);
function goAlone(from) {
  if (alone.on) return;
  Object.assign(alone, { on: true, from });
  showSide(false);
  updateTools();
}
// Once a file of the list or a folder shows, it's as before.
function checkAlone() {
  if (alone.on && (browsing() || !state.path || (state.root && isInside(state.path, state.root)))) endAlone();
}
function endAlone() {
  Object.assign(alone, { on: false, from: null });
  showSide(!localStorage.getItem('sidebarHidden'));
  updateTools();
}
async function leaveAlone() {
  const { from } = alone;
  if (!from || (notSaved() && !(await confirmDiscard()))) return;
  if (from.session) await restoreSession();
  else if (from.folder) showFolder(from.folder);
  else if (await openPath(from.path) === undefined) return;
  if (alone.on) endAlone();
}
const aloneFrom = () => { const at = alone.from?.folder || alone.from?.path || alone.from?.session?.root; return at ? baseName(trimSep(at)) || at : ''; };
$('btn-back').onclick = leaveAlone;
