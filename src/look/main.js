// Quick look, main-process side: a window that shows the file picked in File Explorer, without
// taking the keyboard. build/look/look.cs is the program that notices Space there and says which
// file through a pipe. It starts Paperview without its own window if it's closed, which then
// stays a while for the next one.
const { app, BrowserWindow, ipcMain, screen, session } = require('electron');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const readline = require('readline');
const { within } = require('../access.js');
const { kindOf } = require('../renderer/file-types.js');

const NAME = 'Paperview Quick Look';
const STAYS = 10 * 60 * 1000;
const dir = () => path.join(app.getPath('userData'), 'quick-look');
const link = () => path.join(dir(), 'look.json');
const isOn = () => fs.existsSync(path.join(dir(), 'on'));
// Whether it fills the screen, which it goes on doing until it's made small again.
const large = () => path.join(dir(), 'large'), isLarge = () => fs.existsSync(large());

let look = null;      // the window
let own = null;       // its session, the same for each window
let file = null;      // what it shows, or null
let helper = null;    // the program's end of the pipe
let server = null, idle = null;
let ready = null;     // resolves once the page can take a file
let given = {};       // what setupLook got
let drawn = null;     // the room the file on it asks for

// The page may read what it shows and, for a Markdown file's sake, the pictures under its folder.
const lookAllows = (p) => Boolean(file) && typeof p === 'string' && (p === file || (kindOf(p) === 'image' && within(path.resolve(p), path.dirname(file))));

function makeWindow() {
  if (!own) {
    own = session.fromPartition('quick-look');  // remembers nothing
    given.prepare(own, async (p) => lookAllows(p));
  }
  look = new BrowserWindow({
    show: false, frame: false, skipTaskbar: true, alwaysOnTop: true, minimizable: false, maximizable: false, fullscreenable: false,
    width: 900, height: 700, minWidth: 320, minHeight: 200, title: 'Quick look', backgroundColor: given.background(),
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), session: own, additionalArguments: ['--look'] },
  });
  look.webContents.setWindowOpenHandler(({ url }) => { given.openLink(url); return { action: 'deny' }; });
  look.webContents.on('will-frame-navigate', (e) => e.preventDefault());
  look.webContents.on('render-process-gone', () => look?.destroy());  // the next file gets a new one
  // A double-click on its bar, which Windows has to itself, as the window is moved by it.
  if (process.platform === 'win32') look.hookWindowMessage(0xa3, resize);
  look.on('closed', () => { look = ready = null; hide(); if (!given.isOpen()) app.quit(); });
  ready = new Promise((resolve) => look.webContents.ipc.handleOnce('look-ready', resolve));
  look.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

async function show(p) {
  clearTimeout(idle);
  if (!fs.statSync(p, { throwIfNoEntry: false })?.isFile()) return hide();
  file = p;
  if (!look) makeWindow();
  await ready;
  if (file === p) look?.webContents.send('look', p);
}
// tell: whether the program has yet to hear of it.
function hide(tell = true) {
  const was = file;
  file = null;
  if (was && look) { look.hide(); look.webContents.send('look', null); }
  if (was && tell) helper?.write('closed\n');
  clearTimeout(idle);
  idle = setTimeout(() => { if (!given.isOpen()) app.quit(); }, STAYS);
}

// As large as the file asks for and the screen has room for, around the middle of where it was.
const AROUND = { width: 48, height: 64 + 40 };  // the page's margins, and the bar
function place({ width, height }) {
  const { workArea: area } = screen.getDisplayNearestPoint(look.isVisible() ? look.getBounds() : screen.getCursorScreenPoint());
  if (isLarge()) return look.setBounds(area);
  const most = { width: area.width * 0.8 - AROUND.width, height: area.height * 0.86 - AROUND.height };
  const scale = Math.min(1, most.width / width, most.height / height);
  const size = { width: Math.round(Math.max(420, width * scale + AROUND.width)), height: Math.round(Math.max(260, height * scale + AROUND.height)) };
  const { x, y, width: w, height: h } = look.isVisible() ? look.getBounds() : area;
  look.setBounds({ ...size, x: Math.round(Math.min(Math.max(area.x, x + (w - size.width) / 2), area.x + area.width - size.width)), y: Math.round(Math.min(Math.max(area.y, y + (h - size.height) / 2), area.y + area.height - size.height)) });
}

function resize() {
  if (!file || !drawn) return;
  if (isLarge()) fs.rmSync(large(), { force: true });
  else fs.writeFileSync(large(), '');
  place(drawn);
  look.webContents.send('look-large', isLarge());
}

// Paperview's own window closed. Whether it stays anyway, for the next file.
function lookStays() {
  if (!look) return false;
  hide();
  return true;
}

// Windows holds on to a program for a moment after it ended, and to a file another program reads. wanted(): whether
// it still is.
async function write(to, what, wanted = () => true) {
  for (let n = 0; wanted(); n++) {
    try { return fs.writeFileSync(to, what); } catch (e) { if (n > 20) throw e; await new Promise((r) => setTimeout(r, 100)); }
  }
}

function listen() {
  if (server) return;
  const pipe = `paperview-look-${crypto.randomBytes(12).toString('hex')}`;
  server = net.createServer((socket) => {
    helper = socket;
    socket.write(`${process.pid}\n`);
    socket.on('error', () => {}).on('close', () => { if (helper === socket) { helper = null; hide(); } });
    readline.createInterface({ input: socket }).on('line', (line) => {
      const [what, p] = line.split('\t');
      if (what === 'show' && p) show(p);
      else if (what === 'hide') hide(false);
    });
  });
  const mine = server;
  server.listen(`\\\\.\\pipe\\${pipe}`, () => {
    fs.mkdirSync(dir(), { recursive: true });
    write(link(), pipe, () => server === mine);
  });
}

// ---------- the program ----------

// It runs from a copy, since Paperview's own folder has to be free for an update.
const program = () => path.join(dir(), NAME + '.exe');
const HELPS = process.env.PAPERVIEW_LOOK !== 'alone';  // for the tests, which are the program themselves
const end = () => new Promise((resolve) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/f', '/im', NAME + '.exe'], { windowsHide: true }, resolve));
const startsWithWindows = (openAtLogin) => app.setLoginItemSettings({ openAtLogin, name: NAME, path: program(), args: [`"${process.execPath}"`, `"${link()}"`] });

async function startProgram() {
  if (!HELPS) return;
  const own = fs.readFileSync(path.join(process.resourcesPath, 'quick-look', NAME + '.exe'));
  if (!fs.existsSync(program()) || !fs.readFileSync(program()).equals(own)) {
    await end();
    fs.mkdirSync(dir(), { recursive: true });
    await write(program(), own);
  }
  // Moved, as a portable copy can be, Paperview is no longer where the program looks for it.
  const place = path.join(dir(), 'on');
  if (fs.readFileSync(place, 'utf8') !== process.execPath) {
    await end();
    fs.writeFileSync(place, process.execPath);
  }
  startsWithWindows(true);
  spawn(program(), [process.execPath, link()], { detached: true, stdio: 'ignore' }).on('error', (e) => console.warn('Quick look:', e.message)).unref();  // a second one ends by itself
}

async function switchLook(on) {
  if (on) {
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(path.join(dir(), 'on'), '');
    listen();
    await startProgram();
  } else {
    if (HELPS) { startsWithWindows(false); await end(); }
    server?.close();
    helper?.destroy();
    server = null;
    look?.destroy();
    fs.rmSync(dir(), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  return on;
}

// read(p): a file as the page draws it. contents(p): what's in a zip. open(p): shows it in Paperview's own window. isOpen():
// whether that's there. prepare(session): what every page's session needs. openLink(url),
// background(): as for that window.
function setupLook(options) {
  given = options;
  const fromLook = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== look?.webContents) throw new Error('Only quick look can do this.');
    return fn(...args);
  });
  fromLook('look-read', (p) => { if (!lookAllows(p)) throw new Error('Quick look reads only what it shows.'); return given.read(p); });
  fromLook('look-zip', (p) => { if (p !== file) throw new Error('Quick look reads only what it shows.'); return given.contents(p); });
  fromLook('look-drawn', (p, size) => {
    if (p !== file) return;
    drawn = size;
    place(size);
    look.webContents.send('look-large', isLarge());
    if (!look.isVisible()) look.showInactive();
  });
  fromLook('look-hide', () => hide());
  fromLook('look-resize', resize);
  fromLook('look-open', () => { const p = file; hide(); if (p) given.open(p); });
  fromLook('look-key', () => {});
  ipcMain.handle('look-state', isOn);
  ipcMain.handle('look-switch', (_e, on) => (given.pressed() ? switchLook(on === true) : isOn()));
  // Its name would be free for another program to take.
  app.on('will-quit', () => fs.rmSync(link(), { force: true }));
  if (!isOn()) return;
  listen();
  startProgram();
}

module.exports = { isLook: (contents) => Boolean(look) && !look.isDestroyed() && contents === look.webContents, setupLook, lookStays, hideLook: () => file && hide() };
