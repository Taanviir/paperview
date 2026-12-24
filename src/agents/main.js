// Agents that work with Paperview, main-process side: a pipe that takes them while the user has
// it switched on, the comments, and the reviews they ask for. An agent can show and ask. Nothing
// here changes a file. mcp.js is the other end of the pipe.
const { app, ipcMain, clipboard, nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const readline = require('readline');

const dir = () => path.join(app.getPath('userData'), 'agents');
const linkPath = () => path.join(dir(), 'link.json');
const read = (name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(dir(), name), 'utf8')); } catch { return fallback; } };
function write(name, value) {
  fs.mkdirSync(dir(), { recursive: true });
  const file = path.join(dir(), name);
  fs.writeFileSync(file + '.part', JSON.stringify(value));
  fs.renameSync(file + '.part', file);
}

const KNOWN = [[/claude/i, 'claude', 'Claude'], [/codex|openai/i, 'codex', 'Codex'], [/gemini/i, 'gemini', 'Gemini'], [/cursor/i, 'cursor', 'Cursor'], [/copilot/i, 'copilot', 'Copilot'], [/opencode/i, 'opencode', 'OpenCode']];
// Who an agent is, going by the name it gives. Only for showing: a program can say any name.
function whoIs(client) {
  const name = String(client?.title || client?.name || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 30) || 'Agent';
  const known = KNOWN.find(([re]) => re.test(String(client?.name || '')));
  return known ? { key: known[1], name: known[2] } : { key: '', name };
}

const MAX_COMMENTS = 2000, MAX_TEXT = 4000;
// Shorter than the minute some agents give an answer. The ones that say they'll take word of
// progress wait as long as the user does.
const PATIENCE = 50 * 1000;

let win = null, server = null, grant = null;
let comments = [];  // { id, path, by: { key, name } or null for the user, text, anchor, at, review }
const reviews = [];  // the first is the one that shows: { id, by, message, files, socket, answer, waiting }
let asked = 0;
const answers = new Map();

const tell = (channel, ...args) => win?.webContents.send(channel, ...args);
const fresh = () => crypto.randomUUID();
const keyOf = (p) => (/^\\\\wsl/i.test(p) ? p : p.toLowerCase());
const samePath = (a, b) => keyOf(a) === keyOf(b);

function keep() {
  comments = comments.slice(-MAX_COMMENTS);
  write('comments.json', comments);
  tell('agent-comments');
}
// The place an agent gives, checked. How it looks up there is up to the page.
const CELLS = /^[a-z]{1,3}[1-9]\d{0,6}(:[a-z]{1,3}[1-9]\d{0,6})?$/i;
function placeFrom({ line, end_line: endLine, words, page, cell, sheet, area }) {
  const place = {};
  if (Number.isInteger(line) && line > 0) Object.assign(place, { line, endLine: Math.max(line, endLine || line) });
  if (typeof words === 'string' && words.trim()) place.words = words.trim().slice(0, MAX_TEXT);
  if (Number.isInteger(page) && page > 0) place.page = page;
  if (cell) {
    const [, on, ref] = /^(?:'?(.+?)'?!)?([^!]*)$/.exec(String(cell).replaceAll('$', '')) || [];
    if (!CELLS.test(ref)) throw new Error(`${cell} is not a cell. Write it like B4 or B4:D9.`);
    place.cell = ref.toUpperCase();
    if (on) place.sheet = on;
  }
  if (typeof sheet === 'string' && sheet) place.sheet = sheet;
  if (area) {
    const [x, y, w, h] = [area.x, area.y, area.width, area.height].map((n) => Math.max(0, Math.min(100, Number(n) || 0)));
    place.area = { x, y, w: Math.min(w, 100 - x), h: Math.min(h, 100 - y) };
  }
  return Object.keys(place).length ? place : null;
}
// The page can tell when a comment's words aren't in the file it has open. Those are taken back,
// and the agent is told, so it can quote them right.
async function takeBackLost(made) {
  const { lost = [] } = await askPage({ check: made.map((c) => c.id) }).catch(() => ({}));
  if (!lost.length) return [];
  comments = comments.filter((c) => !lost.includes(c.id));
  keep();
  return made.filter((c) => lost.includes(c.id)).map((c) => ({ path: c.path, words: c.anchor.words || c.anchor.cell || c.anchor.sheet }));
}

function add(by, list, review = null) {
  const made = list.map(({ path: p, text, ...where }) => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('A comment has no text.');
    // Where it belongs is worked out by the page, which has the text.
    return { id: fresh(), path: p, by, text: text.trim().slice(0, MAX_TEXT), anchor: placeFrom(where), at: Date.now(), review };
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
  list.forEach(grant);
}

// In the taskbar, without taking the keyboard: a dot in the agent's colour.
const DOTS = { claude: [217, 119, 87], codex: [90, 111, 255], gemini: [49, 134, 255], copilot: [133, 52, 243] };
function calls(by) {
  if (!win || win.isFocused()) return;
  const [r, g, b] = DOTS[by.key] || [43, 95, 217], size = 32, pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = Math.max(0, Math.min(1, 14.5 - Math.hypot(x - 15.5, y - 15.5)));
    pixels.set([b * a, g * a, r * a, 255 * a].map(Math.round), (y * size + x) * 4);
  }
  win.setOverlayIcon(nativeImage.createFromBitmap(pixels, { width: size, height: size }), `${by.name} is asking`);
  win.flashFrame(true);
}

// ---------- reviews ----------

const showReview = () => {
  const [r] = reviews;
  tell('agent-review', r ? { id: r.id, by: r.by, message: r.message, files: r.files, more: reviews.length - 1 } : null);
};
function endReview(r, verdict, list = []) {
  const i = reviews.indexOf(r);
  if (i < 0) return;
  reviews.splice(i, 1);
  r.answer = { verdict, comments: list };
  if (r.waiting) r.waiting(r.answer);
  else r.agent.unread = r.answer;  // told when it asks again
  showReview();
}
// Resolves with the answer, or that there's none yet.
function waitFor(r, { patient, progress }) {
  return new Promise((resolve) => {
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
    const opened = await askPage({ show: p, place, comment: made[0]?.id, by: agent.by }, 20000);
    calls(agent.by);
    return { path: p, ...place, offered: !opened, lost: opened ? await takeBackLost(made) : [] };
  },
  async whats_open(_args, agent) {
    const seen = await askPage({ open: true, by: agent.by });
    return { ...seen, comments: comments.filter((c) => !c.by && seen.path && samePath(c.path, seen.path)).map(forAgent) };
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
    const r = { id: fresh(), by: agent.by, message: String(message || '').slice(0, 500), files: [...new Set(files)], agent };
    if (list?.length) add(agent.by, list, r.id);
    agent.unread = null;
    reviews.push(r);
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
const forAgent = ({ path: p, anchor, text }) => {
  const { line, endLine, quote, words, page, cell, sheet, area } = anchor || {};
  return { path: p, line, endLine, quote: quote || (words ? [words] : []), page, cell, sheet, area, text };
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
      return void (agent = { by: whoIs(null), unread: null });
    }
    if (m.cancel) return reviews.find((r) => r.agent === agent && r.call === m.cancel)?.stop?.();
    if (m.client) agent.by = whoIs(m.client);
    const patient = agent.by.key === 'claude';
    try {
      if (!Object.hasOwn(TOOLS, m.tool)) throw new Error('Paperview does not know that. It may need an update.');
      const work = TOOLS[m.tool](m.args || {}, agent, { patient, progress: (still) => say({ id: m.id, still }) });
      const r = reviews.find((x) => x.agent === agent);
      if (r) r.call = m.id;
      say({ id: m.id, value: await work });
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
  server.listen(pipe, () => write('link.json', { pipe, key }));
}
function stop() {
  server?.close();
  server = null;
  for (const s of sockets) s.destroy();
  fs.rmSync(linkPath(), { force: true });
}

const isOn = () => read('settings.json', {}).on === true;

// getWin: the window. grantFile: lets the page read a file's folder. log: takes what went wrong.
function setupAgents({ grantFile }) {
  grant = grantFile;
  comments = read('comments.json', []);
  if (!Array.isArray(comments)) comments = [];
  if (isOn()) listen();
  app.on('will-quit', stop);
  const fromPage = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== win?.webContents) throw new Error('Only the main page can do this.');
    return fn(...args);
  });
  fromPage('agents-state', () => ({ on: Boolean(server), command: command() }));
  fromPage('agents-switch', (on) => { write('settings.json', { on: on === true }); on === true ? listen() : stop(); });
  fromPage('agents-copy', () => clipboard.writeText(command()));
  fromPage('agent-answer', (id, value) => { answers.get(id)?.(value); answers.delete(id); });
  fromPage('comments-of', (p) => comments.filter((c) => samePath(c.path, p)));
  // The user's own, with where it belongs. From here on an agent's has it too, once it's been shown.
  fromPage('comment-add', (p, anchor, text) => {
    const [reviewed] = reviews;
    comments.push({ id: fresh(), path: String(p), by: null, text: String(text).trim().slice(0, MAX_TEXT), anchor, at: Date.now(), review: reviewed?.files.some((f) => samePath(f, p)) ? reviewed.id : null });
    keep();
  });
  fromPage('comment-anchor', (id, anchor) => {
    const c = comments.find((x) => x.id === id);
    if (!c) return;
    c.anchor = anchor;
    write('comments.json', comments);
  });
  fromPage('comment-remove', (id) => { comments = comments.filter((c) => c.id !== id); keep(); });
  fromPage('review-counts', () => {
    const [r] = reviews;
    const mine = r ? comments.filter((c) => !c.by && c.review === r.id) : [];
    return mine.map((c) => c.path);
  });
  fromPage('review-answer', (id, verdict) => {
    const r = reviews.find((x) => x.id === id);
    if (!r || !['good', 'back', 'closed'].includes(verdict)) return;
    const mine = comments.filter((c) => !c.by && c.review === id);
    endReview(r, verdict, verdict === 'closed' ? [] : mine.map(forAgent));
    // Answered, the review's comments are done with.
    if (verdict !== 'closed') { comments = comments.filter((c) => c.review !== id); keep(); }
  });
}

// What to run in a WSL terminal, for every project.
function command() {
  const here = path.join(process.resourcesPath, 'wsl', 'paperview');
  const drive = /^([a-z]):(.*)$/i.exec(here);
  const script = drive ? `/mnt/${drive[1].toLowerCase()}${drive[2].replaceAll('\\', '/')}` : here;
  return `claude mcp add --scope user paperview -- ${/[^\w./-]/.test(script) ? `'${script}'` : script} mcp`;
}

function attachAgents(parent) {
  win = parent;
  win.on('focus', () => { win.setOverlayIcon(null, ''); win.flashFrame(false); });
  win.on('closed', () => (win = null));
  // A page that starts again asks for what it needs then.
  win.webContents.on('did-finish-load', showReview);
}

module.exports = { setupAgents, attachAgents, whoIs };
