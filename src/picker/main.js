// The Open panel (Ctrl+O), main-process side. It's a page of its own laid over the window,
// not part of the page that shows documents: it can list any folder and whatever is picked
// in it gets opened, and a document must not be able to do either.
const { WebContentsView, ipcMain, dialog, app } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { execFile } = require('child_process');
const { knownFolders, readFolders } = require('./folders.js');
const { KINDS, ALL_EXTS, kindOf } = require('../renderer/file-types.js');

let view = null;
let win = null;
let loaded = null;
let browse = null;  // asks with the system's own dialog; false if nothing was picked
let mode = 'open';  // or 'compare': a file to compare the open one with; 'move': a folder to move files to; 'pages': a PDF to add the pages of

// isDoc: whether a file is worth listing. recent: the folders opened before,
// newest first. pinned: the pinned ones. pick: called with the file or folder picked.
function setupPicker({ isDoc, recent, pinned, pick }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== view?.webContents) throw new Error('Only the Open panel can do this.');
    return fn(...args);
  });

  handle('picker-places', async () => ({
    recent: recent(),
    pinned: pinned(),
    home: app.getPath('home'),
    folders: ['desktop', 'documents', 'downloads'].map((k) => app.getPath(k)),
    drives: await drives(),
    distros: (await wslDistros()).map((d) => d.name),
  }));
  handle('picker-wsl-home', wslHome);
  // Folders to find by name: those known now. The panel hears when a new reading differs.
  handle('picker-folders', async () => {
    const now = await knownFolders(path.join(app.getPath('userData'), 'folders.json'));
    readFolders(() => folderRoots(recent())).then((changed) => changed && view?.webContents.send('picker-folders-changed')).catch(() => {});
    return now;
  });
  // The folders and files in dir, or null if it can't be read.
  handle('picker-list', async (dir) => {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => null);
    if (!entries) return null;
    const out = { dirs: [], files: [] };
    await Promise.all(entries.map(async (e) => {
      if (/^\$|^System Volume Information$/.test(e.name)) return;
      const st = e.isSymbolicLink() ? await fs.stat(path.join(dir, e.name)).catch(() => null) : e;
      if (st?.isDirectory()) out.dirs.push(e.name);
      else if (st?.isFile() && isDoc(e.name)) out.files.push(e.name);
    }));
    return out;
  });
  // Returns what went wrong, if anything.
  handle('picker-pick', async (p) => {
    const st = await fs.stat(p).catch(() => null);
    if (!st) return 'That is no longer there.';
    if (mode === 'compare' && !st.isFile()) return 'Pick a file to compare with.';
    if (mode === 'pages' && !(st.isFile() && kindOf(p) === 'pdf')) return 'Pick a PDF.';
    if (mode === 'move' && !st.isDirectory()) return 'Pick a folder to move to.';
    hidePicker();
    pick(path.resolve(p), mode);  // without the slash that ends a typed folder
  });
  handle('picker-browse', async (folder) => { if (!(await browse(folder))) view.webContents.focus(); });
  browse = async (folder, defaultPath) => {
    const r = await dialog.showOpenDialog(win, folder ? { properties: ['openDirectory'] } : {
      defaultPath,
      properties: ['openFile'],
      filters: mode === 'pages' ? [{ name: KINDS.pdf.label, extensions: KINDS.pdf.exts }] : [
        { name: 'All files', extensions: ['*'] },
        { name: 'Documents and pictures', extensions: ALL_EXTS },
        ...Object.values(KINDS).map((k) => ({ name: k.label, extensions: k.exts })),
      ],
    });
    if (r.canceled) return false;
    hidePicker();
    pick(r.filePaths[0], mode);
    return true;
  };
  handle('picker-close', hidePicker);
}

function createView(parent) {
  win = parent;
  view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  view.setBackgroundColor('#00000000');
  view.setVisible(false);
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.webContents.on('will-frame-navigate', (e) => e.preventDefault());
  const cover = () => {
    const { width, height } = win.getContentBounds();
    view.setBounds({ x: 0, y: 0, width, height });
  };
  cover();
  win.on('resize', cover);
  win.on('closed', () => (view = win = null));
  win.contentView.addChildView(view);
  const load = () => (loaded = view.webContents.loadFile(path.join(__dirname, 'index.html')));
  view.webContents.on('render-process-gone', (_e, { reason }) => { if (reason !== 'clean-exit' && win) { hidePicker(); load(); } });
  load();
}

// start: the folder to show first; in Compare and for adding pages, the open file.
async function showPicker(start, how, count) {
  mode = ['compare', 'move', 'pages'].includes(how) ? how : 'open';
  start = typeof start === 'string' ? start : '';
  // The panel only knows Windows' paths, and those of WSL.
  if (mode === 'pages' && process.platform !== 'win32') return void (await browse(false, path.dirname(start)));
  const twins = mode === 'compare' ? await sameNameNearby(start) : [];
  await loaded;
  win.contentView.addChildView(view);  // over the editor, if that came later
  view.setVisible(true);
  view.webContents.focus();
  view.webContents.send('picker-show', ['compare', 'pages'].includes(mode) ? path.dirname(start) : start, mode, twins, Number(count) || 1);
}

// Files with the same name in the folders beside this one's, such as before\report.docx
// next to after\report.docx.
async function sameNameNearby(file) {
  if (!file) return [];
  const dir = path.dirname(file), parent = path.dirname(dir);
  const names = await fs.readdir(parent, { withFileTypes: true }).catch(() => []);
  const found = await Promise.all(names.filter((e) => e.isDirectory() && path.join(parent, e.name) !== dir).map(async (e) => {
    const p = path.join(parent, e.name, path.basename(file));
    return (await fs.stat(p).catch(() => null))?.isFile() ? p : null;
  }));
  return found.filter(Boolean);
}

function hidePicker() {
  view.setVisible(false);
  win.webContents.focus();
  win.webContents.send('picker-closed');
}

// Where to look for folders: the home folder, that of each WSL distribution used before (so
// none starts just for this), and beside the folders opened before, unless that's a whole drive.
async function folderRoots(recent) {
  const distros = [...new Set(recent.map((d) => /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)/i.exec(d)?.[1]).filter(Boolean))];
  const homes = await Promise.all(distros.map(async (d) => `\\\\wsl.localhost\\${d}` + (await wslHome(d)).replace(/\//g, '\\')));
  const top = (d) => path.dirname(d) === d;
  const beside = recent.map((d) => path.resolve(path.dirname(d))).filter((d) => !top(d));
  return [app.getPath('home'), ...homes.filter((d) => !d.endsWith('\\')), ...beside, ...recent.map((d) => path.resolve(d)).filter((d) => !top(d))];
}

// A drive that doesn't answer within a second, such as a lost network drive, is left out.
async function drives() {
  if (process.platform !== 'win32') return ['/'];
  const all = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => c + ':\\');
  const there = await Promise.all(all.map((d) => Promise.race([
    fs.access(d).then(() => true, () => false),
    new Promise((r) => setTimeout(() => r(false), 1000)),
  ])));
  return all.filter((_d, i) => there[i]);
}

// Installed WSL distributions from the registry, so none has to start just to be listed.
// The default one comes first; Docker Desktop's own ones are left out.
function wslDistros() {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss';
  return new Promise((resolve) => execFile('reg.exe', ['query', key, '/s'], { windowsHide: true }, (err, out) => {
    if (err) return resolve([]);
    const value = (block, name) => new RegExp(`^\\s+${name}\\s+REG_\\w+\\s+(.*)$`, 'm').exec(block)?.[1].trim();
    const blocks = out.split(/\r?\n(?=HKEY_)/);
    const fallback = blocks.map((b) => value(b, 'DefaultDistribution')).find(Boolean);
    const distros = blocks
      .map((b) => ({ name: value(b, 'DistributionName'), uid: parseInt(value(b, 'DefaultUid') ?? '0x3e8', 16), first: Boolean(fallback && b.includes(fallback)) }))
      .filter((d) => d.name && !d.name.startsWith('docker-desktop'));
    resolve(distros.sort((x, y) => y.first - x.first));
  }));
}

// The home folder of a distribution's default user, as a Linux path. Reading /etc/passwd
// starts the distribution if it isn't running.
async function wslHome(name) {
  const distro = (await wslDistros()).find((d) => d.name === name);
  if (!distro) return '/';
  const passwd = await Promise.race([
    fs.readFile(`\\\\wsl.localhost\\${name}\\etc\\passwd`, 'utf8').catch(() => ''),
    new Promise((resolve) => setTimeout(() => resolve(''), 15000)),
  ]);
  const user = passwd.split('\n').map((l) => l.split(':')).find((f) => Number(f[2]) === distro.uid);
  return user?.[5] || '/';
}

module.exports = { setupPicker, createView, showPicker };
