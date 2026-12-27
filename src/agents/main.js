// Agents that work with Paperview, main-process side: a pipe that takes them while the user has
// it switched on, the comments, and the files they changed. An agent can show and tell. Nothing
// here changes a file. mcp.js is the other end of the pipe.
const { app, ipcMain, nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const readline = require('readline');
const { connectAgents, disconnectAgents } = require('./connect.js');
const { keepEdits } = require('./edits.js');

const dir = () => path.join(app.getPath('userData'), 'agents');
const read = (name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(dir(), name), 'utf8')); } catch { return fallback; } };
function write(name, value) {
  fs.mkdirSync(dir(), { recursive: true });
  const file = path.join(dir(), name);
  fs.writeFileSync(file + '.part', JSON.stringify(value));
  fs.renameSync(file + '.part', file);
}

const KNOWN = [[/claude/i, 'claude', 'Claude'], [/codex|openai/i, 'codex', 'Codex'], [/gemini/i, 'gemini', 'Gemini'], [/cursor/i, 'cursor', 'Cursor'], [/copilot/i, 'copilot', 'Copilot'], [/opencode/i, 'opencode', 'OpenCode'], [/^pi$/i, 'pi', 'Pi']];
// Who an agent is, going by the name it gives. Only for showing: a program can say any name.
function whoIs(client) {
  const name = String(client?.title || client?.name || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 30) || 'Agent';
  const known = KNOWN.find(([re]) => re.test(String(client?.name || '')));
  return known ? { key: known[1], name: known[2] } : { key: '', name };
}

const MAX_COMMENTS = 2000, MAX_TEXT = 4000;

let win = null, server = null, edits = null, given = {};
let comments = [];  // { id, path, by: { key, name }, text, anchor }
let asked = 0;
const answers = new Map();

const tell = (channel, ...args) => win?.webContents.send(channel, ...args);
// Windows doesn't tell capitals apart, and Linux does. A distribution goes by two addresses.
const WSL = /^\\\\wsl(?:\.localhost|\$)(\\[^\\]+)/i;
const keyOf = (p) => (WSL.test(p) ? p.replace(WSL, (_m, distro) => '\\\\wsl.localhost' + distro.toLowerCase()) : p.toLowerCase());
const samePath = (a, b) => keyOf(a) === keyOf(b);

function keep() {
  comments = comments.slice(-MAX_COMMENTS);
  write('comments.json', comments);
  tell('agent-comments');
}
// The place an agent gives, checked. How it looks up there is up to the page.
const CELLS = /^[a-z]{1,3}[1-9]\d{0,6}(:[a-z]{1,3}[1-9]\d{0,6})?$/i;
function placeFrom({ line, end_line: endLine, words, until, box, page, cell, sheet, area }) {
  const place = {};
  if (Number.isInteger(line) && line > 0) Object.assign(place, { line, endLine: Math.max(line, endLine || line) });
  if (typeof words === 'string' && words.trim()) {
    place.words = words.trim().slice(0, MAX_TEXT);
    if (typeof until === 'string' && until.trim()) place.until = until.trim().slice(0, MAX_TEXT);
  }
  if (Number.isInteger(page) && page > 0) place.page = page;
  if (cell) {
    const [, on, at = ''] = /^(?:'?(.+?)'?!)?([^!]*)$/.exec(String(cell)) || [], ref = at.replaceAll('$', '');
    if (!CELLS.test(ref)) throw new Error(`${cell} is not a cell. Write it like B4 or B4:D9.`);
    place.cell = ref.toUpperCase();
    if (on) place.sheet = on.replaceAll("''", "'");
  }
  if (typeof sheet === 'string' && sheet) place.sheet = sheet;
  if (area) {
    const [x, y, w, h] = [area.x, area.y, area.width, area.height].map((n) => Math.max(0, Math.min(100, Number(n) || 0)));
    place.area = { x, y, w: Math.min(w, 100 - x), h: Math.min(h, 100 - y) };
  }
  if (!Object.keys(place).length) return null;
  return box === true ? { ...place, box } : place;
}
function takeBack(list) {
  if (!list.length) return;
  comments = comments.filter((c) => !list.includes(c));
  keep();
}
// The page can tell when a comment's words aren't in the file it has open. Those are taken back,
// and the agent is told, so it can quote them right.
async function takeBackLost(made) {
  if (!made.length) return [];
  const { lost = [] } = await askPage({ check: made.map((c) => c.id) }).catch(() => ({}));
  const gone = made.filter((c) => lost.includes(c.id));
  takeBack(gone);
  return gone.map(({ anchor: { words, until, cell, sheet, page, line } }) => (words ? { words: [words, until].filter(Boolean).join(' … ') } : { place: cell || sheet || (page ? `page ${page}` : `line ${line}`) }));
}

function add(by, list) {
  const made = list.map(({ path: p, text, ...where }) => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('A comment has no text.');
    // Where it belongs is worked out by the page, which has the text.
    return { id: crypto.randomUUID(), path: p, by, text: text.trim().slice(0, MAX_TEXT), anchor: placeFrom(where) };
  });
  comments.push(...made);
  keep();
  return made;
}

// Asks the page, which knows what's in view.
function askPage(what, patience = 5000) {
  return new Promise((resolve, reject) => {
    if (!win) return reject(new Error('Paperview has no window open.'));
    const id = ++asked;
    answers.set(id, resolve);
    setTimeout(() => answers.delete(id) && reject(new Error('Paperview did not answer.')), patience);
    tell('agent-asks', id, what);
  });
}

function needFiles(list) {
  for (const p of list) {
    const st = typeof p === 'string' && fs.statSync(p, { throwIfNoEntry: false });
    if (!st) throw new Error(`There is no file at ${p}`);
    if (!st.isFile()) throw new Error(`${p} is a folder.`);
  }
  // As if opened from the command line, which an agent has too.
  given.grantFile(list);
}

// In the taskbar, without taking the keyboard: a dot in the agent's colour.
const DOTS = { claude: [217, 119, 87], codex: [90, 111, 255], gemini: [49, 134, 255], copilot: [133, 52, 243] };
function calls(by, flash = true) {
  if (!win || win.isFocused()) return;
  const [r, g, b] = DOTS[by.key] || [43, 95, 217], size = 32, pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = Math.max(0, Math.min(1, 14.5 - Math.hypot(x - 15.5, y - 15.5)));
    pixels.set([b * a, g * a, r * a, 255 * a].map(Math.round), (y * size + x) * 4);
  }
  win.setOverlayIcon(nativeImage.createFromBitmap(pixels, { width: size, height: size }), `${by.name} is asking`);
  if (flash) win.flashFrame(true);
}

const TOOLS = {
  async show_file({ path: p, comment, ...where }, agent) {
    needFiles([p]);
    const place = placeFrom(where), made = comment ? add(agent.by, [{ path: p, text: comment, ...where }]) : [];
    // Not over what the user is reading, only while they're in another window.
    const opened = await askPage({ show: p, place, comment: made[0]?.id, by: agent.by, ask: !may().open || win?.isFocused() }, 20000).catch((e) => { takeBack(made); throw e; });
    if (opened === 'failed') {
      takeBack(made);
      throw new Error('Paperview could not open this file. It may be damaged or need a password.');
    }
    calls(agent.by, !opened);
    return { path: p, ...place, offered: !opened, lost: opened ? await takeBackLost(made) : [] };
  },
  async whats_open(_args, agent) {
    if (!may().look) throw new Error('The user has not let agents see what is open. Ask them which file they mean.');
    return askPage({ open: true, by: agent.by });
  },
  async comment({ comments: list }, agent) {
    if (!Array.isArray(list) || !list.length) throw new Error('There are no comments.');
    needFiles([...new Set(list.map((c) => c.path))]);
    const lost = await takeBackLost(add(agent.by, list));
    calls(agent.by, false);
    return { count: list.length - lost.length, lost };
  },
  async show_files({ message, files, comments: list }, agent) {
    if (!Array.isArray(files) || !files.length) throw new Error('There are no files to show.');
    needFiles([...new Set([...files, ...(list || []).map((c) => c.path)])]);
    const made = list?.length ? add(agent.by, list) : [], all = [...new Set(files)];
    const opened = await askPage({ show: all[0], files: all, message: String(message || '').slice(0, 500), by: agent.by, ask: !may().open || win?.isFocused() }, 20000).catch((e) => { takeBack(made); throw e; });
    if (opened === 'failed') throw new Error(`Paperview could not open ${all[0]}. It may be damaged or need a password.`);
    calls(agent.by, !opened);
    return { count: all.length, offered: !opened, lost: opened ? await takeBackLost(made) : [] };
  },
  async mark_changed({ files, when }, agent) {
    if (!Array.isArray(files) || !files.length || files.some((p) => typeof p !== 'string')) throw new Error('There are no files to mark.');
    if (!may().list) return { off: true };
    const folder = files.find((p) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory());
    if (folder) throw new Error(`${folder} is a folder. Name the files in it.`);
    if (when !== 'before') needFiles(files);
    await onEdit(when === 'before' ? 'before' : 'after', files, agent.by, true);
    return { when, count: files.length };
  },
};

// ---------- what they changed ----------

const tellEdits = () => tell('agent-edits', edits.list());
async function onEdit(when, files, by, expected = false) {
  if (!may().list) return;
  for (const p of files) await (when === 'before' ? edits.before(p, by, expected) : edits.after(p, by));
  if (when === 'before') return;
  given.grantFile(edits.list().map((e) => e.path));
  tellEdits();
}
async function checkEdits() {
  await edits.check();
  given.grantFile(edits.list().map((e) => e.path));
  tellEdits();
}

// ---------- the pipe ----------

function take(socket, key) {
  let agent = null;
  const say = (m) => socket.writable && socket.write(JSON.stringify(m) + '\n');
  socket.on('error', () => {});
  // Whoever connects says the key first, or is cut off.
  const slow = setTimeout(() => socket.destroy(), 3000);
  readline.createInterface({ input: socket }).on('line', async (line) => {
    let m;
    try { m = JSON.parse(line); } catch { return socket.destroy(); }
    if (!agent) {
      const given = Buffer.from(String(m.key)), wanted = Buffer.from(key);
      if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return socket.destroy();
      clearTimeout(slow);
      return void (agent = { by: whoIs(null) });
    }
    if (m.client) agent.by = whoIs(m.client);
    // It holds its edit until it's answered, so what was there is copied by then.
    if (m.edit) {
      if (['before', 'after'].includes(m.edit) && Array.isArray(m.files)) await onEdit(m.edit, m.files.filter((p) => typeof p === 'string'), agent.by).catch(console.error);
      return say({});
    }
    try {
      if (!Object.hasOwn(TOOLS, m.tool)) throw new Error('Paperview does not know that. It may need an update.');
      say({ id: m.id, value: await TOOLS[m.tool](m.args || {}, agent) });
    } catch (e) {
      say({ id: m.id, error: String(e?.message || e) });
    }
  });
  socket.on('close', () => clearTimeout(slow));
}

const sockets = new Set();
function listen() {
  if (server) return;
  const key = crypto.randomBytes(32).toString('hex'), pipe = `\\\\.\\pipe\\paperview-${crypto.randomBytes(12).toString('hex')}`;
  server = net.createServer((socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); take(socket, key); });
  server.on('error', () => stop());
  server.listen(pipe, () => write('link.json', { pipe, key, pid: process.pid }));
}
function stop() {
  server?.close();
  server = null;
  for (const s of sockets) s.destroy();
  fs.rmSync(path.join(dir(), 'link.json'), { force: true });
}

const settings = () => read('settings.json', {});
// What the user lets them do. open: open a file without asking. look: see what's open. list: mark what they changed.
const may = () => ({ open: true, look: true, list: true, ...settings().may });
async function allow(what, on) {
  if (!Object.hasOwn(may(), what)) return may();
  write('settings.json', { ...settings(), may: { ...may(), [what]: on } });
  if (what === 'list' && !on) await dropEdits();
  return may();
}
// Along with the copies.
async function dropEdits() {
  await edits.clear();
  tellEdits();
}
// setup: changes along with what connect.js writes, which a build of the same version can.
const own = () => ({ exe: process.execPath, version: app.getVersion(), setup: crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'connect.js'))).digest('hex').slice(0, 12) });
let connecting = null;
function connect() {
  return (connecting = connectAgents({ ...own(), resources: process.resourcesPath }, settings().places).then((places) => write('settings.json', { may: may(), on: true, places, ...own() })));
}
async function switchAgents(on) {
  if (on) {
    listen();
    await connect();
  } else {
    stop();
    write('settings.json', { ...settings(), on: false });
    // One still at it, which can take a while, would connect them again after this.
    await connecting?.catch(() => {});
    const { places = [] } = settings();
    write('settings.json', { may: may(), on: false });
    await Promise.all([dropEdits(), disconnectAgents(places)]);
  }
  return state();
}
const state = () => ({ on: Boolean(server), may: may(), places: (settings().places || []).map(({ agent, distro }) => ({ agent, where: distro ? `in ${distro}` : 'on Windows' })) });

// grantFile: lets the page read a file. pressed(): whether the user just clicked or pressed a key. ask(options): asks in
// a window of Windows. remove(path): deletes a file, as the user would. noteAs(path, bytes, time): for history.
function setupAgents(options) {
  given = options;
  comments = read('comments.json', []);
  edits = keepEdits(path.join(dir(), 'before'), { keyOf, noteAs: given.noteAs });
  if (settings().on) {
    listen();
    // Again when the plugin may differ, and once it's moved, as a portable copy can be.
    const was = settings(), now = own();
    if (Object.keys(now).some((k) => was[k] !== now[k])) connect();
  }
  app.on('will-quit', () => { stop(); fs.rmSync(path.join(dir(), 'before'), { recursive: true, force: true }); });
  const fromPage = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== win?.webContents) throw new Error('Only the main page can do this.');
    return fn(...args);
  });
  fromPage('agents-state', state);
  fromPage('agents-switch', (on) => (given.pressed() ? switchAgents(on === true) : state()));
  fromPage('agents-allow', (what, on) => (given.pressed() ? allow(what, on === true) : may()));
  fromPage('agent-answer', (id, value) => { answers.get(id)?.(value); answers.delete(id); });
  fromPage('comments-of', (p) => comments.filter((c) => samePath(c.path, p)));
  // Where a comment on lines belongs, once it's been shown.
  fromPage('comment-anchor', (id, anchor) => {
    const c = comments.find((x) => x.id === id);
    if (!c) return;
    c.anchor = anchor;
    write('comments.json', comments);
  });
  fromPage('comment-remove', (id) => { comments = comments.filter((c) => c.id !== id); keep(); });
  // A file as it was before the agent changed it.
  fromPage('edit-before', (p) => edits.contentBefore(p));
  fromPage('edit-seen', (p) => { edits.seen(p); tellEdits(); });
  // The user is done with it, and keeps it as it is.
  fromPage('edit-done', async (p) => { await edits.done(p); tellEdits(); });
  // Undoes what the agent did to a file, or does it again.
  fromPage('edit-swap', async (p) => {
    if (!given.pressed()) throw new Error('Nothing was changed.');
    try { await edits.swap(p, given); } finally { tellEdits(); }
  });
}

function attachAgents(parent) {
  win = parent;
  win.on('focus', () => { win.setOverlayIcon(null, ''); win.flashFrame(false); checkEdits(); });
  win.on('closed', () => (win = null));
  // A page that starts again knows of none.
  win.webContents.on('did-finish-load', tellEdits);
}

module.exports = { setupAgents, attachAgents };
