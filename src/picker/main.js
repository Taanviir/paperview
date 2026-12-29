// The Open panel (Ctrl+O, then a path or Look everywhere), main-process side. It's a page of its own laid over the window,
// not part of the page that shows documents: it can list any folder and whatever is picked
// in it gets opened, and a document must not be able to do either.
const { WebContentsView, ipcMain, dialog, app } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { wslDistros } = require('../wsl.js');
const { knownFolders, readFolders } = require('./folders.js');
const { KINDS, ALL_EXTS, kindOf } = require('../renderer/file-types.js');

let view = null;
let win = null;
let loaded = null;
let mode = 'open';  // or 'compare': a file to compare the open one with; 'move': a folder to move files to; 'pages': a PDF to add the pages of; 'beside': a file to show beside the open one; 'save': where to save a copy
let saving = null;  // what's saved: its extension, and who waits for the answer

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
    readFolders(() => folderRoots(recent())).then((changed) => changed && view?.webContents.send('picker-folders-changed'));
    return now;
  });
  // The folders and files in dir: null if it isn't there, neither if it can't be read.
  handle('picker-list', async (dir) => {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch((e) => e.code);
    if (!Array.isArray(entries)) return ['ENOENT', 'ENOTDIR'].includes(entries) ? null : {};
    const out = { dirs: [], files: [] };
    await Promise.all(entries.map(async (e) => {
      const st = e.isSymbolicLink() ? await fs.stat(path.join(dir, e.name)).catch(() => null) : e;
      if (st?.isDirectory()) { if (!/^\$|^System Volume Information$/.test(e.name)) out.dirs.push(e.name); }
      else if (st?.isFile() && (mode === 'save' || isDoc(e.name))) out.files.push(e.name);
    }));
    return out;
  });
  // sure: whether the user agreed to replace the file there, or to have its folder made.
  handle('picker-save', async (p, sure) => {
    if (mode !== 'save' || !saving) return 'Nothing is being saved.';
    p = path.resolve(p);
    const wrong = wrongName(path.basename(p));
    if (wrong) return wrong;
    if (saving.ext && path.extname(p).toLowerCase() !== saving.ext.toLowerCase()) return `The name has to end in ${saving.ext}.`;
    const st = await fs.stat(p).catch(() => null);
    if (st && !st.isFile()) return 'A folder has that name.';
    if (st && !sure) return 'A file has that name by now.';
    try {
      if (sure) await fs.mkdir(path.dirname(p), { recursive: true });
      else if (!(await fs.stat(path.dirname(p))).isDirectory()) return 'That folder is no longer there.';
    } catch (e) {
      return e.code === 'ENOENT' ? 'That folder is no longer there.' : "That folder can't be made.";
    }
    settle(p);
    hidePicker();
  });
  // Returns what went wrong, if anything.
  handle('picker-pick', async (p) => {
    if (mode === 'save') return 'Pick a folder to save in.';
    const st = await fs.stat(p).catch(() => null);
    if (!st) return 'That is no longer there.';
    if (mode === 'compare' && !st.isFile()) return 'Pick a file to compare with.';
    if (mode === 'beside' && !st.isFile()) return 'Pick a file to show beside the open one.';
    if (mode === 'pages' && !(st.isFile() && kindOf(p) === 'pdf')) return 'Pick a PDF.';
    if (mode === 'move' && !st.isDirectory()) return 'Pick a folder to move to.';
    hidePicker();
    pick(path.resolve(p), mode);  // without the slash that ends a typed folder
  });
  handle('picker-browse', async (folder) => {
    const r = await dialog.showOpenDialog(win, folder ? { properties: ['openDirectory'] } : {
      properties: ['openFile'],
      filters: mode === 'pages' ? [{ name: KINDS.pdf.label, extensions: KINDS.pdf.exts }] : [
        { name: 'All files', extensions: ['*'] },
        { name: 'Documents and pictures', extensions: ALL_EXTS },
        ...Object.values(KINDS).map((k) => ({ name: k.label, extensions: k.exts })),
      ],
    });
    if (r.canceled || mode === 'save') { view.webContents.focus(); return r.filePaths[0]; }
    hidePicker();
    pick(r.filePaths[0], mode);
  });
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
  win.on('closed', () => {
    const { webContents } = view;
    settle(null);
    view = win = null;
    webContents?.close();  // it wouldn't go with the window
  });
  win.contentView.addChildView(view);
  const load = () => (loaded = view.webContents.loadFile(path.join(__dirname, 'index.html')));
  view.webContents.on('render-process-gone', (_e, { reason }) => { if (reason !== 'clean-exit' && win) { hidePicker(); load(); } });
  load();
}

// Why a file can't be called that, if it can't.
function wrongName(name) {
  if (process.platform !== 'win32') return null;
  if (/[<>:"/\\|?*\x00-\x1f]/.test(name)) return 'A name can\'t have any of < > : " / \\ | ? * in it.';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return 'Windows keeps that name for itself.';
  return null;
}

function settle(p) {
  saving?.done({ canceled: !p, filePath: p });
  saving = null;
}

// Asks where to save a copy, as dialog.showSaveDialog does. verb: what the panel says before the name.
async function askSave({ defaultPath, verb = 'Save as' }) {
  settle(null);
  const answer = new Promise((done) => (saving = { done, ext: path.extname(defaultPath) }));
  await open('save', [defaultPath, 'save', [], 1, '', verb]);
  return answer;
}

// start: the folder to show first; in Compare and for adding pages, the open file.
// typed: what to start with in the box instead.
async function showPicker(start, how, count, typed) {
  if (saving) return;
  how = ['compare', 'move', 'pages', 'beside'].includes(how) ? how : 'open';
  start = typeof start === 'string' ? start : '';
  const twins = how === 'compare' ? await sameNameNearby(start) : [];
  if (saving) return;
  await open(how, [['compare', 'pages'].includes(how) ? path.dirname(start) : start, how, twins, Number(count) || 1, typeof typed === 'string' ? typed : '']);
}

async function open(how, shown) {
  mode = how;
  await loaded;
  win.contentView.addChildView(view);  // over the editor, if that came later
  view.setVisible(true);
  view.webContents.focus();
  view.webContents.send('picker-show', ...shown);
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
  settle(null);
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

module.exports = { setupPicker, createView, showPicker, askSave };
