// What an agent starts ("paperview mcp"): it speaks the agent's protocol, and passes what's
// asked on to the Paperview that's open, through a pipe only this user's programs can use. It runs in Paperview's
// own exe, as plain Node.
const readline = require('readline');
const { protocol } = require('./protocol.js');
const { TOOLS, INSTRUCTIONS } = require('./tools.js');
const { toPaperview, toAgent } = require('./paths.js');
const { option, connect: open } = require('./link.js');

const place = { distro: option('distro'), cwd: option('cwd') || process.cwd() };
const OFF = 'Paperview is not taking agents. Ask the user to open Paperview and switch on Agents in its Settings (Ctrl+,).';

let link = null, asked = 0;
const waiting = new Map();
function connect() {
  return (link ||= open().then((socket) => {
    socket.on('close', () => {
      link = null;
      for (const { reject } of waiting.values()) reject(new Error('Paperview was closed.'));
      waiting.clear();
    });
    readline.createInterface({ input: socket }).on('line', (line) => {
      const { id, value, error, still } = JSON.parse(line);
      const w = waiting.get(id);
      if (still) return w?.progress(still);
      waiting.delete(id);
      error ? w?.reject(new Error(error)) : w?.resolve(value);
    });
    return socket;
  }, () => { link = null; throw new Error(OFF); }));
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
  request_review: (r) => ({
    good: 'The user says it looks good.', back: 'The user wants changes. Ask them which.', closed: 'The user closed the review without an answer. Ask them before going on.', none: 'There is no review to wait for.',
    waiting: 'The user has not answered yet. Call wait_for_review to go on waiting.',
  }[r.verdict]),
};
SAYS.wait_for_review = SAYS.request_review;

async function call(tool, args, { client, signal, progress }) {
  const socket = await connect();
  const id = ++asked;
  const value = await new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, progress });
    signal.addEventListener('abort', () => { waiting.delete(id); socket.write(JSON.stringify({ cancel: id }) + '\n'); reject(new Error('Cancelled.')); });
    socket.write(JSON.stringify({ id, tool, client, args: eachPath(args, (p) => toPaperview(p, place)) }) + '\n');
  });
  return SAYS[tool](eachPath(value, (p) => toAgent(p, place)));
}

const take = protocol({
  info: { name: 'paperview', title: 'Paperview', version: require('../../package.json').version },
  instructions: INSTRUCTIONS, tools: TOOLS, call,
  send: (message) => process.stdout.write(JSON.stringify(message) + '\n'),
});
readline.createInterface({ input: process.stdin }).on('line', take).on('close', () => process.exit(0));
