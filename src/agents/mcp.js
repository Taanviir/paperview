// What an agent starts ("paperview mcp"): it speaks the agent's protocol, and passes what's
// asked on to the Paperview that's open, through a pipe only this user's programs can use. It runs in Paperview's
// own exe, as plain Node.
const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');
const { protocol } = require('./protocol.js');
const { TOOLS, INSTRUCTIONS } = require('./tools.js');
const { toPaperview, toAgent } = require('./paths.js');
const { option, connect, startAndConnect } = require('./link.js');

const place = { distro: option('distro'), cwd: option('cwd') || process.cwd() };
const WHY = {
  off: 'Agents are switched off in Paperview. Ask the user to switch on Agents in its Settings (Ctrl+,).',
  closed: 'Paperview is closed. show_file and show_files open it.',
  stuck: 'Paperview is open but does not answer. Ask the user to close it and open it again.',
};
const SHOWS = ['show_file', 'show_files'];

function start() {
  const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env, exe = path.normalize(process.execPath);
  spawn(exe, [], { cwd: path.dirname(exe), env, detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

let link = null, asked = 0;  // link: a promise of the socket, which every request shares
const waiting = new Map();
const share = (connecting) => (link ||= connecting().then((socket) => {
  socket.on('close', () => {
    link = null;
    for (const { reject } of waiting.values()) reject(new Error('Paperview was closed.'));
    waiting.clear();
  });
  readline.createInterface({ input: socket }).on('line', (line) => {
    const { id, value, error } = JSON.parse(line);
    const w = waiting.get(id);
    waiting.delete(id);
    error ? w?.reject(new Error(error)) : w?.resolve(value);
  });
  return socket;
}, (e) => { link = null; throw e; }));

// started: whether it was closed, so that nobody is reading in it.
async function reach(tool) {
  try {
    return { socket: await share(connect), started: false };
  } catch (e) {
    if (e.why !== 'closed' || !SHOWS.includes(tool)) throw new Error(WHY[e.why]);
  }
  try {
    return { socket: await share(() => startAndConnect(start)), started: true };
  } catch (e) { throw new Error(e.why === 'closed' ? 'Paperview was closed, and did not open.' : WHY[e.why]); }
}

// Every path in what's asked and answered, in the way of whoever reads it.
const eachPath = (value, change) => (Array.isArray(value) ? value.map((v) => eachPath(v, change))
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k,
    k === 'path' && typeof v === 'string' ? change(v) : k === 'files' && Array.isArray(v) ? v.map((f) => (typeof f === 'string' ? change(f) : eachPath(f, change))) : eachPath(v, change)]))
    : value);

const lines = (c) => (c.line ? `:${c.line}${c.endLine > c.line ? '-' + c.endLine : ''}` : '')
  + (c.cell ? ` ${c.sheet ? c.sheet + '!' : ''}${c.cell}` : '')
  + (c.page ? `, page ${c.page}` : '')
  + (c.area ? `, area x ${Math.round(c.area.x)}% y ${Math.round(c.area.y)}% width ${Math.round(c.area.w)}% height ${Math.round(c.area.h)}%` : '');
const lost = (r) => (r.lost?.length ? ` Not added, because it isn't in the file: ${r.lost.map((l) => (l.words ? `"${l.words}"` : l.place)).join(', ')}.${r.lost.some((l) => l.words) ? ' Quote the words exactly as they are in the file, and comment again.' : ''}` : '');
// What Paperview answered, as text for the agent.
const SAYS = {
  show_file: (r) => (r.offered ? 'Paperview offers the file to the user instead of opening it over what they are doing. They open it when they like.' : `Paperview shows ${r.path}${lines(r)}.`) + lost(r),
  comment: (r) => (r.count ? `${r.count === 1 ? 'The comment is' : `${r.count} comments are`} in Paperview.` : '') + lost(r),
  whats_open: (r) => (!r.path ? (r.folder ? `The user is browsing the folder ${r.folder.path}. No file is open.` : 'No file is open.') : [
    `Open: ${r.path}`,
    r.from && `Lines in view: ${r.from}-${r.to}`,
    r.page && `Page in view: ${r.page} of ${r.pages}`,
    r.sheet && `Sheet in view: ${r.sheet}`,
    r.selected && `Selected${lines(r.selected)}${r.selected.cut ? ' (the start of it)' : ''}, from the file:\n"""\n${r.selected.text}\n"""`,
  ].filter(Boolean).join('\n')),
  show_files: (r) => (r.offered ? 'Paperview offers the files to the user instead of opening them over what they are doing.' : `Paperview shows ${r.count === 1 ? 'the file' : `the ${r.count} files`}.`) + ' The user answers in the chat.' + lost(r),
};

async function call(tool, args, { client, signal }) {
  const { socket, started } = await reach(tool);
  const id = ++asked;
  const value = await new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    signal.addEventListener('abort', () => { waiting.delete(id); reject(new Error('Cancelled.')); });
    socket.write(JSON.stringify({ id, tool, client, started, args: eachPath(args, (p) => toPaperview(p, place)) }) + '\n');
  });
  return SAYS[tool](eachPath(value, (p) => toAgent(p, place)));
}

const take = protocol({
  info: { name: 'paperview', title: 'Paperview', version: require('../../package.json').version },
  instructions: INSTRUCTIONS, tools: TOOLS, call,
  send: (message) => process.stdout.write(JSON.stringify(message) + '\n'),
});
readline.createInterface({ input: process.stdin }).on('line', take).on('close', () => process.exit(0));
