const { app, BrowserWindow, ipcMain, dialog, Menu, shell, session, screen, clipboard } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { execFile } = require('child_process');
const fs = require('fs/promises');
const { statSync, readFileSync, writeFileSync, watchFile, unwatchFile, realpathSync } = require('fs');

const { Access, Chosen, isWslPath, isWslDrive } = require('./access.js');

// Scrollbars that float over the content and fade when idle, as in VS Code, so a page
// that starts to scroll doesn't shift sideways by a scrollbar's width.
app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar');

const signatureDir = () => path.join(app.getPath('userData'), 'signatures');
const accessPath = () => path.join(app.getPath('userData'), 'access.json');

// The places the page may read, kept between runs so the last session can reopen.
let access = new Access();
function loadAccess() {
  try { access = new Access(JSON.parse(readFileSync(accessPath(), 'utf8'))); } catch {}
}
function grant(p, isFolder) {
  if (isFolder) access.grantFolder(p);
  else {
    // A file opened through a link is read from where it really is.
    try { access.grantFile(realpathSync.native(p)); } catch {}
    access.grantFile(p);
  }
  try { writeFileSync(accessPath(), JSON.stringify(access.list())); } catch {}
}
const grantAny = (p) => p && grant(p, isDir(p));
async function mustAllow(p) {
  if (!(await access.reaches(p, fs.realpath))) throw new Error('Paperview can only open files in folders you opened.');
}
const windowStatePath = () => path.join(app.getPath('userData'), 'window.json');
// The app's folder: src/ plus the node_modules the page loads from.
const APP_URL = pathToFileURL(path.join(__dirname, '..')).href + '/';
let win;

const { KINDS, ALL_EXTS, kindOf } = require('./renderer/file-types.js');
const isSupported = (name) => kindOf(name) !== null;

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// A file or a folder passed on the command line, from the right-click menu or the
// paperview command in WSL. Relative paths are relative to the folder it was run in.
function fileFromArgs(argv, cwd = process.cwd()) {
  const args = argv.slice(app.isPackaged ? 1 : 2).filter((a) => !a.startsWith('--'));
  return args.map((a) => path.resolve(cwd, a)).find((a) => isSupported(a) || isDir(a)) || null;
}

// Last session's size and place, if it still lands on a screen.
function savedBounds() {
  try {
    const s = JSON.parse(readFileSync(windowStatePath(), 'utf8'));
    const onScreen = screen.getAllDisplays().some(({ workArea: a }) =>
      s.x < a.x + a.width - 100 && s.x + s.width > a.x + 100 && s.y >= a.y - 10 && s.y < a.y + a.height - 100);
    return onScreen ? s : null;
  } catch {
    return null;
  }
}

// "~$" files are the lock files Office leaves next to open documents.
const isDoc = (name) => isSupported(name) && !name.startsWith('~$');
// Hidden, system ($Recycle.Bin) and package folders never hold documents worth listing.
const skipDir = (name) => /^[.$]/.test(name) || name === 'node_modules';
const MAX_DIRS = 20000;

// hidden: the folders the user chose to hide, by name anywhere ("dist") or by full path,
// both in lower case since Windows paths ignore case.
async function findDocs(dir, deep, out, seen, hidden) {
  if (seen.dirs++ >= MAX_DIRS) return (seen.truncated = true);
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const subdirs = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isFile() && isDoc(e.name)) out.push(p);
    else if (deep && e.isDirectory() && !skipDir(e.name) && !hidden.names.has(e.name.toLowerCase()) && !hidden.paths.has(p.toLowerCase())) subdirs.push(p);
  }
  // Subfolders are read in parallel; the sidebar sorts the result.
  await Promise.all(subdirs.map((p) => findDocs(p, deep, out, seen, hidden)));
}

function createWindow() {
  const saved = savedBounds();
  win = new BrowserWindow({
    width: saved?.width ?? 1100,
    height: saved?.height ?? 850,
    minWidth: 560,
    minHeight: 400,
    backgroundColor: '#e8e8ea',
    title: 'Paperview',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  Menu.setApplicationMenu(null);
  // Placed after creation: a first window given x and y gets resized a few pixels as
  // Windows applies display scaling, and would grow every launch.
  if (saved) win.setPosition(saved.x, saved.y);
  if (saved?.maximized) win.maximize();
  win.on('close', () => {
    const maximized = win.isMaximized();
    // getNormalBounds reads a few pixels small under display scaling, so the window
    // would shrink each launch; it's only needed to remember the size under a maximize.
    const state = { ...(maximized ? win.getNormalBounds() : win.getBounds()), maximized };
    try { writeFileSync(windowStatePath(), JSON.stringify(state)); } catch {}
  });
  win.on('closed', () => (win = null));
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

// Links always ask first. Besides being polite, it means a document can't quietly send
// anything out by opening an address with data in it. One question at a time.
let asking = false;
async function openLink(url) {
  if (asking || !/^(https?|mailto):/i.test(url)) return;
  asking = true;
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    buttons: ['Open', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
    message: /^mailto:/i.test(url) ? 'Write an email?' : 'Open this link in your browser?',
    detail: url.length > 300 ? url.slice(0, 300) + '…' : url,
  }).finally(() => (asking = false));
  if (response === 0) shell.openExternal(url);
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

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv, cwd) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const file = fileFromArgs(argv, cwd);
    grantAny(file);
    if (file) win.webContents.send('open-path', file);
  });
  app.whenReady().then(() => {
    loadAccess();
    allowOnlyAppFiles();
    createWindow();
    setTimeout(checkForRelease, 8000);
  });
  app.on('window-all-closed', () => app.quit());
}

ipcMain.handle('initial-file', () => {
  const file = fileFromArgs(process.argv);
  grantAny(file);
  return file;
});

// A file dropped on the window. Only the preload calls this, with the path Electron gives
// for a real dropped file.
ipcMain.on('grant-dropped', (_e, p) => grantAny(p));

// The WSL picker's choice. The picker is page code, so this only ever covers folders
// inside WSL, and not the Windows drives mounted there.
ipcMain.handle('grant-wsl', (_e, p) => {
  if (!isWslPath(p) || isWslDrive(p)) throw new Error('Not a WSL folder.');
  grant(p, true);
});

ipcMain.handle('open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [
      { name: 'Files Paperview opens', extensions: ALL_EXTS },
      ...Object.values(KINDS).map((k) => ({ name: k.label, extensions: k.exts })),
    ],
  });
  if (r.canceled) return null;
  grant(r.filePaths[0], false);
  return r.filePaths[0];
});

// The file the page last opened. Open in browser works only for it, so a page can't
// get any other file on the disk opened.
let lastRead = null;
ipcMain.handle('read-file', async (_e, p) => {
  if (!isSupported(p)) throw new Error('Not a supported file type.');
  await mustAllow(p);
  const data = await fs.readFile(p);
  lastRead = p;
  app.addRecentDocument(p);  // the taskbar's jump list
  return data;
});

// Watches the open file so the page can reload it after an edit. watchFile checks its size
// and time once a second, which also works for WSL paths, where Windows doesn't reliably
// report changes. Only the file the page last read can be watched.
let watched = null;
ipcMain.handle('watch-file', (_e, p) => {
  if (watched) unwatchFile(watched);
  watched = null;
  if (!p || p !== lastRead) return;
  watched = p;
  watchFile(p, { interval: 1000 }, (now, before) => {
    if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) win?.webContents.send('file-changed', p, now.mtimeMs === 0);
  });
});

// Bytes for a card view preview. Separate from read-file, which marks the open file, and
// limited to the kinds that get previews, at a size worth reading for one.
ipcMain.handle('read-preview', async (_e, p) => {
  if (!['image', 'pdf'].includes(kindOf(p)) || !(await access.reaches(p, fs.realpath))) return null;
  const st = await fs.stat(p).catch(() => null);
  if (!st?.isFile() || st.size > 40 * 1024 * 1024) return null;
  return fs.readFile(p);
});

// Paperview shows a web page's source; the browser is where it runs.
ipcMain.handle('open-in-browser', async (_e, p) => {
  if (p !== lastRead || kindOf(p) !== 'html') throw new Error('Only the open web page can be opened in the browser.');
  const err = await shell.openPath(p);
  if (err) throw new Error(err);
});

ipcMain.handle('open-folder-dialog', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (r.canceled) return null;
  grant(r.filePaths[0], true);
  return r.filePaths[0];
});

// The subfolders of dir, for the WSL folder picker. null if dir can't be read.
// Only for the WSL picker, which lists folder names, nothing else, inside WSL.
ipcMain.handle('list-dirs', async (_e, dir) => {
  if (!isWslPath(dir) || isWslDrive(dir)) return null;
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => null);
  return entries && entries.filter((e) => e.isDirectory()).map((e) => e.name);
});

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

ipcMain.handle('wsl-distros', async () => (await wslDistros()).map((d) => d.name));

// The home folder of a distribution's default user, as a Linux path. Reading /etc/passwd
// starts the distribution if it isn't running.
ipcMain.handle('wsl-home', async (_e, name) => {
  const distro = (await wslDistros()).find((d) => d.name === name);
  if (!distro) return '/';
  const passwd = await Promise.race([
    fs.readFile(`\\\\wsl.localhost\\${name}\\etc\\passwd`, 'utf8').catch(() => ''),
    new Promise((resolve) => setTimeout(() => resolve(''), 15000)),
  ]);
  const user = passwd.split('\n').map((l) => l.split(':')).find((f) => Number(f[2]) === distro.uid);
  return user?.[5] || '/';
});

// Every supported file in dir, and in its subfolders when deep. null if dir is not a folder.
ipcMain.handle('list-docs', async (_e, dir, deep, hide) => {
  if (!(await access.reaches(dir, fs.realpath))) return null;
  // Async: a WSL folder can take seconds to answer while WSL starts, and a sync check
  // would freeze the window meanwhile.
  if (!(await fs.stat(dir).then((st) => st.isDirectory(), () => false))) return null;
  const strings = (a) => new Set((Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').map((x) => x.toLowerCase()));
  const hidden = { names: strings(hide?.names), paths: strings(hide?.paths) };
  const files = [];
  const seen = { dirs: 0, truncated: false };
  await findDocs(dir, deep, files, seen, hidden);
  return { files, truncated: seen.truncated };
});

// The renderer shows untrusted documents, so it may only write where the user just chose
// in a save dialog, once per choice.
const chosen = new Chosen();

ipcMain.handle('save-dialog', async (_e, defaultPath, ext) => {
  const r = await dialog.showSaveDialog(win, {
    defaultPath,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (r.canceled) return null;
  chosen.add(r.filePath);
  grant(r.filePath, false);  // the saved copy is opened next
  return r.filePath;
});

ipcMain.handle('write-file', async (_e, p, data) => {
  chosen.take(p);
  await fs.writeFile(p, Buffer.from(data));
});

ipcMain.handle('print-pdf', async (_e, p, size) => {
  chosen.take(p);
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: size,
    margins: { marginType: 'none' },
  });
  await fs.writeFile(p, pdf);
});

// Saved signatures, initials and stamps: PNG files in the app's data folder, named by
// the time they were saved, newest first. At most eight are kept.
const MAX_SIGNATURES = 8;
const signatureFiles = async () =>
  (await fs.readdir(signatureDir()).catch(() => [])).filter((n) => /^\d+\.png$/.test(n)).sort().reverse();

ipcMain.handle('list-signatures', async () => {
  const names = await signatureFiles();
  return Promise.all(names.map(async (n) => ({
    id: n, png: 'data:image/png;base64,' + (await fs.readFile(path.join(signatureDir(), n))).toString('base64'),
  })));
});

ipcMain.handle('add-signature', async (_e, dataUrl) => {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) throw new Error('Not a PNG.');
  await fs.mkdir(signatureDir(), { recursive: true });
  const id = Date.now() + '.png';
  await fs.writeFile(path.join(signatureDir(), id), Buffer.from(dataUrl.split(',')[1], 'base64'));
  for (const old of (await signatureFiles()).slice(MAX_SIGNATURES)) await fs.rm(path.join(signatureDir(), old), { force: true });
  return id;
});

ipcMain.handle('remove-signature', async (_e, id) => {
  if (typeof id !== 'string' || !/^\d+\.png$/.test(id)) return;
  await fs.rm(path.join(signatureDir(), id), { force: true });
});

// ---------- file actions from the right-click menu ----------

ipcMain.handle('show-in-folder', async (_e, p) => {
  await mustAllow(p);
  shell.showItemInFolder(p);
});

// Opens the file in the app Windows uses for its type, such as Word for .docx.
ipcMain.handle('open-default', async (_e, p) => {
  await mustAllow(p);
  if (!isSupported(p)) throw new Error('Not a supported file type.');
  const err = await shell.openPath(p);
  if (err) throw new Error(err);
});

ipcMain.handle('copy-path', async (_e, p) => {
  await mustAllow(p);
  clipboard.writeText(p);
});

// A new name in the same folder. The name can't hold a path, and the file must stay a
// kind Paperview opens.
ipcMain.handle('rename-file', async (_e, p, name) => {
  await mustAllow(p);
  if (!isSupported(p)) throw new Error('Not a supported file type.');
  name = typeof name === 'string' ? name.trim() : '';
  if (!name || /[\\/:*?"<>|]/.test(name) || name === '.' || name === '..' || name.length > 255) {
    throw new Error('A file name can\'t contain \\ / : * ? " < > |');
  }
  if (!isSupported(name)) throw new Error('Keep an extension Paperview opens, such as .' + path.extname(p).slice(1));
  const to = path.join(path.dirname(p), name);
  // Changing only the case finds the file itself on a Windows drive, but can name another
  // file in WSL, so there the folder's own list decides.
  const taken = to.toLowerCase() === p.toLowerCase()
    ? to !== p && (await fs.readdir(path.dirname(p))).includes(name)
    : await fs.stat(to).catch(() => null);
  if (taken) throw new Error('A file named "' + name + '" is already there.');
  await fs.rename(p, to);
  return to;
});

// Drag a file from the list into an email or another app.
ipcMain.on('start-drag', async (e, p) => {
  if (!isSupported(p) || !(await access.reaches(p, fs.realpath))) return;
  const icon = await app.getFileIcon(p, { size: 'normal' }).catch(() => null);
  if (icon) e.sender.startDrag({ file: p, icon });
});

// Size and dates, for the info panel.
ipcMain.handle('file-info', async (_e, p) => {
  await mustAllow(p);
  const st = await fs.stat(p);
  return { size: st.size, modified: st.mtimeMs, created: st.birthtimeMs };
});

// Modified times, for sorting the list by date. Read on demand: over a WSL share,
// asking for every file's time costs as much again as listing them.
ipcMain.handle('file-times', async (_e, files) => {
  const times = {};
  const list = (Array.isArray(files) ? files : []).filter((f) => typeof f === 'string' && access.allows(f));
  for (let i = 0; i < list.length; i += 64) {
    await Promise.all(list.slice(i, i + 64).map(async (f) => {
      const st = await fs.stat(f).catch(() => null);
      if (st) times[f] = st.mtimeMs;
    }));
  }
  return times;
});

// Prints the pages through Windows' print dialog, as Export PDF lays them out.
ipcMain.handle('print', () => new Promise((resolve, reject) => {
  win.webContents.print({ printBackground: true, margins: { marginType: 'none' } }, (ok, why) => {
    if (ok || why === 'Print job canceled' || why === 'cancelled') resolve(ok);
    else reject(new Error(why));
  });
}));

// ---------- new releases ----------

// Once a day, asks GitHub for the latest release. A separate session, since the page's own
// session may only load the app's files. Nothing is sent besides the request itself.
const RELEASES = 'https://api.github.com/repos/Taanviir/paperview/releases/latest';
const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, '').split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
async function checkForRelease() {
  const stamp = path.join(app.getPath('userData'), 'release-check.json');
  const last = await fs.readFile(stamp, 'utf8').then(JSON.parse, () => ({}));
  let latest = last.latest;
  if (!last.at || Date.now() - last.at > 24 * 3600e3) {
    try {
      const r = await session.fromPartition('release-check').fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
      if (r.ok) latest = (await r.json()).tag_name;
      await fs.writeFile(stamp, JSON.stringify({ at: Date.now(), latest }));
    } catch {
      return;
    }
  }
  if (latest && newer(latest, app.getVersion())) win?.webContents.send('release', latest.replace(/^v/, ''));
}
