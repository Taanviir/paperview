// Paths as the agent writes them, which may be Linux ones from inside WSL, and as Paperview does.
const { win32, posix } = require('path');

// distro: the WSL distribution the agent runs in, if any. cwd: its folder, as it writes it.
function toPaperview(p, { distro, cwd }) {
  if (typeof p !== 'string' || !p.trim() || p.includes('\0')) throw new Error('A path is missing.');
  if (/^([a-z]:[\\/]|\\\\)/i.test(p)) return win32.normalize(p);
  if (!distro) return win32.resolve(cwd, p);
  const full = posix.resolve(cwd, p);
  const drive = /^\/mnt\/([a-z])(\/.*)?$/.exec(full);
  if (drive) return `${drive[1].toUpperCase()}:${(drive[2] || '/').replaceAll('/', '\\')}`;
  return `\\\\wsl.localhost\\${distro}${full.replaceAll('/', '\\')}`;
}

function toAgent(p, { distro }) {
  if (!distro) return p;
  const inside = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(\\.*)?$/i.exec(p);
  if (inside) return inside[1].toLowerCase() === distro.toLowerCase() ? (inside[2] || '\\').replaceAll('\\', '/') : p;
  const drive = /^([a-z]):(\\.*)$/i.exec(p);
  return drive ? `/mnt/${drive[1].toLowerCase()}${drive[2].replaceAll('\\', '/')}` : p;
}

module.exports = { toPaperview, toAgent };
