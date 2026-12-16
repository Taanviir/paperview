const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { statSync } = require('fs');

const signaturePath = () => path.join(app.getPath('userData'), 'signature.png');
let win;

const TYPES = {
  'Word documents': ['docx'],
  'PowerPoint presentations': ['pptx'],
  Images: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'],
};
const EXTS = Object.values(TYPES).flat();
const isSupported = (name) => EXTS.includes(path.extname(name).slice(1).toLowerCase());

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// A file or a folder passed on the command line (from the right-click menu).
function fileFromArgs(argv) {
  return argv.slice(app.isPackaged ? 1 : 2).find((a) => isSupported(a) || isDir(a)) || null;
}

// "~$" files are the lock files Office leaves next to open documents.
const isDoc = (name) => isSupported(name) && !name.startsWith('~$');
// Hidden, system ($Recycle.Bin) and package folders never hold documents worth listing.
const skipDir = (name) => /^[.$]/.test(name) || name === 'node_modules';
const MAX_DIRS = 20000;

async function findDocs(dir, deep, out, seen) {
  if (seen.dirs++ >= MAX_DIRS) return (seen.truncated = true);
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const subdirs = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isFile() && isDoc(e.name)) out.push(p);
    else if (deep && e.isDirectory() && !skipDir(e.name)) subdirs.push(p);
  }
  // Subfolders are read in parallel; the sidebar sorts the result.
  await Promise.all(subdirs.map((p) => findDocs(p, deep, out, seen)));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 850,
    backgroundColor: '#e8e8ea',
    title: 'Paperview',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  Menu.setApplicationMenu(null);
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Discard and close', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message: 'You have added items that are not saved.',
    });
    if (choice === 0) e.preventDefault();
  });
  // Links inside documents open in the browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    e.preventDefault();
    openLink(url);
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function openLink(url) {
  if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const file = fileFromArgs(argv);
    if (file) win.webContents.send('open-path', file);
  });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}

ipcMain.handle('initial-file', () => fileFromArgs(process.argv));

ipcMain.handle('open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [
      { name: 'Documents and images', extensions: EXTS },
      ...Object.entries(TYPES).map(([name, extensions]) => ({ name, extensions })),
    ],
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('read-file', async (_e, p) => fs.readFile(p));

ipcMain.handle('open-folder-dialog', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

// Every supported file in dir, and in its subfolders when deep. null if dir is not a folder.
ipcMain.handle('list-docs', async (_e, dir, deep) => {
  if (!isDir(dir)) return null;
  const files = [];
  const seen = { dirs: 0, truncated: false };
  await findDocs(dir, deep, files, seen);
  return { files, truncated: seen.truncated };
});

// The renderer shows untrusted documents, so it may only write where the user just chose
// in a save dialog, once per choice.
const chosenPaths = new Set();
function takeChosenPath(p) {
  if (!chosenPaths.delete(p)) throw new Error('That location was not chosen in a save dialog.');
}

ipcMain.handle('save-dialog', async (_e, defaultPath, ext) => {
  const r = await dialog.showSaveDialog(win, {
    defaultPath,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (r.canceled) return null;
  chosenPaths.add(r.filePath);
  return r.filePath;
});

ipcMain.handle('write-file', async (_e, p, data) => {
  takeChosenPath(p);
  await fs.writeFile(p, Buffer.from(data));
});

ipcMain.handle('print-pdf', async (_e, p, size) => {
  takeChosenPath(p);
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: size,
    margins: { marginType: 'none' },
  });
  await fs.writeFile(p, pdf);
});

ipcMain.handle('load-signature', async () => {
  const buf = await fs.readFile(signaturePath()).catch(() => null);
  return buf && 'data:image/png;base64,' + buf.toString('base64');
});

ipcMain.handle('store-signature', async (_e, dataUrl) => {
  await fs.writeFile(signaturePath(), Buffer.from(dataUrl.split(',')[1], 'base64'));
});
