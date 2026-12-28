// A second file beside the open one, main-process side: quick look's page, laid over the right half of the window.
// It can read only the file it shows, and does nothing to it. src/renderer/beside.js is the main page's end.
const { WebContentsView, ipcMain, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { kindOf } = require('../renderer/file-types.js');
const { within } = require('../access.js');

const LOOKS = 1500;  // how often it looks whether the file changed: what WSL has can't be watched

let given = {}, win = null, view = null, ready = null, own = null, file = null, stop = () => {};

const isBeside = (contents) => Boolean(view) && contents === view.webContents;
const allows = (p) => Boolean(file) && typeof p === 'string' && (p === file || (kindOf(p) === 'image' && within(path.resolve(p), path.dirname(file))));

function makeView() {
  if (!own) {
    own = session.fromPartition('beside');  // remembers nothing
    given.prepare(own, async (p) => allows(p));
  }
  view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), session: own, additionalArguments: ['--look', '--beside'] } });
  view.setBackgroundColor(given.background());
  view.webContents.setWindowOpenHandler(({ url }) => { given.openLink(url); return { action: 'deny' }; });
  view.webContents.on('will-frame-navigate', (e) => e.preventDefault());
  view.webContents.on('render-process-gone', close);
  ready = new Promise((resolve) => view.webContents.ipc.handleOnce('look-ready', resolve));
  view.webContents.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.contentView.addChildView(view);
}

function watch(p) {
  const changed = (now, was) => { if (file === p && now.mtimeMs && now.mtimeMs !== was.mtimeMs) view?.webContents.send('look-again', p); };
  fs.watchFile(p, { interval: LOOKS, persistent: false }, changed);
  return () => fs.unwatchFile(p, changed);
}
async function show(p) {
  stop();
  file = p;
  if (!view) makeView();
  stop = watch(p);
  await ready;
  if (file === p) view?.webContents.send('look', p);
}
function close() {
  if (!view) return;
  stop();
  const { webContents } = view;
  win?.contentView.removeChildView(view);
  view = ready = file = null;
  webContents.close();
  win?.webContents.send('beside-closed');
}

// What its page asks for, by the names quick look's has. Anything else is refused in main.js.
const ASKS = {
  'look-read': (p) => { if (!allows(p)) throw new Error('It reads only what it shows.'); return given.read(p); },
  'look-zip': (p) => { if (p !== file) throw new Error('It reads only what it shows.'); return given.contents(p); },
  'look-drawn': () => {},
  'look-hide': () => { win.webContents.focus(); close(); },
  'look-open': () => win.webContents.send('beside-swap', file),
  // A shortcut it has no use for goes to the main page, as the editor's do.
  'look-key': (key) => { win.webContents.focus(); win.webContents.send('edit-key', key); },
};

// mustAllow(path): throws if the page may not read it. The rest is as for quick look.
function setupBeside(options) {
  given = options;
  const fromPage = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== win?.webContents) throw new Error('Only the main page can do this.');
    return fn(...args);
  });
  fromPage('beside-open', async (p) => { await given.mustAllow(p); await show(p); });
  fromPage('beside-close', close);
  fromPage('beside-visible', (on) => view?.setVisible(on === true));
  fromPage('beside-still', async () => { const still = await view?.webContents.capturePage().catch(() => null); return still && !still.isEmpty() ? still.toDataURL() : null; });
  fromPage('beside-bounds', (r) => view?.setBounds(Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.max(0, Math.round(Number(r?.[k]) || 0))]))));
}
function attachBeside(parent) {
  win = parent;
  win.on('closed', () => { win = null; close(); });
}

module.exports = { isBeside, askBeside: (channel, ...args) => ASKS[channel]?.(...args), setupBeside, attachBeside };
