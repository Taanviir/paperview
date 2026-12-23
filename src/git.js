// What changed in a Git repository since its last commit, and how files were before. It only
// ever looks: nothing here writes to a repository. test/git.test.js checks it.
//
// Git runs programs a repository's own settings name, some of them even to say what changed.
// A repository can come from anywhere, so those are turned off, and nothing is downloaded.
const { execFile } = require('child_process');
const { existsSync } = require('fs');
const fs = require('fs/promises');
const path = require('path');

const WSL = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(\\.*)?$/i;
const MAX_FILES = 2000;
const MAX_BYTES = 64 * 1024 * 1024;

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
  const dirs = [...(env.PATH || env.Path || '').split(';'), ...[env.ProgramFiles, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean).map((d) => path.join(d, 'Git', 'cmd'))];
  return (windowsGit ||= dirs.filter((d) => path.isAbsolute(d)).map((d) => path.join(d, 'git.exe')).find((p) => existsSync(p)));
}

const OFF = {
  'core.fsmonitor': 'false', 'core.hooksPath': '/dev/null',
  ...Object.fromEntries(['allow', 'ext.allow', 'file.allow', 'git.allow', 'ssh.allow', 'http.allow', 'https.allow'].map((k) => ['protocol.' + k, 'never'])),
};

// Runs Git in a repository: the one inside WSL for a folder there, else the one on Windows.
function git(root, args, settings = {}) {
  const set = Object.entries({ ...OFF, ...settings });
  // As variables, since a setting's name can hold anything.
  const vars = {
    GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: String(set.length),
    ...Object.fromEntries(set.flatMap(([k, v], i) => [['GIT_CONFIG_KEY_' + i, k], ['GIT_CONFIG_VALUE_' + i, v]])),
  };
  const options = { env: { ...process.env, ...vars }, encoding: 'buffer', maxBuffer: MAX_BYTES, timeout: 20000, windowsHide: true };
  let file = 'git';
  const wsl = process.platform === 'win32' && WSL.exec(root);
  if (wsl) {
    file = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe');
    args = ['-d', wsl[1], '--cd', (wsl[2] || '\\').replaceAll('\\', '/'), '-e', 'git', ...args];
    options.env.WSLENV = [process.env.WSLENV, ...Object.keys(vars).map((k) => k + '/u')].filter(Boolean).join(':');
  } else {
    if (process.platform === 'win32' && !(file = findGit())) return Promise.reject(new Error('Git isn\'t installed on Windows.'));
    options.cwd = root;
  }
  return new Promise((resolve, reject) => execFile(file, args, options, (e, out) => (e ? reject(e) : resolve(out))));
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
    const gone = state[1] === 'D' || (state[0] === 'D' && state[1] === '.');
    if (isNew && gone) continue;
    const letter = type === 'u' ? '!' : gone ? 'D' : isNew ? 'A' : type === '2' ? 'R' : 'M';
    out.files.set(name, isNew ? { kind: 'new', letter } : { kind: gone ? 'deleted' : 'edited', letter, before });
  }
  return out;
}

async function changesIn(root) {
  const status = await git(root, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all', '--ignore-submodules=all'], await ownFilters(root));
  const { branch, head, files } = readStatus(status.toString());
  const list = [...files].filter(([name]) => path.sep === '/' || !name.includes('\\'))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, change]) => ({ path: path.join(root, ...name.split('/')), ...change }));
  return { root, branch: branch === '(detached)' ? '' : branch, head, files: list.slice(0, MAX_FILES) };
}

const contentOf = (root, id) => (/^[0-9a-f]{40,64}$/.test(id) ? git(root, ['cat-file', 'blob', id]) : Promise.reject(new Error('Not an object.')));

module.exports = { repoOf, changesIn, contentOf, readStatus };
