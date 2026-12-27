// Agents that work with Paperview, main-process side: a pipe that takes them while the user has
// it switched on, the comments, and the reviews they ask for. An agent can show and ask. Nothing
// here changes a file. mcp.js is the other end of the pipe.
const { app, ipcMain, nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const readline = require('readline');
const { connectAgents, disconnectAgents } = require('./connect.js');
const { keepTurns } = require('./turns.js');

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
// Shorter than the minute some agents give an answer. Claude Code takes word of
// progress, so it waits as long as the user does.
const PATIENCE = 50 * 1000;

let win = null, server = null, turns = null, given = {};
let comments = [];  // { id, path, by: { key, name }, text, anchor, review }
// The first is the one that shows: { id, by, message, files, agent, waiting }, or what an agent
// changed while it worked: { id, by, message, files, changes, seen }.
const reviews = [];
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
  const { lost = [] } = await askPage({ check: made.map((c) => c.id) }).catch(() => ({}));
  const gone = made.filter((c) => lost.includes(c.id));
  takeBack(gone);
  return gone.map(({ anchor: { words, until, cell, sheet, page, line } }) => (words ? { words: [words, until].filter(Boolean).join(' … ') } : { place: cell || sheet || (page ? `page ${page}` : `line ${line}`) }));
}

function add(by, list, review = null) {
  const made = list.map(({ path: p, text, ...where }) => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('A comment has no text.');
    // Where it belongs is worked out by the page, which has the text.
    return { id: crypto.randomUUID(), path: p, by, text: text.trim().slice(0, MAX_TEXT), anchor: placeFrom(where), review };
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

// ---------- reviews ----------

const showReview = () => {
  const [r] = reviews;
  tell('agent-review', r ? { id: r.id, by: r.by, message: r.message, files: r.files, changes: r.changes?.files, more: reviews.length - 1 } : null);
};
function endReview(r, verdict) {
  const i = reviews.indexOf(r);
  if (i < 0) return;
  reviews.splice(i, 1);
  if (r.changes) {
    r.changes.turn.seen = true;
    turns.letGo(r.changes);
  } else if (r.waiting) r.waiting({ verdict });
  else r.agent.unread = { verdict };  // told when it asks again
  showReview();
}
// Resolves with the answer, or that there's none yet.
function waitFor(r, { id, patient, progress }) {
  return new Promise((resolve) => {
    r.call = id;
    let beat;
    const done = (value) => { clearInterval(beat); r.waiting = null; resolve(value); };
    r.waiting?.({ verdict: 'waiting' });
    r.waiting = done;
    beat = setInterval(() => (patient ? progress('Waiting for the user to review') : done({ verdict: 'waiting' })), patient ? 20000 : PATIENCE);
    r.stop = () => { clearInterval(beat); r.waiting = null; };
  });
}

const TOOLS = {
  async show_file({ path: p, comment, ...where }, agent) {
    needFiles([p]);
    const place = placeFrom(where), made = comment ? add(agent.by, [{ path: p, text: comment, ...where }]) : [];
    const opened = await askPage({ show: p, place, comment: made[0]?.id, by: agent.by }, 20000).catch((e) => { takeBack(made); throw e; });
    if (opened === 'failed') {
      takeBack(made);
      throw new Error('Paperview could not open this file. It may be damaged or need a password.');
    }
    calls(agent.by);
    return { path: p, ...place, offered: !opened, lost: opened ? await takeBackLost(made) : [] };
  },
  async whats_open(_args, agent) {
    return askPage({ open: true, by: agent.by });
  },
  async comment({ comments: list }, agent) {
    if (!Array.isArray(list) || !list.length) throw new Error('There are no comments.');
    needFiles([...new Set(list.map((c) => c.path))]);
    const lost = await takeBackLost(add(agent.by, list));
    calls(agent.by);
    return { count: list.length - lost.length, lost };
  },
  async request_review({ message, files, comments: list }, agent, how) {
    if (!Array.isArray(files) || !files.length) throw new Error('There are no files to review.');
    const mine = reviews.find((r) => r.agent === agent);
    if (mine) throw new Error('The user has not answered your last review yet. Call wait_for_review.');
    needFiles([...new Set([...files, ...(list || []).map((c) => c.path)])]);
    const r = { id: crypto.randomUUID(), by: agent.by, message: String(message || '').slice(0, 500), files: [...new Set(files)], agent };
    if (list?.length) add(agent.by, list, r.id);
    agent.unread = null;
    // Changes nobody has looked at yet can wait, and the agent can't.
    const at = reviews.findIndex((x) => x.changes && !x.seen);
    reviews.splice(at < 0 ? reviews.length : at, 0, r);
    showReview();
    calls(agent.by);
    return waitFor(r, how);
  },
  async wait_for_review(_args, agent, how) {
    const r = reviews.find((x) => x.agent === agent);
    if (r) return waitFor(r, how);
    const { unread } = agent;
    agent.unread = null;
    return unread || { verdict: 'none' };
  },
};

// ---------- what changed while an agent worked ----------

const DID = { edited: 'changed', new: 'made', deleted: 'deleted' };
async function onTurn({ turn: when, session, dir: folder }, by) {
  if (typeof session !== 'string' || typeof folder !== 'string') return;
  if (when === 'start') return turns.start(session, folder);
  const changes = await turns.stop(session);
  if (!changes || !server) return;
  const { files, turn } = changes;
  // It has the ones from before in it, if they're still waiting to be looked at.
  const i = reviews.findIndex((r) => r.changes?.turn === turn && !r.seen);
  if (i >= 0) turns.letGo(reviews.splice(i, 1)[0].changes);
  if (!files.length) return i >= 0 && showReview();
  given.grantFile(files.map((f) => f.path));
  for (const f of files) turns.contentBefore(changes, f.path)?.then((bytes) => given.noteAs(f.path, bytes, changes.before.get(f.path).time));
  const did = DID[files.every((f) => f.kind === files[0].kind) ? files[0].kind : 'edited'];
  reviews.push({ id: crypto.randomUUID(), by, message: `${did} ${files.length === 1 ? path.basename(files[0].path) : `${files.length} files`}.`, files: files.map((f) => f.path), changes });
  showReview();
  calls(by, false);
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
      return void (agent = { by: whoIs(null), unread: null });
    }
    if (m.cancel) return reviews.find((r) => r.agent === agent && r.call === m.cancel)?.stop?.();
    if (m.client) agent.by = whoIs(m.client);
    if (m.turn) {
      say({});
      return onTurn(m, agent.by);
    }
    const patient = agent.by.key === 'claude';
    try {
      if (!Object.hasOwn(TOOLS, m.tool)) throw new Error('Paperview does not know that. It may need an update.');
      say({ id: m.id, value: await TOOLS[m.tool](m.args || {}, agent, { id: m.id, patient, progress: (still) => say({ id: m.id, still }) }) });
    } catch (e) {
      say({ id: m.id, error: String(e?.message || e) });
    }
  });
  // An agent that's gone has no use for an answer.
  socket.on('close', () => {
    clearTimeout(slow);
    for (const r of reviews.filter((x) => x.agent === agent)) { r.stop?.(); endReview(r, 'closed'); }
  });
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
const own = () => ({ exe: process.execPath, version: app.getVersion() });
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
    for (const r of reviews.filter((x) => x.changes)) endReview(r, 'closed');
    write('settings.json', { ...settings(), on: false });
    // One still at it, which can take a while, would connect them again after this.
    await connecting?.catch(() => {});
    const { places = [] } = settings();
    write('settings.json', { on: false });
    await Promise.all([turns.clear(), disconnectAgents(places)]);
  }
  return state();
}
const state = () => ({ on: Boolean(server), places: (settings().places || []).map(({ agent, distro }) => ({ agent, where: distro ? `in ${distro}` : 'on Windows' })) });

// grantFile: lets the page read a file. pressed(): whether the user just clicked or pressed a key. ask(options): asks in
// a window of Windows. remove(path): deletes a file, as the user would. noteAs(path, bytes, time): for history.
function setupAgents(options) {
  given = options;
  comments = read('comments.json', []);
  turns = keepTurns(path.join(dir(), 'before'));
  if (settings().on) {
    listen();
    // Again for each new version, whose plugin may differ, and once it's moved, as a portable copy can be.
    const was = settings(), now = own();
    if (was.version !== now.version || was.exe !== now.exe) connect();
  }
  app.on('will-quit', () => { stop(); fs.rmSync(path.join(dir(), 'before'), { recursive: true, force: true }); });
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
  fromPage('review-seen', (id) => {
    const r = reviews.find((x) => x.id === id);
    if (r?.changes) r.seen = r.changes.turn.seen = true;
  });
  // A file as it was before the agent changed it.
  fromPage('review-before', (id, p) => { const { changes } = reviews.find((x) => x.id === id) || {}; return changes ? turns.contentBefore(changes, p) : null; });
  // Undoes what the agent did to these files, or does it again: [{ path, undone, error }].
  fromPage('review-undo', async (id, paths) => {
    const { changes } = reviews.find((x) => x.id === id) || {};
    if (!changes || !given.pressed()) throw new Error('Nothing was changed.');
    const out = [];
    for (const p of paths) {
      const error = await turns.swap(changes, p, given).then(() => '', (e) => e.message);
      out.push({ path: p, undone: Boolean(changes.files.find((f) => f.path === p)?.undone), error });
    }
    return out;
  });
  fromPage('review-answer', (id, verdict) => {
    const r = reviews.find((x) => x.id === id);
    if (!r || !['good', 'back', 'closed'].includes(verdict)) return;
    if (verdict === 'good') turns.accept(r.files);
    endReview(r, verdict);
    // Answered, the review's comments are done with.
    if (verdict !== 'closed') { comments = comments.filter((c) => c.review !== id); keep(); }
  });
}

function attachAgents(parent) {
  win = parent;
  win.on('focus', () => { win.setOverlayIcon(null, ''); win.flashFrame(false); });
  win.on('closed', () => (win = null));
  // A page that starts again asks for what it needs then.
  win.webContents.on('did-finish-load', showReview);
}

module.exports = { setupAgents, attachAgents };
