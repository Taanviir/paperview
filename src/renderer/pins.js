// Pinned folders, as tiles above the file list: a click puts one in the list and shows what's
// in it, and files dropped on one move there. The main process keeps them, since pinned folders stay readable.

const pins = { list: [], focus: 0 };

const samePath = (a, b) => (onLinux ? trimSep(a) === trimSep(b) : trimSep(a).toLowerCase() === trimSep(b).toLowerCase());
const pinOf = (dir) => pins.list.findIndex((p) => samePath(p, dir));

function drawPins() {
  const box = $('pins');
  const hadFocus = box.contains(document.activeElement);
  const names = pins.list.map((p) => baseName(trimSep(p)) || p);
  pins.focus = Math.max(0, Math.min(pins.focus, pins.list.length - 1));
  box.hidden = !pins.list.length;
  box.replaceChildren(...pins.list.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${pinIcon(names[i])}<span class="name"></span>${icon('pin', 'pin')}`;
    b.querySelector('.name').textContent = names[i];
    // Two with the same name say where they are.
    if (names.filter((n) => n.toLowerCase() === names[i].toLowerCase()).length > 1) {
      b.append(Object.assign(document.createElement('span'), { className: 'where', textContent: baseName(trimSep(dirName(trimSep(p)))) || dirName(p) }));
    }
    b.title = `${names[i]} (pinned)\n${p}`;
    b.dataset.folder = p;
    b.dataset.index = i;
    b.tabIndex = i === pins.focus ? 0 : -1;
    return b;
  }));
  markPin();
  if (hadFocus) box.children[pins.focus]?.focus();
}

// The one being browsed. The file list doesn't mark it as well.
function markPin() {
  for (const b of $('pins').children) b.classList.toggle('current', browsing() && samePath(b.dataset.folder, cards.dir));
  document.body.classList.toggle('on-pin', browsing() && pinOf(cards.dir) >= 0);
}

async function setPins(list) {
  try {
    pins.list = await window.api.setPins(list);
  } catch (e) {
    toast(plainError(e), 5000);
  }
  drawPins();
}

async function togglePin(dir) {
  const at = pinOf(dir);
  const name = baseName(trimSep(dir)) || dir;
  if (at < 0 && pins.list.length >= 100) return toast('There\'s room for 100 pins. Unpin a folder first.', 4000);
  if (at < 0) await window.api.openAbove(trimSep(placeShown()), dir);
  await setPins(at < 0 ? [...pins.list, dir] : pins.list.filter((_p, i) => i !== at));
  if ((pinOf(dir) < 0) === (at < 0)) return;  // it couldn't, and said why
  if (at < 0) setSidebar(true);
  toast(at < 0 ? `"${name}" is pinned.` : `"${name}" is no longer pinned.`, 1800);
}

function openPin(i) {
  const dir = pins.list[i];
  if (!dir) return;
  pins.focus = i;
  stopFollowing();
  if (state.root && samePath(state.root, dir)) showFolder(state.root);
  else openFolder(dir);
}

function movePin(from, to) {
  if (to < 0 || to >= pins.list.length || to === from) return;
  const list = [...pins.list];
  list.splice(to, 0, ...list.splice(from, 1));
  pins.focus = to;
  return setPins(list);
}

function showPinMenu(b, x, y) {
  fileMenuPath = b.dataset.folder;
  showMenu($('pin-menu'), b, x, y);
}

function onPinKey(e) {
  const i = Number(document.activeElement.dataset.index);
  const go = (to) => {
    const b = $('pins').children[to];
    if (!b) return e.key === 'ArrowDown' && focusRow(Math.max(0, tree.focus));
    $('pins').children[i].tabIndex = -1;
    b.tabIndex = 0;
    pins.focus = to;
    b.focus();
  };
  const all = [...$('pins').children];
  const cols = all.filter((b) => b.offsetTop === all[0].offsetTop).length;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (step && !e.altKey) e.ctrlKey ? movePin(i, i + step) : go(i + step);
  else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) showPinMenu(document.activeElement);
  else return;
  e.preventDefault();
  e.stopPropagation();
}

// Dragging a pin changes its place. The pointer is held by the box, so letting
// go of a dragged pin doesn't click it.
let pinDrag = null;
$('pins').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (b && e.button === 0) pinDrag = { b, from: Number(b.dataset.index), x: e.clientX, y: e.clientY, on: false };
});
$('pins').addEventListener('pointermove', (e) => {
  if (!e.buttons) pinDrag = null;  // let go of outside the box before it was dragged
  if (!pinDrag || (!pinDrag.on && Math.hypot(e.clientX - pinDrag.x, e.clientY - pinDrag.y) < 5)) return;
  const box = $('pins');
  if (!pinDrag.on) {
    pinDrag.on = true;
    box.setPointerCapture(e.pointerId);
    pinDrag.b.classList.add('dragged');
  }
  const others = [...box.children].filter((b) => b !== pinDrag.b);
  const next = others.find((b) => { const r = b.getBoundingClientRect(); return e.clientY < r.top || (e.clientY < r.bottom && e.clientX < r.left + r.width / 2); }) || null;
  if (pinDrag.b.nextElementSibling !== next) box.insertBefore(pinDrag.b, next);
});
$('pins').addEventListener('pointerup', () => {
  const d = pinDrag;
  pinDrag = null;
  if (!d?.on) return;
  d.b.classList.remove('dragged');
  movePin(d.from, [...$('pins').children].indexOf(d.b));
});
$('pins').addEventListener('pointercancel', () => { pinDrag = null; drawPins(); });
$('pins').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) openPin(Number(b.dataset.index)); });
$('pins').addEventListener('keydown', onPinKey);
$('pins').addEventListener('contextmenu', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.preventDefault();
  showPinMenu(b, e.clientX, e.clientY);
});

window.api.getPins().then((list) => { pins.list = list; drawPins(); });
