const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, shell, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs/promises');
const { statSync } = require('fs');

const signaturePath = () => path.join(app.getPath('userData'), 'signature.png');
const APP_URL = pathToFileURL(__dirname).href + '/';
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
// Started by Windows at sign-in: load everything but stay hidden in the tray.
const BACKGROUND_ARG = '--background';
// electron-builder's portable exe runs from a temp folder, so it can't start with Windows.
const portable = !!process.env.PORTABLE_EXECUTABLE_FILE;
let win;
let tray;
let quitting = false;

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
    show: !process.argv.includes(BACKGROUND_ARG),
    backgroundColor: '#e8e8ea',
    title: 'Paperview',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  // Closing hides the window and keeps the app running, so the next file opens at once.
  // The renderer checks for unsaved items, clears the document and asks to be hidden.
  // Signing out or shutting down must really quit, or Windows waits on a hidden window.
  win.on('session-end', () => (quitting = true));
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.webContents.send('close-request');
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
    else quitting = false;
  });
  // Links inside documents open in the browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-frame-navigate', (e) => {
    e.preventDefault();
    openLink(e.url);
  });
  // about: URLs skip will-frame-navigate. If the page ever leaves the app, put it back.
  win.webContents.on('did-navigate', (_e, url) => {
    if (!url.startsWith(APP_URL)) win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function openLink(url) {
  if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
}

// Documents can point at other files, including network shares (file://server/...), which
// would make Windows send the user's credentials. The page may load only the app's own
// files, plus the blob: and data: URLs the renderers make.
function allowOnlyAppFiles() {
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['file://*/*', 'http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, done) => done({ cancel: !details.url.startsWith(APP_URL) }),
  );
}

function showWindow() {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// null before the first run has saved anything
async function readSettings() {
  const text = await fs.readFile(settingsPath(), 'utf8').catch(() => null);
  try {
    return text && { startWithWindows: true, ...JSON.parse(text) };
  } catch {
    return null;
  }
}

// Writes the sign-in entry only here, on first run or from the tray, so turning
// Paperview off in Task Manager > Startup is not undone on the next launch.
async function setStartWithWindows(on) {
  const settings = { ...(await readSettings()), startWithWindows: on };
  await fs.writeFile(settingsPath(), JSON.stringify(settings, null, 2));
  if (app.isPackaged && !portable) {
    app.setLoginItemSettings({ openAtLogin: on, enabled: on, name: 'Paperview', args: [BACKGROUND_ARG] });
  }
  updateTrayMenu(on);
}

function updateTrayMenu(startWithWindows) {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Paperview', click: showWindow },
    ...(app.isPackaged && !portable
      ? [{ label: 'Start with Windows', type: 'checkbox', checked: startWithWindows, click: (item) => setStartWithWindows(item.checked) }]
      : []),
    { type: 'separator' },
    { label: 'Quit Paperview', click: () => app.quit() },
  ]));
}

async function createTray() {
  tray = new Tray(path.join(__dirname, 'build', 'icon.ico'));
  tray.setToolTip('Paperview');
  tray.on('click', showWindow);
  const settings = await readSettings();
  if (settings) updateTrayMenu(settings.startWithWindows);
  else await setStartWithWindows(true);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (!win || argv.includes(BACKGROUND_ARG)) return;
    const file = fileFromArgs(argv);
    if (file) win.webContents.send('open-path', file);
    showWindow();
  });
  app.on('before-quit', () => (quitting = true));
  app.whenReady().then(() => {
    allowOnlyAppFiles();
    createWindow();
    createTray();
  });
}

ipcMain.handle('initial-file', () => fileFromArgs(process.argv));
ipcMain.handle('hide-window', () => win.hide());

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

ipcMain.handle('read-file', async (_e, p) => {
  if (!isSupported(p)) throw new Error('Not a supported file type.');
  return fs.readFile(p);
});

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

// Page sizes come from the page's @page rules.
ipcMain.handle('print-pdf', async (_e, p) => {
  takeChosenPath(p);
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true,
    margins: { marginType: 'none' },
  });
  await fs.writeFile(p, pdf);
});

ipcMain.handle('load-signature', async () => {
  const buf = await fs.readFile(signaturePath()).catch(() => null);
  return buf && 'data:image/png;base64,' + buf.toString('base64');
});

// null forgets the stored signature.
ipcMain.handle('store-signature', async (_e, dataUrl) => {
  if (!dataUrl) return fs.rm(signaturePath(), { force: true });
  await fs.writeFile(signaturePath(), Buffer.from(dataUrl.split(',')[1], 'base64'));
});
