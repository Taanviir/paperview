// Files inside others: in a zip, or attached to an email. One that's opened is copied to a folder
// of Paperview's own, which goes when Paperview closes.
const { app, ipcMain } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { within } = require('../access.js');
const { kindOf } = require('../renderer/file-types.js');
const { listZip, takeOut } = require('./zip.js');

// Linux has one folder of temporary files for everyone on the PC, so there they're kept with the settings.
const holder = () => app.getPath(process.platform === 'win32' ? 'temp' : 'userData');
const root = () => path.join(holder(), 'Paperview files');
// Windows doesn't tell capitals apart, and has short names for long ones, so the folder has two paths.
let roots = null;
const rootsOf = () => (roots ||= [root(), path.join(fs.realpathSync.native(holder()), path.basename(root()))].map((r) => r.toLowerCase()));
const isInside = (p) => typeof p === 'string' && rootsOf().some((r) => within(path.resolve(p).toLowerCase(), r));

// Every way to that place, which needn't be there yet.
async function waysTo(p) {
  p = path.resolve(p);
  const real = (x) => fs.promises.realpath(x).catch(() => x);
  return [p, path.join(await real(path.dirname(p)), path.basename(p)), await real(p)].map((x) => x.toLowerCase());
}
// The same as isInside, for a path that may be a short name or go through a link. Such a folder stays what it is: what
// would change that asks holdsCopies first. So it's looked up once, as that takes a while over WSL.
const known = new Map();
async function leadsInside(p) {
  if (isInside(p)) return true;
  const dir = path.dirname(path.resolve(p));
  if (known.get(dir) > Date.now() - 5000) return false;
  if ((await waysTo(p)).some(isInside)) return true;
  if ((await waysTo(dir)).some(isInside)) return true;
  if (known.size > 500) known.clear();
  known.set(dir, Date.now());
  return false;
}
// Whether moving something from or to there would take the copies along, or put the user's files where they get deleted.
const holdsCopies = async (p) => (await waysTo(p)).some((x) => isInside(x) || rootsOf().some((r) => within(r, x)));

// A name as Windows takes it. What it came with may hold a path, or be a device's.
function safeName(name) {
  const last = String(name || '').split(/[\\/]/).pop().replace(/[\u0000-\u001f<>:"|?*]/g, '_').replace(/[. ]+$/, '');
  const ext = path.extname(last).slice(0, 20);
  let base = last.slice(0, last.length - path.extname(last).length).slice(0, 120);
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) || !base) base = '_' + base;
  // Linux counts bytes, of which a letter can take four.
  while (process.platform !== 'win32' && Buffer.byteLength(base + ext) > 255) base = [...base].slice(0, -1).join('');
  return base + ext;
}
function placeFor(name) {
  const dir = path.join(root(), crypto.randomUUID());
  fs.mkdirSync(root(), { recursive: true, mode: 0o700 });
  fs.mkdirSync(dir);
  return path.join(dir, safeName(name));
}
// Windows marks what came from the internet, and Word opens that carefully. The mark goes along.
const markOf = (p) => fs.promises.readFile(p + ':Zone.Identifier', 'utf8').catch(() => '');
const mark = (p, text) => (text && process.platform === 'win32' ? fs.promises.writeFile(p + ':Zone.Identifier', text).catch(() => {}) : null);
// Another program that opens the copy can't save over it, as it goes.
const onlyToRead = (p) => fs.promises.chmod(p, 0o444);
const INTERNET = '[ZoneTransfer]\r\nZoneId=3\r\n';

// Windows doesn't delete a file that's only to read, and Node waits a second before it says so.
function letGo(dir) {
  for (const name of fs.readdirSync(dir, { recursive: true })) fs.chmodSync(path.join(dir, name), 0o700);
}
function clear() {
  letGo(root());
  fs.rmSync(root(), { recursive: true, force: true, maxRetries: 3 });
}
// What a crash left. The window doesn't wait for it, so copies made meanwhile stay.
async function clearOld() {
  for (const name of await fs.promises.readdir(root()).catch(() => [])) {
    const old = path.join(root(), name);
    try { letGo(old); } catch {}  // a file by itself
    await fs.promises.rm(old, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}

// pressed(): whether the user just clicked or pressed a key. A page can't have files made without.
function setupInside({ mustAllow, pressed }) {
  clearOld();
  app.on('will-quit', () => { try { clear(); } catch {} });
  const lists = new Map();  // the last few zips: path -> what's in them
  async function contents(p) {
    if (kindOf(p) !== 'archive') throw new Error('That\'s not a zip file.');
    const list = await listZip(p);
    lists.delete(p);
    lists.set(p, list);
    if (lists.size > 5) lists.delete(lists.keys().next().value);
    return { whole: list.whole, files: list.files.map(({ name, size, locked }) => ({ name, size, locked })) };
  }
  ipcMain.handle('zip-list', async (_e, p) => { await mustAllow(p); return contents(p); });
  // Opens one, by its place in that list. Resolves with its path.
  ipcMain.handle('zip-open', async (_e, p, n) => {
    await mustAllow(p);
    if (!pressed()) throw new Error('Nothing was opened.');
    const entry = lists.get(p)?.files[n];
    if (!entry) throw new Error('That file is no longer there.');
    const to = placeFor(entry.name);
    await takeOut(p, entry, to);
    await mark(to, await markOf(p));
    await onlyToRead(to);
    return to;
  });
  ipcMain.handle('mail-open', async (_e, name, bytes) => {
    if (!pressed()) throw new Error('Nothing was opened.');
    const to = placeFor(name);
    await fs.promises.writeFile(to, Buffer.from(bytes), { flag: 'wx' });
    await mark(to, INTERNET);
    await onlyToRead(to);
    return to;
  });
  return { contents };
}

module.exports = { setupInside, clear, clearOld, isInside, leadsInside, holdsCopies };
