// The installer starts Paperview this way once, so that Windows has checked it before it's
// opened for real.
if (process.argv.includes('--warm-up')) process.exit(0);

const { Log, Restarts } = require('./problems.js');
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, session, screen, clipboard, ClipboardItem } = require('electron');
const path = require('path');
const { pathToFileURL, fileURLToPath } = require('url');
const fs = require('fs/promises');
const { statSync, readFileSync, writeFileSync, watchFile, unwatchFile, realpathSync, existsSync } = require('fs');

// Set up before the rest loads. Without it Electron shows an error window full of code.
const log = new Log(path.join(app.getPath('userData'), 'logs', 'problems.log'));
const restarts = new Restarts();
let win, started = false;
let restarted = null;  // for the page, once: how it was started again
process.on('uncaughtException', (e) => {
  log.add(`Paperview ${app.getVersion()}`, e);
  if (started) return win?.webContents.send('problem');
  dialog.showErrorBox('Paperview couldn\'t start', `Installing it again usually helps. What went wrong is in:\n${log.file}`);
  app.exit(1);
});
process.on('unhandledRejection', (e) => log.add(`Paperview ${app.getVersion()}`, e));
app.on('child-process-gone', (_e, d) => d.reason !== 'clean-exit' && d.reason !== 'killed' && log.add(`Paperview ${app.getVersion()}`, `The ${d.type} process stopped: ${d.reason}`));

// The quick look page, and the one with the file beside the open one, may ask only for what they show. Said here, before the rest says what else there
// is, so that it holds for all of it.
const LOOK_MAY = ['look-read', 'look-zip', 'look-drawn', 'look-hide', 'look-resize', 'look-open', 'look-key'];
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, answer) => handle(channel, (e, ...args) => {
  if ((isLook(e.sender) || isBeside(e.sender)) && !LOOK_MAY.includes(channel)) throw new Error('Quick look can\'t do this.');
  if (isBeside(e.sender)) return askBeside(channel, ...args);
  return answer(e, ...args);
});

const { Access, Chosen } = require('./access.js');
const { search } = require('./search.js');
const { walk, skipDir } = require('./walk.js');
const { moveInto } = require('./moves.js');
const { repoOf, changesIn, contentOf } = require('./git.js');
const { inWsl, timesInWsl } = require('./wsl.js');
const { hasBin, deleteForGood, outermost } = require('./trash.js');
const { writeWhole } = require('./safe-write.js');
const { setupUpdates, installed } = require('./updates.js');
const { setupPicker, createView, showPicker, askSave } = require('./picker/main.js');
const { setupEditor, attachEditor, settleAll, setEditorAside } = require('./editor/main.js');
require('./voice/main.js');
require('./typeset.js');
const { setupInside, isInside, leadsInside, holdsCopies } = require('./inside/main.js');
const { Kept } = require('./kept.js');
const { setupMedia } = require('./media.js');
const { setupWeb, attachWeb, webPdf, closeWeb } = require('./web/main.js');
const { setupAgents, attachAgents } = require('./agents/main.js');
const history = require('./history/main.js');
const { setupLook, lookStays, hideLook, isLook } = require('./look/main.js');
const { setupBeside, attachBeside, isBeside, askBeside } = require('./look/beside.js');

// HTML files shown as pages get scrollbars that float over them, so a page that starts to
// scroll doesn't shift sideways. Paperview's own are in style.css.
app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar');
// A window that opens behind others counts as covered, and Chromium then doesn't draw it: once
// uncovered it stayed blank until a click. So it draws whenever it isn't minimized.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
// What the graphics process may keep of pictures and pages no longer shown. By itself it kept
// hundreds of MB after a few photos or a long PDF. Scrolling is as smooth with this.
app.commandLine.appendSwitch('force-gpu-mem-discardable-limit-mb', '64');

const signatureDir = () => path.join(app.getPath('userData'), 'signatures');
const pinsPath = () => path.join(app.getPath('userData'), 'pins.json');
const accessPath = () => path.join(app.getPath('userData'), 'access.json');

// The places the page may read, kept between runs so the last session can reopen.
let access = new Access();
function loadAccess() {
  try { access = new Access(JSON.parse(readFileSync(accessPath(), 'utf8'))); } catch {}
  try { access.setPins(JSON.parse(readFileSync(pinsPath(), 'utf8'))); } catch {}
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

// Files an agent showed or changed: those alone, not what's beside them. Kept too, so that the last one can reopen.
const shownPath = () => path.join(app.getPath('userData'), 'shown.json');
const shown = new Access([], { limit: 2000 });
function loadShown() { try { JSON.parse(readFileSync(shownPath(), 'utf8')).forEach((p) => shown.grantFolder(p)); } catch {} }
// The first of them is the last to be forgotten.
function grantShown(files) {
  for (const p of [...files].reverse()) {
    try { shown.grantFolder(realpathSync.native(p)); } catch {}
    shown.grantFolder(p);
  }
  try { writeFileSync(shownPath(), JSON.stringify(shown.list())); } catch {}
}

// What the page may touch, in three steps. inOpened: in a folder the user opened, where files may also be moved,
// renamed and deleted. isTheirs: those, and the files an agent showed. reaches: those, and the copies of what's in zips
// and emails, which are only for reading: moved from there, a file the page had made would land among the user's.
const inOpened = async (p) => (await access.reaches(p, fs.realpath, fs.lstat)) && !(await leadsInside(p));  // also where the user opened all of C:\
const isTheirs = async (p) => (await inOpened(p)) || ((await shown.reaches(p, fs.realpath, fs.lstat)) && !(await leadsInside(p)));
const reaches = async (p) => isInside(p) || isTheirs(p);
const NOT_OPENED = 'Paperview can only open files in folders you opened.';
const must = (allowed) => async (p) => { if (!(await allowed(p))) throw new Error(NOT_OPENED); };
const mustAllow = must(reaches), mustBeOpened = must(inOpened);
const mustLeaveCopies = async (...paths) => { for (const p of paths) if (await holdsCopies(p)) throw new Error('Paperview needs that folder where it is.'); };

// Pinned folders. The page can pin only what it may already read.
const pinned = () => [...access.pins.values()];
ipcMain.handle('get-pins', pinned);
ipcMain.handle('set-pins', async (_e, dirs) => {
  const had = new Set(pinned());
  const list = [];
  for (const d of (Array.isArray(dirs) ? dirs : []).slice(0, 100)) {
    if (!had.has(d)) await mustBeOpened(d);
    list.push(d);
  }
  access.setPins(list);
  writeFileSync(pinsPath(), JSON.stringify(pinned()));
  return pinned();
});

// For the first start and About: what this copy is, and what's new in it.
ipcMain.handle('about', () => ({
  version: require('../package.json').version,
  installed: installed(),
  news: require('./whats-new.json'),
}));

// Windows lets only the user choose what opens a file, on a page of Settings.
ipcMain.handle('choose-defaults', () => shell.openExternal('ms-settings:defaultapps?registeredAppUser=' + encodeURIComponent(app.getName())));

// Pins some of the user's own folders. Right after a click only, since it opens them to the
// page.
const USUAL = ['downloads', 'documents', 'desktop'];
ipcMain.handle('pin-usual', (_e, names) => {
  if (!Array.isArray(names) || !pressed()) return pinned();
  access.setPins([...pinned(), ...USUAL.filter((n) => names.includes(n)).map((n) => app.getPath(n))]);
  writeFileSync(pinsPath(), JSON.stringify(pinned()));
  return pinned();
});

// A question in a window of Windows, where a page can't answer. The first button is yes.
const ask = async (options) => (await dialog.showMessageBox(win, { type: 'question', defaultId: 1, cancelId: 1, noLink: true, ...options })).response === 0;

const windowStatePath = () => path.join(app.getPath('userData'), 'window.json');

// Asked for only when used: getting it any earlier fixes the kind of scrollbar before the
// switch above has asked for floating ones.
const nativeTheme = () => require('electron').nativeTheme;
const background = () => (nativeTheme().shouldUseDarkColors ? '#1c1c20' : '#e8e8ea');

const frameButtons = () => (nativeTheme().shouldUseDarkColors ? { color: '#141417', symbolColor: '#e4e4e9', height: 42 } : { color: '#f7f7f8', symbolColor: '#1f1f23', height: 42 });  // the bar's, and --text

// Light, dark or as Windows is set. What it's set to here is what the pages see as their
// colour scheme, so the Open panel, scrollbars and dialogs follow along.
const themePath = () => path.join(app.getPath('userData'), 'theme.json');
const THEMES = ['system', 'light', 'dark'];
function loadTheme() {
  try { nativeTheme().themeSource = THEMES.find((t) => t === JSON.parse(readFileSync(themePath(), 'utf8'))) || 'system'; } catch {}
}
ipcMain.handle('get-theme', () => nativeTheme().themeSource);
ipcMain.handle('set-theme', (_e, theme) => {
  if (!THEMES.includes(theme)) return;
  nativeTheme().themeSource = theme;
  try { writeFileSync(themePath(), JSON.stringify(theme)); } catch {}
  win?.setBackgroundColor(background());
});
// The app's folder: src/ plus the node_modules the page loads from.
const APP_URL = pathToFileURL(path.join(__dirname, '..')).href + '/';

const { kindOf, hasApp, showLimit } = require('./renderer/file-types.js');

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// A file or a folder passed on the command line, from the right-click menu or the
// paperview command in WSL. Relative paths are relative to the folder it was run in.
// --line=20 goes with it, for paperview file.js:20.
let startArgs;  // of the window's start: { argv, cwd }
let taken = false;  // whether its page has them
const lineFromArgs = (argv) => Number(argv.map((a) => /^--line=(\d+)$/.exec(a)?.[1]).find(Boolean)) || 0;
function fileFromArgs(argv, cwd) {
  const args = argv.slice(app.isPackaged ? 1 : 2).filter((a) => !a.startsWith('--'));
  // Linux file managers pass addresses: file:///home/me/a.pdf.
  const pathOf = (a) => { try { return a.startsWith('file://') ? fileURLToPath(a) : path.resolve(cwd, a); } catch { return null; } };
  return args.map(pathOf).filter(Boolean).find((p) => existsSync(p)) || null;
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
// The others are Windows' and macOS's own bookkeeping.
const isDoc = (name) => !/^(~\$.*|desktop\.ini|thumbs\.db|\.ds_store)$/i.test(name);
const MAX_DIRS = 20000;

let reveal = () => {};
// Out of sight a page isn't drawn, unless a picture of it is asked for. So they are, from when it has something to show
// until that's drawn.
let drawing = false;
// Now and then one never comes.
const oneFrame = () => Promise.race([win.webContents.capturePage({ x: 0, y: 0, width: 8, height: 8 }).catch(() => new Promise((r) => setTimeout(r, 20))), new Promise((r) => setTimeout(r, 50))]);
ipcMain.handle('window-ready', async (e, drawn) => {
  if (e.sender !== win?.webContents || win.isVisible()) return;
  if (drawn) return void (drawing = false);
  drawing = true;
  while (drawing && win && !win.isVisible()) await oneFrame();
  if (!win) return;
  await oneFrame();
  // What's drawn is let go of as soon as nothing asks for it, so the window shows while something does.
  oneFrame();
  reveal();
});
function createWindow() {
  const saved = savedBounds();
  win = new BrowserWindow({
    width: saved?.width ?? 1100,
    height: saved?.height ?? 850,
    minWidth: 560,
    minHeight: 400,
    backgroundColor: background(),
    title: 'Paperview',
    // On Windows the page's own bar is the title bar, with Windows' buttons over its end.
    ...(process.platform === 'win32' && { titleBarStyle: 'hidden', titleBarOverlay: frameButtons() }),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  noteInput(win.webContents);
  Menu.setApplicationMenu(null);
  // Placed after creation: a first window given x and y gets resized a few pixels as
  // Windows applies display scaling, and would grow every launch.
  if (saved) win.setPosition(saved.x, saved.y);
  // Shown once there's something on it, or after a second: an empty window that fills later looks broken. One that will be
  // maximized is as large before that, for the page to be laid out as it stays. Maximizing shows it.
  if (saved?.maximized) win.setBounds(screen.getDisplayMatching(saved).workArea);
  const mine = win;
  win.webContents.setBackgroundThrottling(false);  // out of sight, its timers would wait for up to a second
  reveal = () => {
    clearTimeout(late);
    if (mine !== win || win.isVisible()) return;
    if (saved?.maximized) { win.setBounds({ x: saved.x, y: saved.y, width: saved.width, height: saved.height }); win.maximize(); } else win.show();
    win.webContents.setBackgroundThrottling(true);
  };
  const late = setTimeout(() => reveal(), 1000);
  win.on('close', () => {
    const maximized = win.isMaximized();
    // getNormalBounds reads a few pixels small under display scaling, so the window
    // would shrink each launch; it's only needed to remember the size under a maximize.
    const state = { ...(maximized ? win.getNormalBounds() : win.getBounds()), maximized };
    try { writeFileSync(windowStatePath(), JSON.stringify(state)); } catch {}
  });
  // Quick look, waiting for the next file, doesn't keep Paperview from closing.
  win.on('closed', () => { win = null; kept.closed(); if (!lookStays()) app.quit(); });
  started = true;
  win.on('focus', () => { hideLook(); history.look(pinned()); win.webContents.send('window-focus'); });
  // An email with scripts in it isn't a problem of Paperview's: they were stopped.
  win.webContents.on('console-message', (e) => e.level === 'error' && !/^(ResizeObserver loop|Executing inline event handler)/.test(e.message) && log.add(`Paperview ${app.getVersion()}, in the page`, e.message));
  win.webContents.on('render-process-gone', (_e, { reason }) => { if (reason !== 'clean-exit') { kept.hold = true; startAgain(reason); } });
  win.on('session-end', () => { kept.hold = true; });
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      ...toSettle(win.getTitle().replace(/ [-–—] Paperview$/, '')),
    });
    if (choice === 1) e.preventDefault();
    else if (choice === 0) win.webContents.send('save-and-close');
  });
  // Links inside documents open in the browser; the app window never navigates away.
  // Only for a click or a key: a document can't ask by itself.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (pressed()) openLink(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-frame-navigate', (e) => {
    e.preventDefault();
    if (pressed()) openLink(e.url);
  });
  // about: URLs skip will-frame-navigate. If the page ever leaves the app, put it back.
  win.webContents.on('did-navigate', (_e, url) => {
    if (!url.startsWith(APP_URL)) win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  createView(win);
  attachBeside(win);
  attachEditor(win);
  attachWeb(win);
  attachAgents(win);
}

// The page stopped, perhaps on a file it couldn't take. It starts again where it was. What's
// being edited is in a page of its own, and stays.
async function startAgain(reason) {
  log.add(`Paperview ${app.getVersion()}`, `The page stopped: ${reason}`);
  setEditorAside();
  closeWeb();
  restarted = restarts.next();
  if (restarted === 'ask') {
    restarted = 'without file';
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Try again', 'Close Paperview'], defaultId: 0, cancelId: 1, noLink: true,
      message: 'Paperview keeps stopping.', detail: `What went wrong is in:\n${log.file}`,
    });
    if (response === 1) return win?.close();
    restarts.forget();
  }
  win?.webContents.reload();
}
// What's on a page and not saved yet, for after a crash.
const kept = new Kept(path.join(app.getPath('userData'), 'unsaved items'));
ipcMain.handle('items-keep', async (_e, p, what) => { await mustAllow(p); await kept.keep(p, what); });
ipcMain.handle('items-drop', (_e, p) => kept.drop(p));
ipcMain.handle('items-read', (_e, p) => kept.read(p));
ipcMain.handle('items-left', () => kept.list());
ipcMain.handle('restarted', () => { const how = restarted; restarted = null; return how; });
ipcMain.handle('has-log', () => log.exists());
ipcMain.handle('show-log', () => shell.showItemInFolder(log.file));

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
function allowOnlyAppFiles(own) {
  // No request handler sees a site's name looked up ahead of time, so there's no way out at all.
  own.setProxy({ mode: 'fixed_servers', proxyRules: '127.0.0.1:9', proxyBypassRules: '<-loopback>' });
  own.webRequest.onBeforeRequest(
    { urls: ['file://*/*', 'http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, done) => done({ cancel: !details.url.startsWith(APP_URL) }),
  );
}

// The question before what was added to a file goes. What's saved is a copy, so it says so.
const toSettle = (name) => ({ buttons: ['Save…', 'Don\'t save', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true, message: `Save your changes to ${name}?`, detail: 'Saving makes a copy. The file itself stays as it is.' });
ipcMain.handle('ask-save', async (_e, name) => {
  const { response } = await dialog.showMessageBox(win, { type: 'question', ...toSettle(String(name).slice(0, 200)) });
  return ['save', 'drop'][response] || null;
});

// Paperview's own window, showing what these arguments name.
let updating = false;
function openWindow(argv, cwd = process.cwd()) {
  startArgs = { argv, cwd };
  taken = false;
  createWindow();
  if (process.platform === 'win32') nativeTheme().on('updated', () => win?.setTitleBarOverlay(frameButtons()));
  if (updating) return;
  updating = true;
  setupUpdates((update) => win?.webContents.send('update', update), settleAll, pressed);
}
// Brings it forward, with a file or folder if these arguments name one.
function openInWindow(argv, cwd) {
  if (win.isMinimized()) win.restore();
  win.focus();
  const file = fileFromArgs(argv, cwd);
  if (!file) return;
  // Still loading, its page wouldn't hear of it, and asks for what to start with later.
  if (!taken) return void (startArgs = { argv, cwd });
  grantAny(file);
  win.webContents.send('open-path', file, lineFromArgs(argv), true);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv, cwd) => {
    if (argv.includes('--quick-look')) return;
    (win ? openInWindow : openWindow)(argv, cwd);
  });
  app.whenReady().then(() => {
    loadAccess();
    loadTheme();
    // No spellchecker: Chromium gets its word lists from Google.
    const prepare = (own, allowed) => { own.setSpellCheckerEnabled(false); allowOnlyAppFiles(own); setupMedia(own, allowed); };
    loadShown();
    prepare(session.defaultSession, reaches);
    history.setupHistory({ mustAllow: must(isTheirs), pressed, pinned, ask, tell: (text) => win?.webContents.send('problem', text) });
    setupAgents({ grantFile: grantShown, pressed, openWindow: () => openWindow([]), isOpened: (p) => access.allows(p) });
    const { contents } = setupInside({ mustAllow, pressed });
    setupLook({
      prepare, contents, pressed, openLink, read: readShown, isOpen: () => Boolean(win), background,
      open: (p) => (win ? openInWindow : openWindow)([process.execPath, p]),
    });
    setupBeside({ prepare, contents, openLink, read: readShown, background, mustAllow });
    if (!process.argv.includes('--quick-look')) openWindow(process.argv);
  });
}

// Linux apps close with Ctrl+Q, whichever part of the window has the keyboard.
if (process.platform === 'linux') app.on('web-contents-created', (_e, contents) => contents.on('before-input-event', (e, i) => {
  if (i.type !== 'keyDown' || !i.control || i.shift || i.alt || i.key.toLowerCase() !== 'q') return;
  e.preventDefault();
  win?.close();
}));

// Where text is typed, and on a web page, the usual menu. The rest have their own.
app.on('web-contents-created', (_e, contents) => contents.on('context-menu', (_ev, { isEditable, selectionText, editFlags: can }) => {
  if (!isEditable && !selectionText.trim()) return;
  const items = [['Cut', 'cut', can.canCut], ['Copy', 'copy', can.canCopy], ['Paste', 'paste', can.canPaste], ['Select all', 'selectAll', can.canSelectAll]];
  Menu.buildFromTemplate(items.filter(([, role]) => isEditable || role === 'copy').map(([label, role, enabled]) => ({ label, role, enabled, registerAccelerator: false }))).popup();
}));

// The Open panel. What's picked there opens the way a dropped or passed file does.
setupPicker({
  isDoc,
  recent: () => access.list().reverse(),
  pinned,
  pick: (p, mode) => {
    grantAny(p);
    win.webContents.send({ compare: 'compare-path', move: 'move-to', pages: 'add-pdf', beside: 'beside-path' }[mode] || 'open-path', p);
  },
});
setupEditor({
  askSave,
  reaches: isTheirs,
  dropped: (p) => {
    grantAny(p);
    win.webContents.send('open-path', p);
  },
});
setupWeb({
  reaches, openLink,
  // A page can hold what another file said. So it's Windows that asks, and never for one out of an email or a zip.
  mayGoOnline: async (p, sites) => !isInside(p) && ask({
    buttons: ['Allow', 'Cancel'],
    message: `Let "${path.basename(p)}" use the internet?`, detail: `It can then send what's in it to ${sites.length ? sites.slice(0, 5).join(', ') + ' and ' : ''}any site it likes, until the page changes or you close Paperview.`,
  }),
});
ipcMain.handle('show-picker', (_e, start, mode, count, typed) => showPicker(start, mode, count, typed));

ipcMain.handle('initial-line', () => lineFromArgs(startArgs.argv));
ipcMain.handle('initial-file', () => {
  taken = true;
  const file = fileFromArgs(startArgs.argv, startArgs.cwd);
  grantAny(file);
  return file;
});

// A file dropped on the window. Only the preload calls this, with the path Electron gives
// for a real dropped file.
ipcMain.on('grant-dropped', (e, p) => { if (!isLook(e.sender) && !isBeside(e.sender)) grantAny(p); });

// The taskbar's jump list gets the files that stay open a moment, not each one passed.
let recentTimer;
function opened(p) {
  if (isInside(p)) return;
  history.note(p);
  if (process.platform !== 'win32') return;
  clearTimeout(recentTimer);
  recentTimer = setTimeout(() => app.addRecentDocument(p), 1500);
}

// The file the page last opened, which is the one to watch for changes. One that's slow to read isn't it if
// another was asked for since.
let lastRead = null, asks = 0;
function isOpen(p, ask) {
  if (ask !== asks) return;
  lastRead = p;
  opened(p);
}
async function readShown(p) {
  const kind = kindOf(p);
  // A video is streamed as it plays (src/media.js), and a zip is read in parts (src/inside), so here they only have to be there.
  return kind === 'media' || kind === 'archive' ? fs.access(p) : kind === 'other' ? readStart(p, showLimit(p) + 1) : fs.readFile(p);
}
ipcMain.handle('read-file', async (_e, p) => {
  const ask = ++asks;
  await mustAllow(p);
  const data = await readShown(p);
  isOpen(p, ask);
  return data;
});

// Reading a file before it's opened, and then opening it: true if it's still as it was read.
const stampOf = (st) => `${st.mtimeMs} ${st.size}`;
ipcMain.handle('read-ahead', async (_e, p, max) => {
  if (['media', 'archive'].includes(kindOf(p)) || !(await reaches(p))) return null;
  const st = await fs.stat(p).catch(() => null);
  if (!st?.isFile() || st.size > max) return null;
  return { stamp: stampOf(st), data: await readShown(p) };
});
ipcMain.handle('open-ahead', async (_e, p, stamp) => {
  const ask = ++asks;
  await mustAllow(p);
  if (stampOf(await fs.stat(p)) !== stamp) return false;
  isOpen(p, ask);
  return true;
});

async function readStart(p, max) {
  const file = await fs.open(p);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(Math.min(max, (await file.stat()).size)), 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

// Whether a path the page was given (a drop, a link) is a folder to list or a file to open.
ipcMain.handle('is-folder', async (_e, p) => (await reaches(p)) && fs.stat(p).then((st) => st.isDirectory(), () => false));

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
    if (now.mtimeMs === before.mtimeMs && now.size === before.size) return;
    if (!isInside(p)) history.note(p);
    win?.webContents.send('file-changed', p, now.mtimeMs === 0);
  });
});

// What came out of an email or a zip isn't handed to the browser, where its scripts could reach the internet.
function notToBrowser(p) {
  if (isInside(p) && /\.(html?|svg)$/i.test(p)) throw new Error('Pages from an email or a zip only open in Paperview.');
}

// Every supported file in dir, and in its subfolders when deep, and the Git repositories
// among those. null if dir is not a folder.
// hide: the folders the user chose to hide, by name anywhere ("dist") in either case, or by full path. A newer listing ends an older one.
let listing = 0, listingsAsked = 0;
ipcMain.handle('list-docs', async (_e, dir, deep, hide) => {
  const mine = ++listingsAsked;
  if (!(await reaches(dir))) return null;
  // Async: a WSL folder can take seconds to answer while WSL starts, and a sync check
  // would freeze the window meanwhile.
  if (!(await fs.stat(dir).then((st) => st.isDirectory(), () => false))) return null;
  const strings = (a, key) => new Set((Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').map((x) => key(x)));
  const hidden = { names: strings(hide?.names, (n) => n.toLowerCase()), paths: strings(hide?.paths, access.key) };
  const files = [], repos = [];
  if (mine < listing) return null;  // a newer one got through the checks above first
  listing = mine;
  const whole = await walk([dir], (at, entries) => {
    const into = [];
    for (const e of entries) {
      if (e.name === '.git') repos.push(at);
      if (e.isFile() && isDoc(e.name)) files.push(path.join(at, e.name));
      else if (deep && e.isDirectory() && !skipDir(e.name) && !hidden.names.has(e.name.toLowerCase())
        && !hidden.paths.has(access.key(path.join(at, e.name)))) into.push(e.name);
    }
    return into;
  }, { max: MAX_DIRS, stopped: () => mine !== listing });
  if (mine !== listing) return null;
  return { files, repos, truncated: !whole };
});

// What's directly in one folder, folders that list-docs skips included. null if unreadable.
ipcMain.handle('list-folder', async (_e, dir) => {
  if (!(await reaches(dir))) return null;
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => null);
  return entries && {
    dirs: entries.filter((e) => e.isDirectory()).map((e) => e.name),
    files: entries.filter((e) => e.isFile() && isDoc(e.name)).map((e) => e.name),
  };
});

// The folder above an opened one, which the page can't reach by itself. Only right after a
// real key press or click, which a document can't make up, and once for each.
let inputAt = 0;
const pressed = () => Date.now() - inputAt < 1500;
function noteInput(contents) {
  contents.on('before-input-event', (_e, input) => { if (input.type === 'keyDown') inputAt = Date.now(); });
  contents.on('input-event', (_e, input) => { if (['mouseUp', 'gestureTap'].includes(input.type)) inputAt = Date.now(); });
}
ipcMain.handle('open-above', (_e, dir, above) => {
  if (typeof above !== 'string') return false;
  if (access.allows(above)) return true;
  if (!pressed() || !access.allows(dir)) return false;
  inputAt = 0;
  let up = path.resolve(dir);
  do {
    if (up === path.dirname(up)) return false;
    up = path.dirname(up);
  } while (up !== path.resolve(above));
  grant(up, true);
  return true;
});

// The renderer shows untrusted documents, so it may only write where the user just chose
// in a save dialog, once per choice.
const chosen = new Chosen();

ipcMain.handle('save-dialog', async (_e, defaultPath, ext) => {
  if (typeof defaultPath !== 'string' || typeof ext !== 'string' || !/^[a-z0-9]+$/i.test(ext) || path.extname(defaultPath).toLowerCase() !== `.${ext.toLowerCase()}`) throw new Error('Not a file to save.');
  const r = await askSave({
    // Beside the file, but not in the folder for those from inside others, which goes.
    defaultPath: isInside(defaultPath) ? path.join(app.getPath('downloads'), path.basename(defaultPath)) : defaultPath,
  });
  if (r.canceled) return null;
  chosen.add(r.filePath);
  grant(r.filePath, false);  // the saved copy is opened next
  return r.filePath;
});

ipcMain.handle('write-file', async (_e, p, data) => {
  chosen.take(p);
  await writeWhole(p, Buffer.from(data));
});

ipcMain.handle('print-pdf', async (_e, p, size) => {
  chosen.take(p);
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: size,
    margins: { marginType: 'none' },
  });
  await writeWhole(p, pdf);
});

ipcMain.handle('web-pdf', async (_e, p) => {
  chosen.take(p);
  await writeWhole(p, await webPdf());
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
});

ipcMain.handle('remove-signature', async (_e, id) => {
  if (typeof id !== 'string' || !/^\d+\.png$/.test(id)) return;
  await fs.rm(path.join(signatureDir(), id), { force: true });
});

ipcMain.handle('show-in-folder', async (_e, p) => {
  await mustAllow(p);
  shell.showItemInFolder(p);
});

// Opens the file in the app Windows uses for its type, such as Word for .docx.
// Resolves with where it is now, if it had to go somewhere else first.
ipcMain.handle('open-default', async (_e, p) => {
  await mustAllow(p);
  if (!hasApp(p)) throw new Error('Only documents, pictures, videos and text open in their usual app from here.');
  notToBrowser(p);
  let to = p;
  if (await leadsInside(p)) {
    // The copy goes when Paperview closes, and what was changed in the app would go with it.
    const { canceled, filePath } = await askSave({ verb: 'Save and open', defaultPath: path.join(app.getPath('downloads'), path.basename(p)) });
    if (canceled) return null;
    await fs.copyFile(p, filePath);
    await fs.chmod(filePath, 0o644);
    grant(filePath, false);
    to = filePath;
  }
  const err = await shell.openPath(to);
  if (err) throw new Error(err);
  return to === p ? null : to;
});

ipcMain.handle('copy-path', async (_e, p) => {
  await mustAllow(p);
  await clipboard.writeText(p);
});

// A PNG the page drew, whatever the picture's own format: every app can paste that.
ipcMain.handle('copy-link', (_e, url) => (/^(https?|mailto):/i.test(url) ? clipboard.writeText(url) : null));
ipcMain.handle('copy-image', (_e, png) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]));

// A name can't hold a path, or what Windows doesn't allow in one.
function cleanName(name) {
  name = typeof name === 'string' ? name.trim() : '';
  if (process.platform !== 'win32') {
    if (!name || /[/\0]/.test(name) || /^\.\.?$/.test(name) || Buffer.byteLength(name) > 255) throw new Error('A name can\'t be empty, too long, or contain /');
    return name;
  }
  if (!name || /[\\/:*?"<>|]/.test(name) || /^\.+$/.test(name) || /[. ]$/.test(name) || name.length > 255) {
    throw new Error('A name can\'t be empty, end with a dot, or contain \\ / : * ? " < > |');
  }
  return name;
}

ipcMain.handle('make-folder', async (_e, dir, name) => {
  await mustBeOpened(dir);
  const made = path.join(dir, cleanName(name));
  await mustLeaveCopies(made);
  await fs.mkdir(made).catch((e) => {
    throw new Error(e.code === 'EEXIST' ? `"${path.basename(made)}" is already there.` : `The folder couldn't be made: ${e.message}`);
  });
  return made;
});

// A new name in the same folder.
ipcMain.handle('rename-file', async (_e, p, name) => {
  p = path.resolve(p);
  await mustBeOpened(p);
  name = cleanName(name);
  const isFolder = (await fs.lstat(p)).isDirectory();
  // Not into something Windows would run: the page can rename, and it shows untrusted files.
  if (!isFolder && kindOf(name) === 'other' && path.extname(name).toLowerCase() !== path.extname(p).toLowerCase()) {
    throw new Error(path.extname(p) ? 'Keep the ' + path.extname(p) + ' at the end.' : 'Keep the name without an extension.');
  }
  const to = path.join(path.dirname(p), name);
  if (to === p) return p;
  await mustLeaveCopies(p, to);
  // Changing only the case finds the file itself on a Windows drive, but can name another
  // file in WSL, so there the folder's own list decides.
  const taken = to.toLowerCase() === p.toLowerCase()
    ? (await fs.readdir(path.dirname(p))).includes(name)
    : await fs.lstat(to).catch(() => null);
  if (taken) throw new Error(`"${name}" is already there.`);
  await fs.rename(p, to);
  history.moved(p, to);
  return to;
});

// Deletes files and folders, for the user's own key press or click only. Asks first where there's
// no Recycle Bin to get them back from. Returns what became of each, or null if they said no.
ipcMain.handle('delete-files', (_e, files) => {
  if (!pressed()) throw new Error('Nothing was deleted.');
  inputAt = 0;
  return deleteFiles(files);
});
// ours: Paperview's own doing, for a file the user didn't pick in the list.
async function deleteFiles(files, ours = false) {
  const paths = outermost((Array.isArray(files) ? files : []).filter((p) => typeof p === 'string').map((p) => path.resolve(p)));
  // The folder each is in decides, not where a link leads. An opened folder itself is never one.
  if (!ours) for (const p of paths) { await mustBeOpened(path.dirname(p)); await mustLeaveCopies(p); }
  const forGood = paths.filter((p) => !hasBin(p));
  if (forGood.length) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Delete', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true,
      message: forGood.length === 1 ? `Delete "${path.basename(forGood[0])}" for good?` : `Delete ${forGood.length} items for good?`,
      detail: `${forGood.length > 1 ? forGood.slice(0, 8).map((p) => path.basename(p)).join('\n') + (forGood.length > 8 ? `\nand ${forGood.length - 8} more` : '') + '\n\n' : ''}Windows has no Recycle Bin for files in WSL or on a network, so this can't be undone.`,
    });
    if (response !== 0) return null;
  }
  const out = [];
  for (const p of paths) {
    try {
      await (hasBin(p) ? shell.trashItem(p) : deleteForGood(p));
      out.push({ path: p, bin: hasBin(p) });
    } catch (e) {
      log.add(`Paperview ${app.getVersion()}, deleting`, e);
      out.push({ path: p, error: `"${path.basename(p)}" couldn't be deleted. It may be open in another program, or not yours to change.` });
    }
  }
  return out;
}

// Drag a file from the list into an email or another app.
ipcMain.on('start-drag', async (e, files) => {
  if (!Array.isArray(files) || !files.length) return;
  for (const p of files) if (!(await reaches(p))) return;
  const icon = await app.getFileIcon(files[0], { size: 'normal' }).catch(() => null);
  if (icon) e.sender.startDrag({ file: files[0], files, icon });
});

// Both ends must be in opened folders. Each item is tried; the ones that can't go say why.
ipcMain.handle('move-files', async (_e, files, dir) => {
  await mustBeOpened(dir);
  if (!(await fs.stat(dir).then((st) => st.isDirectory(), () => false))) throw new Error('That folder is no longer there.');
  const out = [];
  for (const file of Array.isArray(files) ? files : []) {
    let from = file;
    try {
      from = path.resolve(file);  // the folder a path ending in .. is in isn't the one it names
      // The folder it's in decides, not where a link leads: moving a link moves the link.
      await mustBeOpened(path.dirname(from));
      await mustLeaveCopies(from, path.join(dir, path.basename(from)));
      const to = await moveInto(from, dir);
      history.moved(from, to);
      out.push({ from, to });
    } catch (e) {
      out.push({ from, error: e.message });
    }
  }
  return out;
});

// Files under the opened folder that hold some text, with the lines it's on.
ipcMain.handle('search-text', (_e, files, query) => {
  if (!Array.isArray(files) || typeof query !== 'string' || query.trim().length < 2) return [];
  return search(files.filter((f) => typeof f === 'string'), query.trim(), { allowed: reaches });
});

// The Git repository a folder is in, or null.
// found: those of folders the page may read, though they may start further up.
const found = new Set();
ipcMain.handle('git-root', async (_e, dir) => {
  // Beside a file an agent showed, only what changed in that file is told.
  const root = (await inOpened(dir)) || shown.list().some((p) => path.dirname(p) === dir) ? await repoOf(dir) : null;
  if (root) found.add(root);
  return root;
});

// What changed in it, or null if it's no repository. Throws if Git couldn't say this time. Only files the page may read are named.
const repos = new Map();
ipcMain.handle('git-changes', async (_e, dir) => {
  const root = found.has(dir) ? dir : (await inOpened(dir)) ? await repoOf(dir) : null;
  if (!root) return null;
  const now = await changesIn(root).catch((e) => {
    if (repos.has(root)) log.add(`Paperview ${app.getVersion()}, asking Git`, e);  // it could before
    throw e;
  });
  const files = new Map(now.files.filter((f) => access.allows(f.path) || shown.allows(f.path)).map((f) => [f.path, f]));
  repos.set(root, files);
  return { root, branch: now.branch, head: now.head, files: [...files.values()].map(({ path: p, kind, letter }) => ({ path: p, kind, letter })) };
});
// A changed file as it was at the last commit.
ipcMain.handle('git-before', (_e, p) => {
  for (const [root, files] of repos) if (files.get(p)?.before && (access.allows(p) || shown.allows(p))) return contentOf(root, files.get(p).before);
  return null;
});

// Size and dates, for the info panel.
ipcMain.handle('file-info', async (_e, p) => {
  await mustAllow(p);
  const st = await fs.stat(p);
  return { size: st.size, modified: st.mtimeMs, created: st.birthtimeMs };
});

// Modified times, for sorting the list by date. Read on demand: over a WSL share,
// asking for every file's time costs as much again as listing them.
ipcMain.handle('file-times', async (_e, files, root) => {
  const list = (Array.isArray(files) ? files : []).map((f) => (typeof f === 'string' && access.allows(f) ? f : null));
  // One by one, tens of thousands of files in WSL take many seconds.
  if (typeof root === 'string' && inWsl(root) && access.allows(root)) {
    const all = await timesInWsl(root).catch(() => null);
    if (all) return list.map((f) => all.get(f) || 0);
  }
  const times = [];
  for (let i = 0; i < list.length; i += 64) {
    times.push(...await Promise.all(list.slice(i, i + 64).map((f) => (f ? fs.stat(f).then((st) => st.mtimeMs, () => 0) : 0))));
  }
  return times;
});

// Prints the pages through Windows' print dialog, as Export PDF lays them out.
ipcMain.handle('print', () => new Promise((resolve, reject) => {
  win.webContents.print({ printBackground: true, margins: { marginType: 'none' } }, (ok, why) => {
    if (ok || why === 'Print job canceled') resolve(ok);
    else reject(new Error(why));
  });
}));
