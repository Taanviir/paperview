// The top of the sidebar's list: the pinned folders, and after them the last one opened that isn't pinned. One is
// open at a time, with what's in it under it. The main process keeps the pins, since those folders stay readable.

const pins = { list: [], extra: null };

const samePath = (a, b) => (onLinux ? trimSep(a) === trimSep(b) : trimSep(a).toLowerCase() === trimSep(b).toLowerCase());
const pinOf = (dir) => pins.list.findIndex((p) => samePath(p, dir));
const topFolders = () => [...pins.list, ...(pins.extra && pinOf(pins.extra) < 0 ? [pins.extra] : [])];
const isListed = (dir) => Boolean(state.root) && samePath(dir, state.root);

// Their rows. Two with the same name say where they are.
function topRows() {
  const all = topFolders(), names = all.map((d) => baseName(trimSep(d)) || d);
  return all.map((path, i) => ({
    folder: true, top: true, depth: 0, key: 'top ' + path, path, name: names[i], open: isListed(path) && state.rootOpen, pos: i + 1, size: all.length,
    where: names.filter((n) => n.toLowerCase() === names[i].toLowerCase()).length > 1 ? baseName(trimSep(dirName(trimSep(path)))) || dirName(path) : '',
  }));
}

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
  // The open one stays in the list until another is opened.
  if (at >= 0 && isListed(dir)) pins.extra = dir;
  await setPins(at < 0 ? [...pins.list, dir] : pins.list.filter((_p, i) => i !== at));
  if ((pinOf(dir) < 0) === (at < 0)) return;  // it couldn't, and said why
  if (at < 0) setSidebar(true);
  toast(at < 0 ? `"${name}" is pinned.` : `"${name}" is no longer pinned.`, 1800);
}

function movePin(dir, by) {
  const from = pinOf(dir), to = from + by, list = [...pins.list];
  if (from < 0 || to < 0 || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
  return setPins(list);
}

// Takes the one that isn't pinned out of the list. What's open stays open.
function dropExtra() {
  if (isListed(pins.extra)) {
    keepFolds();
    listSeq++;
    Object.assign(state, { root: null, files: [], repos: [], stubs: [], listing: 'done' });
  }
  pins.extra = null;
  refreshList();
}

window.api.getPins().then((list) => { pins.list = list; renderList(); });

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
  if (!from || !confirmDiscard()) return;
  if (from.session) await restoreSession();
  else if (from.folder) showFolder(from.folder);
  else if (await openPath(from.path) === undefined) return;
  if (alone.on) endAlone();
}
const aloneFrom = () => { const at = alone.from?.folder || alone.from?.path || alone.from?.session?.root; return at ? baseName(trimSep(at)) || at : ''; };
$('btn-back').onclick = leaveAlone;
