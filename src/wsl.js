// Running programs inside WSL. Windows reads files there through a slow bridge, so what Linux
// can answer about many files at once is asked there.
const { execFile } = require('child_process');
const path = require('path');

const WSL = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(\\.*)?$/i;

// The distribution a folder is in and its path there, or null for a folder anywhere else.
function inWsl(dir) {
  const m = process.platform === 'win32' && WSL.exec(dir);
  return m ? { distro: m[1], path: (m[2] || '\\').replaceAll('\\', '/') } : null;
}

// Resolves with what the program prints, as bytes. options: as execFile's, and vars: variables to
// give it, input: what it reads.
function run(file, args, { vars = {}, input, ...options } = {}) {
  const all = { env: { ...process.env, ...vars }, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, timeout: 20000, windowsHide: true, ...options };
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, all, (e, out) => (e ? reject(e) : resolve(out)));
    if (input !== undefined) child.stdin.on('error', () => {}).end(input);
  });
}

// The same for a program inside WSL, in the folder `where` from inWsl. No shell reads the arguments.
function runInWsl(where, program, args, { vars = {}, ...options } = {}) {
  const pass = [process.env.WSLENV, ...Object.keys(vars).map((k) => k + '/u')].filter(Boolean).join(':');
  const wsl = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe');
  return run(wsl, ['-d', where.distro, '--cd', where.path, '-e', program, ...args], { ...options, vars: { ...vars, WSLENV: pass } });
}

// When each file under a WSL folder was last changed: Windows path -> ms. Folders skipped here
// are those walk.js skips.
async function timesInWsl(dir) {
  const where = inWsl(dir);
  const skip = ['.*', '$*', 'node_modules'].flatMap((name, i) => [...(i ? ['-o'] : []), '-name', name]);
  const out = await runInWsl(where, 'find', ['.', '-mindepth', '1', '-type', 'd', '(', ...skip, ')', '-prune', '-o', '-type', 'f', '-printf', '%T@ %P\\0'], { maxBuffer: 512 * 1024 * 1024 });
  return new Map(out.toString().split('\0').slice(0, -1).map((line) => {
    const at = line.indexOf(' ');
    return [path.join(dir, ...line.slice(at + 1).split('/')), Number(line.slice(0, at)) * 1000];
  }));
}

// The path inside WSL of a file there. Letters Windows can't have in a name, such as ":", come
// from the bridge as others.
const pathInWsl = (p) => inWsl(p)?.path.replace(/[\uf001-\uf07f]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xf000));

// Prints the files that hold $1. A small Linux may have a grep without these options, which the
// first line finds out. UTF-16 files, which start with two bytes no other text has, always count.
const GREP = `printf x | grep -laZiF -D skip -e x >/dev/null || exit 9
export LC_ALL=C
xargs -0 grep -laZiF -D skip -e "$1" -e "$(printf '\\377\\376')" --
[ $? -le 123 ]  # 123: some file didn't hold it`;

// Which of these files, all in one distribution, hold the text, ignoring case. Linux looks,
// so nothing but the answer crosses the bridge. Throws where it can't say.
async function holdingInWsl(files, text) {
  // Bytes are compared, and only A to Z in either case.
  if (/[^\0-\x7f]/.test(text.replace(/[^\0-\x7f]/gu, (c) => (c.toLowerCase() === c.toUpperCase() ? '' : c)))) throw new Error('letters with two cases');
  const byPath = new Map(files.map((f) => [pathInWsl(f), f]));
  const where = { distro: inWsl(files[0]).distro, path: '/' };
  // In a few parts at once.
  const all = [...byPath.keys()], each = Math.max(500, Math.ceil(all.length / 4));
  const parts = Array.from({ length: Math.ceil(all.length / each) }, (_, i) => all.slice(i * each, (i + 1) * each));
  const out = await Promise.all(parts.map((part) => runInWsl(where, 'sh', ['-c', GREP, 'sh', text], { input: part.join('\0') + '\0' })));
  return new Set(out.flatMap((o) => o.toString().split('\0')).map((p) => byPath.get(p)).filter(Boolean));
}

module.exports = { inWsl, run, runInWsl, timesInWsl, holdingInWsl };
