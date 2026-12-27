// Paths as the agent writes them, which may be Linux ones from inside WSL, and as Paperview does.
const { win32, posix } = require('path');
const { toLinux, fromLinux } = require('../wsl.js');

// distro: the WSL distribution the agent runs in, if any. cwd: its folder, as it writes it.
function toPaperview(p, { distro, cwd }) {
  if (typeof p !== 'string' || !p.trim() || p.includes('\0')) throw new Error('A path is missing.');
  // An agent can write a drive small, and Paperview's own paths have it large.
  const large = (path) => path.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
  if (/^([a-z]:[\\/]|\\\\)/i.test(p)) return large(win32.normalize(p));
  if (!distro) return large(win32.resolve(cwd, p));
  const full = posix.resolve(cwd, p);
  const drive = /^\/mnt\/([a-z])(\/.*)?$/.exec(full);
  if (drive) return `${drive[1].toUpperCase()}:${fromLinux(drive[2] || '/')}`;
  return `\\\\wsl.localhost\\${distro}${fromLinux(full)}`;
}

function toAgent(p, { distro }) {
  if (!distro) return p;
  const inside = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(\\.*)?$/i.exec(p);
  if (inside) return inside[1].toLowerCase() === distro.toLowerCase() ? toLinux(inside[2] || '\\') : p;
  const drive = /^([a-z]):(\\.*)$/i.exec(p);
  return drive ? `/mnt/${drive[1].toLowerCase()}${toLinux(drive[2])}` : p;
}

module.exports = { toPaperview, toAgent };
