// What changed in a Git repository since its last commit, and how files were before. It only
// ever looks: nothing here writes to a repository. test/git.test.js checks it.
//
// Git runs programs a repository's own settings name, some of them even to say what changed.
// A repository can come from anywhere, so those are turned off, and nothing is downloaded.
const { existsSync } = require('fs');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { inWsl, toLinux, fromLinux, run, runInWsl } = require('./wsl.js');

const MAX_FILES = 2000;

// The folder with .git that dir is in, or null.
async function repoOf(dir) {
  for (let at = path.resolve(dir); ; at = path.dirname(at)) {
    if (await fs.stat(path.join(at, '.git')).catch(() => null)) return at;
    if (at === path.dirname(at)) return null;
  }
}

// Windows looks for a program in the current folder first, which here is the repository, so
// it's always started by its full path.
let windowsGit;
function findGit() {
  const env = process.env;
  const dirs = [...(env.PATH || '').split(';'), ...[env.ProgramFiles, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean).map((d) => path.join(d, 'Git', 'cmd'))];
  return (windowsGit ||= dirs.filter((d) => path.isAbsolute(d)).map((d) => path.join(d, 'git.exe')).find((p) => existsSync(p)));
}

function plainGit(args, options) {
  const file = process.platform === 'win32' ? findGit() : 'git';
  return file ? run(file, args, options) : Promise.reject(new Error('Git isn\'t installed on Windows.'));
}

const OFF = {
  'core.fsmonitor': 'false', 'core.hooksPath': '/dev/null',
  ...Object.fromEntries(['allow', 'ext.allow', 'file.allow', 'git.allow', 'ssh.allow', 'http.allow', 'https.allow'].map((k) => ['protocol.' + k, 'never'])),
};

// On Windows, only looking at a file on a network share sends its server the user's sign-in. A repository's
// settings can name files anywhere, so one that leads to a share is left alone, unless it's on that share itself.
const SHARE = /^(?::\(optional\))?[\\/]{2}[^\\/]+[\\/]+[^\\/]+/;
const shareOf = (p) => SHARE.exec(p)?.[0].replace(/^:\(optional\)/, '').replace(/[\\/]+/g, '/').toLowerCase();

// The paths in a repository's list of files, which can hold any, also ones that lead out of it.
function* listed(b, hash) {
  if (b.toString('latin1', 0, 4) !== 'DIRC') return;
  const version = b.readUInt32BE(4);
  let name = Buffer.alloc(0);
  for (let n = b.readUInt32BE(8), at = 12; n > 0; n--) {
    const from = at;
    at += 40 + hash;
    at += b.readUInt16BE(at) & 0x4000 ? 4 : 2;
    let cut = name.length;
    if (version === 4) {
      // Only what differs from the end of the one before.
      let c = b[at++], less = c & 127;
      while (c & 128) { c = b[at++]; less = ((less + 1) << 7) + (c & 127); }
      cut -= less;
    } else cut = 0;
    const end = b.indexOf(0, at);
    if (end < 0 || cut < 0) return;
    name = Buffer.concat([name.subarray(0, cut), b.subarray(at, end)]);
    yield name.toString();
    at = version === 4 ? end + 1 : from + ((end - from + 8) & ~7);
  }
}

const MOST_FOLDERS = 60000;
// Resolves with true if it does, false if not, and 'unknown' if there are too many folders to say.
async function leadsToShare(root) {
  const own = shareOf(root), seen = new Set();
  const read = (p) => fs.readFile(p, 'utf8').catch(() => '');
  const away = (p) => Boolean(shareOf(p)) && shareOf(p) !== own;
  // Each of these follows a path only once it's known to stay here.
  const once = (p) => !seen.has(p) && seen.add(p);
  async function config(file) {
    if (!once(file) || !await read(file)) return false;
    // Not from inside the repository, whose settings Git would read.
    const all = (await plainGit(['config', '--file', file, '--no-includes', '--list', '-z'], { cwd: path.parse(root).root })).toString().split('\0');
    for (const line of all) {
      const [, key, value] = /^([^\n]*)\n([^]*)$/.exec(line) || [];
      if (!value || /^(remote|url|submodule|branch)\./.test(key)) continue;  // only for what goes online
      if (away(value)) return true;
      if (!/^include(if\..*)?\.path$/s.test(key)) continue;
      const to = value.replace(/^:\(optional\)/, '').replace(/^~(?=[\\/])/, os.homedir());
      if (await config(path.resolve(path.dirname(file), to))) return true;
    }
    return false;
  }
  async function objects(dir) {
    if (!once(dir)) return false;
    for (const line of (await read(path.join(dir, 'info', 'alternates'))).split(/\r?\n/).filter(Boolean)) {
      if (line[0] === '"' || away(line) || await objects(path.resolve(dir, line))) return true;
    }
    return false;
  }
  const top = path.join(root, '.git');
  const link = /^gitdir: (.*)/.exec(await read(top))?.[1].trim();  // a worktree's is a file
  if (link && away(link)) return true;
  const mine = link ? path.resolve(root, link) : top, common = (await read(path.join(mine, 'commondir'))).trim();
  if (common && away(common)) return true;
  const dir = path.resolve(mine, common);
  if (await config(path.join(mine, 'config.worktree')) || await config(path.join(dir, 'config')) || await objects(path.join(dir, 'objects'))) return true;
  const hash = /objectformat\s*=\s*"?sha256/i.test(await read(path.join(dir, 'config'))) ? 32 : 20;
  for (const name of await fs.readdir(mine).catch(() => [])) {
    if (!/^(index|sharedindex\..+)$/i.test(name)) continue;
    try {
      for (const p of listed(await fs.readFile(path.join(mine, name)), hash)) if (away(p)) return true;
    } catch (e) { if (!(e instanceof RangeError)) throw e; }  // cut short, which Git won't read either
  }
  // Git looks into a repository inside this one too, to see that it's one.
  let folders = [root], count = 0;
  while (folders.length) {
    if ((count += folders.length) > MOST_FOLDERS) return 'unknown';
    const next = [];
    for (let i = 0; i < folders.length; i += 32) {
      const found = await Promise.all(folders.slice(i, i + 32).map(async (at) => {
        for (const e of await fs.readdir(at, { withFileTypes: true }).catch(() => [])) {
          if (e.name.toLowerCase() !== '.git') { if (e.isDirectory()) next.push(path.join(at, e.name)); continue; }
          if (at === root) continue;
          const to = e.isDirectory() ? '' : /^gitdir: (.*)/.exec(await read(path.join(at, e.name)))?.[1].trim() || '';
          if (away(to) || away((await read(path.join(path.resolve(at, to || e.name), 'commondir'))).trim())) return true;
        }
        return false;
      }));
      if (found.includes(true)) return true;
    }
    folders = next;
  }
  return false;
}

// Runs Git in a repository: the one inside WSL for a folder there, else the one on Windows.
const leads = new Map();  // folder -> whether it leads to a share, as last found
async function git(root, args, settings = {}, input) {
  const set = Object.entries({ ...OFF, ...settings });
  // As variables, since a setting's name can hold anything.
  const vars = {
    GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: String(set.length),
    ...Object.fromEntries(set.flatMap(([k, v], i) => [['GIT_CONFIG_KEY_' + i, k], ['GIT_CONFIG_VALUE_' + i, v]])),
  };
  const where = inWsl(root);
  if (where) return runInWsl(where, 'git', args, { vars, input });
  if (process.platform === 'win32') {
    if (!leads.has(root)) leads.set(root, leadsToShare(root));
    if (await leads.get(root) === true) throw new Error('This repository leads to another computer.');
  }
  return plainGit(args, { vars, cwd: root, input });
}

// The filters the repository itself sets up. With an empty command Git skips them. Those in
// the user's own settings, such as Git LFS, are theirs to trust.
async function ownFilters(root) {
  const parts = (await git(root, ['config', '--list', '--show-scope', '--name-only', '-z'])).toString().split('\0');
  const off = {};
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [, driver] = (parts[i] === 'local' || parts[i] === 'worktree') && /^filter\.([^]*)\.[^.]+$/.exec(parts[i + 1]) || [];
    if (driver !== undefined) Object.assign(off, { [`filter.${driver}.clean`]: '', [`filter.${driver}.process`]: '', [`filter.${driver}.required`]: 'false' });
  }
  return off;
}

// "git status --porcelain=v2 --branch -z", read into { branch, head, files }. files: path below
// the root -> { kind: 'new', 'edited' or 'deleted', letter: as Git and editors mark it, before:
// the object holding it as it was }.
function readStatus(text) {
  const parts = text.split('\0');
  const out = { branch: '', head: '', files: new Map() };
  for (let i = 0; i < parts.length; i++) {
    const line = parts[i];
    const type = line[0];
    if (line.startsWith('# branch.oid ')) out.head = line.slice(13);
    else if (line.startsWith('# branch.head ')) out.branch = line.slice(14);
    if (type === '2') i++;  // the name it had before
    if (type === '?') {
      const name = line.slice(2);
      const was = out.files.get(name);  // taken out of Git, but still there
      out.files.set(name, was ? { ...was, kind: 'edited', letter: 'M' } : { kind: 'new', letter: 'U' });
      continue;
    }
    const skip = { 1: 8, 2: 9, u: 10 }[type];
    if (!skip) continue;
    const fields = line.split(' ');
    const name = fields.slice(skip).join(' ');
    const [, state, sub] = fields;
    if (sub[0] === 'S') continue;  // a repository inside this one
    const before = fields[type === 'u' ? 8 : 6];
    const isNew = /^0+$/.test(before);
    // Taken out by one side of a merge, it can still be there.
    const gone = type === 'u' ? fields[6] === '000000' : state[1] === 'D' || (state[0] === 'D' && state[1] === '.');
    if (isNew && gone) continue;
    const letter = type === 'u' ? '!' : gone ? 'D' : isNew ? 'A' : type === '2' ? 'R' : 'M';
    out.files.set(name, isNew ? { kind: 'new', letter } : { kind: gone ? 'deleted' : 'edited', letter, before });
  }
  return out;
}

async function changesIn(root) {
  leads.delete(root);
  const filters = await ownFilters(root);
  // Without looking for new files, Git goes into no folder that isn't in its list.
  const all = await leads.get(root) !== 'unknown';
  const status = await git(root, ['status', '--porcelain=v2', '--branch', '-z', `--untracked-files=${all ? 'all' : 'no'}`, '--ignore-submodules=all'], filters);
  const { branch, head, files } = readStatus(status.toString());
  const list = [...files].filter(([name]) => path.sep === '/' || !name.includes('\\'))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, change]) => ({ path: path.join(root, inWsl(root) ? fromLinux(name) : name), ...change }));
  return { branch: branch === '(detached)' ? '' : branch, head, files: list.slice(0, MAX_FILES) };
}

const contentOf = (root, id) => (/^[0-9a-f]{40,64}$/.test(id) ? git(root, ['cat-file', 'blob', id]) : Promise.reject(new Error('Not an object.')));

module.exports = { leadsToShare, repoOf, changesIn, contentOf };
