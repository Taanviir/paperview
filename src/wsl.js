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

module.exports = { inWsl, run, runInWsl, timesInWsl };
