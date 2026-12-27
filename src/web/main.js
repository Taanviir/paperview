// HTML files shown as pages. Unlike other files a page runs its own code, so it gets a view
// and a process of its own, with nothing of Paperview's in it: no preload, no files but
// those serve.js allows, no permissions, and no internet until the user allows it.
const { WebContentsView, ipcMain, protocol, session } = require('electron');
const { createHash } = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { kindOf } = require('../renderer/file-types.js');
const { MEDIA_SCHEME, answerWith } = require('../media.js');
const { SCHEME, POLICY, typeOf, urlFor, fileFor, mayLoad } = require('./serve.js');

// Electron takes the list once, so it holds src/media.js's as well.
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, stream: true } },
]);

let win = null;
let view = null;
let ses = null;
let bounds = { x: 0, y: 0, width: 0, height: 0 };
// path: the file shown. text: what the editor holds for it, if it's being edited.
// blocked: the sites it asked for in vain. served: its text, scripts and styles -> what they were, as a hash.
let page = { path: null, text: null, blocked: new Set(), served: new Map() };
// Files allowed the internet, until Paperview closes -> what was served when the user agreed. With anything else in
// its place, the page could send off another file's text.
const allowed = new Map();
let inputAt = 0;

const tell = (...args) => win?.webContents.send(...args);
const alive = () => Boolean(view?.webContents && !view.webContents.isDestroyed());
const justUsed = () => Date.now() - inputAt < 2000;

// reaches: whether a path is inside the places the user opened. openLink: asks, then opens a
// link in the browser. mayGoOnline: asks whether a file may use the internet.
function setupWeb({ reaches, openLink, mayGoOnline }) {
  const fromPage = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== win?.webContents) throw new Error('Only the main page can do this.');
    return fn(...args);
  });

  fromPage('web-open', async (p) => {
    if (kindOf(p) !== 'html' || !(await reaches(p))) throw new Error('Paperview can only open files in folders you opened.');
    close();
    setupSession(reaches);
    const mine = (page = { path: p, text: null, blocked: new Set(), served: new Map() });
    await sealOrOpen();
    if (page !== mine) return;  // closed since, or opened once more
    createView(openLink);
    view.webContents.loadURL(urlFor(page.path)).catch(() => {});
  });
  fromPage('web-close', close);
  // Hidden while a dialog or menu of the main page is up: it would cover them.
  fromPage('web-visible', (on) => {
    if (!alive()) return;
    if (!on && view.webContents.isFocused()) win.webContents.focus();
    view.setVisible(Boolean(on));
  });
  fromPage('web-still', async () => {
    if (!alive()) return null;
    const still = await view.webContents.capturePage().catch(() => null);
    return still && !still.isEmpty() ? still.toDataURL() : null;
  });
  fromPage('web-bounds', (r) => {
    bounds = Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.max(0, Math.round(Number(r?.[k]) || 0))]));
    if (alive()) view.setBounds(bounds);
  });
  fromPage('web-reload', () => alive() && view.webContents.reload());
  // The editor's text for the file, shown in place of what's saved; null once it's closed.
  fromPage('web-text', (p, text) => {
    text = typeof text === 'string' ? text : null;
    if (p !== page.path || page.text === text) return;
    page.text = text;
    if (alive()) view.webContents.reload();
  });
  fromPage('web-zoom', (z) => alive() && view.webContents.setZoomFactor(Math.min(4, Math.max(0.3, Number(z) || 1))));
  fromPage('web-find', (text, forward, next) => {
    if (!alive()) return;
    if (text) view.webContents.findInPage(String(text), { forward: forward !== false, findNext: !next });
    else view.webContents.stopFindInPage('clearSelection');
  });
  fromPage('web-print', () => alive() && new Promise((resolve, reject) => view.webContents.print({ printBackground: true }, (ok, why) => (ok || /cancel/i.test(why) ? resolve(ok) : reject(new Error(why))))));
  fromPage('web-blur', () => win.webContents.focus());
  fromPage('web-allow', async (p) => {
    const mine = page, agreed = new Map(mine.served);
    if (p !== mine.path || !alive() || !(await mayGoOnline(p, [...mine.blocked])) || page !== mine || !alive()) return false;
    allowed.set(p, agreed);
    page.blocked.clear();
    await sealOrOpen();
    if (page === mine && alive()) view.webContents.reload();
    return true;
  });
}

function setupSession(reaches) {
  if (ses) return;
  ses = session.fromPartition('page');  // in memory only
  ses.setPermissionRequestHandler((_c, _what, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (e) => e.preventDefault());
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'file://*/*', 'ftp://*/*'] }, (details, done) => {
    const web = /^(https?|wss?):/.test(details.url);
    const cancel = !web || !allowed.has(page.path);
    done({ cancel });
    if (!cancel || !web || page.blocked.size >= 20) return;
    const site = new URL(details.url).host;
    if (page.blocked.has(site)) return;
    page.blocked.add(site);
    tell('web-blocked', page.path, [...page.blocked]);
  });
  ses.protocol.handle(SCHEME, async (request) => {
    const no = new Response('', { status: 404 });
    const mine = page;
    const file = page.path && fileFor(request.url, page.path);
    if (!file) return no;
    const headers = { 'content-security-policy': POLICY, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (file === page.path) {
      const { text } = mine, body = text ?? await fs.readFile(file);
      if (!(await stillAgreed(mine, file, body))) return no;
      return new Response(body, { headers: { ...headers, 'content-type': text === null ? 'text/html' : 'text/html; charset=utf-8' } });
    }
    if (!mayLoad(file, page.path) || !(await reaches(file))) return no;
    // A link beside the page may lead out of its folder.
    const [real, home] = await Promise.all([fs.realpath(file), fs.realpath(path.dirname(page.path))]).catch(() => []);
    if (!real || !real.startsWith(home.endsWith(path.sep) ? home : home + path.sep)) return no;
    const st = await fs.stat(real);
    if (!st.isFile()) return no;
    if (/^text\/(javascript|css)$/.test(typeOf(file))) {
      const body = await fs.readFile(real);
      return (await stillAgreed(mine, file, body)) ? new Response(body, { headers: { ...headers, 'content-type': typeOf(file) } }) : no;
    }
    return answerWith(request, real, st.size, { ...headers, 'content-type': typeOf(file) });
  });
}

// Takes the internet away before a page gets something other than what the user agreed to. Line endings don't count, as
// the editor's differ from the file's. False if it's not to be served: another page is shown by now, or this one loads again.
async function stillAgreed(mine, file, body) {
  const hash = createHash('sha256').update(body.toString().replace(/^\ufeff|\r/g, '')).digest('hex');
  if (page !== mine) return false;
  mine.served.set(file, hash);
  const agreed = allowed.get(mine.path);
  if (!agreed) return true;
  if (!agreed.has(file) && file !== mine.path) agreed.set(file, hash);  // loaded only now that it's online
  if (agreed.get(file) === hash) return true;
  allowed.delete(mine.path);
  await sealOrOpen();
  if (page !== mine) return false;
  if (file === mine.path) return true;
  if (alive()) view.webContents.reload();  // the rest of the page is already loading, and would hide that it's offline
  return false;
}

// Without permission for the internet, everything goes to a proxy that isn't there. That also
// stops what no request handler sees, such as looking up a site's name ahead of time.
async function sealOrOpen() {
  await ses.setProxy(allowed.has(page.path) ? { mode: 'system' } : { mode: 'fixed_servers', proxyRules: '127.0.0.1:9', proxyBypassRules: '<-loopback>' });
  await ses.closeAllConnections();
}

// What the page itself uses; any other shortcut goes to the main page.
const PAGE_KEYS = new Set(['a', 'c', 'v', 'x', 'y', 'z', 'backspace', 'delete', 'insert', 'enter', 'home', 'end', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);
// Without Latin letters on the keyboard, a key goes by its place.
const latin = ({ key, code }) => (/^[^\x00-\x7f]+$/.test(key) && /^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : key);
function isOurs({ key, control, meta, alt }) {
  const k = key.toLowerCase();
  if (control || meta) return alt ? k === 'h' : !PAGE_KEYS.has(k) && !['control', 'shift', 'meta'].includes(k);
  if (alt) return ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k);
  return /^f([1357]|11)$/.test(k);
}

function createView(openLink) {
  view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, safeDialogs: true, spellcheck: false, zoomMode: 'isolated', focusOnNavigation: false } });
  view.setBackgroundColor('#ffffff');
  view.setBounds(bounds);
  view.setVisible(false);
  win.contentView.addChildView(view);
  const c = view.webContents;
  const shown = page.path;
  c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');

  // Where a link goes: another file in the page's folder opens here, the web in the browser.
  // Only right after a click or key press, so a page can't send the user off by itself.
  const follow = (url) => {
    if (!justUsed()) return;
    const file = fileFor(url, shown);
    if (file) return fs.stat(file).then((st) => st.isFile() && tell('web-link', file), () => {});
    openLink(url);
  };
  c.setWindowOpenHandler(({ url }) => { follow(url); return { action: 'deny' }; });
  c.on('will-frame-navigate', (e) => {
    const same = e.url.split('#')[0] === urlFor(shown);
    if (e.isMainFrame ? same : /^(https|about|data|blob):/.test(e.url)) return;
    e.preventDefault();
    if (e.isMainFrame) follow(e.url);
  });
  c.on('will-prevent-unload', (e) => e.preventDefault());  // leaving is up to the user

  c.on('input-event', (_e, input) => { if (input.type === 'mouseUp') inputAt = Date.now(); });
  c.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    inputAt = Date.now();
    const key = latin(input);
    if (!isOurs({ ...input, key })) return;
    e.preventDefault();
    tell('web-key', { key, ctrlKey: input.control, shiftKey: input.shift, altKey: input.alt, metaKey: input.meta, repeat: input.isAutoRepeat });
  });
  c.on('zoom-changed', (_e, way) => tell('web-zoomed', way === 'in' ? 0.1 : -0.1));
  c.on('found-in-page', (_e, r) => r.finalUpdate && tell('web-found', r.activeMatchOrdinal, r.matches));
  c.on('render-process-gone', (_e, { reason }) => { if (shown === page.path && reason !== 'clean-exit') tell('web-note', shown, 'gone'); });
  c.on('did-finish-load', () => setTimeout(async () => {
    if (c.isDestroyed()) return;
    // In a world of its own, so the page's code can't answer for it.
    const empty = await c.executeJavaScriptInIsolatedWorld(7, [{ code: '!document.body?.innerText.trim() && !document.querySelector("img, svg, canvas, video, iframe, input, button")' }]).catch(() => false);
    if (shown === page.path) tell('web-note', shown, empty ? 'empty' : null);
  }, 800));
}

function close() {
  page = { path: null, text: null, blocked: new Set(), served: new Map() };
  if (!alive()) return (view = null);
  if (view.webContents.isFocused()) win?.webContents.focus();
  win?.contentView.removeChildView(view);
  view.webContents.close();
  view = null;
}

function attachWeb(parent) {
  win = parent;
  win.on('closed', () => { win = null; close(); });  // it would run on without the window
}

// The page as a PDF, laid out the way it asks to be printed.
async function webPdf() {
  if (!alive()) throw new Error('The page isn\'t showing.');
  return view.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
}

module.exports = { closeWeb: close, setupWeb, attachWeb, webPdf };
