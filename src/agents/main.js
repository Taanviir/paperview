// Agents that work with Paperview, main-process side: a pipe that takes them while the user has
// it switched on, and the comments. An agent can show and point things out. Nothing
// here changes a file. mcp.js is the other end of the pipe.
const { app, ipcMain, nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const readline = require('readline');
const { connectAgents, disconnectAgents } = require('./connect.js');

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

let win = null, loaded = null, server = null, given = {};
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
    loaded.then(() => tell('agent-asks', id, what));
  });
}

function needFiles(list) {
  for (const p of list) {
    // On Windows, only looking at a file on a network share sends its server the user's sign-in.
    if (typeof p === 'string' && /^[\\/]{2}/.test(p) && !WSL.test(p) && !given.isOpened(p)) throw new Error('That file is on another computer. Ask the user to open its folder in Paperview first.');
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

// Not over what the user is reading, only while they're in another window, or if there was none.
function mustAsk({ started }) {
  if (win) return win.isFocused() && !started;
  given.openWindow();
  return false;
}

const TOOLS = {
  async show_file({ path: p, comment, ...where }, agent) {
    needFiles([p]);
    const place = placeFrom(where), made = comment ? add(agent.by, [{ path: p, text: comment, ...where }]) : [];
    const opened = await askPage({ show: p, place, comment: made[0]?.id, by: agent.by, ask: mustAsk(agent) }, 20000).catch((e) => { takeBack(made); throw e; });
    if (opened === 'failed') {
      takeBack(made);
      throw new Error('Paperview could not open this file. It may be damaged or need a password.');
    }
    calls(agent.by, !opened);
    return { path: p, ...place, offered: !opened, lost: opened ? await takeBackLost(made) : [] };
  },
  async whats_open(_args, agent) {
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
    const opened = await askPage({ show: all[0], files: all, message: String(message || '').slice(0, 500), by: agent.by, ask: mustAsk(agent) }, 20000).catch((e) => { takeBack(made); throw e; });
    if (opened === 'failed') throw new Error(`Paperview could not open ${all[0]}. It may be damaged or need a password.`);
    calls(agent.by, !opened);
    return { count: all.length, offered: !opened, lost: opened ? await takeBackLost(made) : [] };
  },
};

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
    try {
      if (!Object.hasOwn(TOOLS, m.tool)) throw new Error('Paperview does not know that. It may need an update.');
      say({ id: m.id, value: await TOOLS[m.tool](m.args || {}, { by: agent.by, started: m.started === true }) });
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
const own = () => ({ exe: process.execPath, version: app.getVersion(), setup: crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'connect.js'))).digest('hex').slice(0, 12) });
let connecting = null;
function connect() {
  return (connecting = connectAgents({ ...own(), resources: process.resourcesPath }, settings().places).then((places) => write('settings.json', { on: true, places, ...own() })));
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
    write('settings.json', { on: false });
    await disconnectAgents(places);
  }
  return state();
}
const state = () => ({ on: Boolean(server), places: (settings().places || []).map(({ agent, distro }) => ({ agent, where: distro ? `in ${distro}` : 'on Windows' })) });

// grantFile: lets the page read a file. pressed(): whether the user just clicked or pressed a key. openWindow(): where
// there's none, as only quick look runs.
function setupAgents(options) {
  given = options;
  comments = read('comments.json', []);
  fs.rmSync(path.join(dir(), 'before'), { recursive: true, force: true });  // copies 0.8.0 may have left
  if (settings().on) {
    listen();
    // Again when the plugin may differ, and once it's moved, as a portable copy can be.
    const was = settings(), now = own();
    if (Object.keys(now).some((k) => was[k] !== now[k])) connect();
  }
  app.on('will-quit', stop);
  const fromPage = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== win?.webContents) throw new Error('Only the main page can do this.');
    return fn(...args);
  });
  fromPage('agents-state', state);
  fromPage('agents-switch', (on) => (given.pressed() ? switchAgents(on === true) : state()));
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
}

function attachAgents(parent) {
  win = parent;
  loaded = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
  win.on('focus', () => { win.setOverlayIcon(null, ''); win.flashFrame(false); });
  win.on('closed', () => (win = null));
}

module.exports = { setupAgents, attachAgents };
