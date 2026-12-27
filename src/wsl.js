// Running programs inside WSL. Windows reads files there through a slow bridge, so what Linux
// can answer about many files at once is asked there.
const { execFile } = require('child_process');
const path = require('path');

// Windows looks for a program in the current folder first, which can be a document's, so its own
// are started by their full path.
const system = (name) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', name);

const WSL = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(\\.*)?$/i;

// Letters Windows can't have in a name, such as ":", come from the bridge as others. None is a "/", which no name has.
const toLinux = (p) => p.replaceAll('\\', '/').replace(/[\uf001-\uf02e\uf030-\uf07f]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xf000));
const fromLinux = (p) => p.replace(/[\u0001-\u001f"*:<>?|\\]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xf000)).replaceAll('/', '\\');

// The distribution a folder is in and its path there, or null for a folder anywhere else.
function inWsl(dir) {
  const m = process.platform === 'win32' && WSL.exec(dir);
  return m ? { distro: m[1], path: toLinux(m[2] || '\\') } : null;
}

// Resolves with what the program prints, as bytes. options: as execFile's, and vars: variables to
// give it, input: what it reads.
function run(file, args, { vars = {}, input, ...options } = {}) {
  const all = { env: { ...process.env, ...vars }, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, timeout: 20000, windowsHide: true, ...options };
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, all, (e, out) => (e ? reject(Object.assign(e, { out })) : resolve(out)));
    if (input !== undefined) child.stdin.on('error', () => {}).end(input);
  });
}

// The same for a program inside WSL, in the folder `where` from inWsl. No shell reads the arguments.
function runInWsl(where, program, args, { vars = {}, ...options } = {}) {
  const pass = [process.env.WSLENV, ...Object.keys(vars).map((k) => k + '/u')].filter(Boolean).join(':');
  return run(system('wsl.exe'), ['-d', where.distro, '--cd', where.path, '-e', program, ...args], { ...options, vars: { ...vars, WSLENV: pass } });
}

// The distributions there are, from the registry, so none has to start just to be listed and wsl.exe doesn't
// offer to install one. The default one comes first; Docker Desktop's own ones are left out.
async function wslDistros() {
  if (process.platform !== 'win32') return [];
  const out = await run(system('reg.exe'), ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss', '/s']).catch(() => '');
  const value = (block, name) => new RegExp(`^\\s+${name}\\s+REG_\\w+\\s+(.*)$`, 'm').exec(block)?.[1].trim();
  const blocks = out.toString().split(/\r?\n(?=HKEY_)/);
  const fallback = blocks.map((b) => value(b, 'DefaultDistribution')).find(Boolean);
  return blocks
    .map((b) => ({ name: value(b, 'DistributionName'), uid: parseInt(value(b, 'DefaultUid') ?? '0x3e8', 16), first: Boolean(fallback && b.includes(fallback)) }))
    .filter((d) => d.name && !d.name.startsWith('docker-desktop'))
    .sort((x, y) => y.first - x.first);
}

// When each file under a WSL folder was last changed: Windows path -> ms. Folders skipped here
// are those walk.js skips.
async function timesInWsl(dir) {
  const where = inWsl(dir);
  const skip = ['.*', '$*', 'node_modules'].flatMap((name, i) => [...(i ? ['-o'] : []), '-name', name]);
  const out = await runInWsl(where, 'find', ['.', '-mindepth', '1', '-type', 'd', '(', ...skip, ')', '-prune', '-o', '-type', 'f', '-printf', '%T@ %P\\0'], { maxBuffer: 512 * 1024 * 1024 })
    // It ends with 1 over a folder it may not read, after saying what's in the others.
    .catch((e) => { if (e.code === 1 && /^\d/.test(e.out)) return e.out; throw e; });
  return new Map(out.toString().split('\0').slice(0, -1).map((line) => {
    const at = line.indexOf(' ');
    return [path.join(dir, fromLinux(line.slice(at + 1))), Number(line.slice(0, at)) * 1000];
  }));
}

// Prints the files that hold $1. A small Linux may have a grep without these options, which the
// first line finds out. UTF-16 files, which start with two bytes no other text has, always count.
const GREP = `printf x | grep -laZiF -D skip -e x >/dev/null || exit 9
export LC_ALL=C
xargs -0 grep -laZiF -D skip -e "$1" -e "$(printf '\\377\\376')" -e "$(printf '\\376\\377')" --
[ $? -le 123 ]  # 123: some file didn't hold it`;

// Which of these files, all in one distribution, hold the text, ignoring case. Linux looks,
// so nothing but the answer crosses the bridge. Throws where it can't say.
async function holdingInWsl(files, text) {
  // Bytes are compared, and only A to Z in either case.
  if (/[^\0-\x7f]/.test(text.replace(/[^\0-\x7f]/gu, (c) => (c.toLowerCase() === c.toUpperCase() ? '' : c)))) throw new Error('letters with two cases');
  const byPath = new Map(files.map((f) => [inWsl(f).path, f]));
  const where = { distro: inWsl(files[0]).distro, path: '/' };
  // In a few parts at once.
  const all = [...byPath.keys()], each = Math.max(500, Math.ceil(all.length / 4));
  const parts = Array.from({ length: Math.ceil(all.length / each) }, (_, i) => all.slice(i * each, (i + 1) * each));
  const out = await Promise.all(parts.map((part) => runInWsl(where, 'sh', ['-c', GREP, 'sh', text], { input: part.join('\0') + '\0' })));
  return new Set(out.flatMap((o) => o.toString().split('\0')).map((p) => byPath.get(p)).filter(Boolean));
}

module.exports = { system, inWsl, toLinux, fromLinux, run, runInWsl, wslDistros, timesInWsl, holdingInWsl };
