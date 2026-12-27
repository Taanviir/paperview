// Deleting files and folders: to the Recycle Bin where there is one. There's none for WSL or
// a network share, so there they're gone for good. test/trash.test.js checks it.
const fs = require('fs/promises');
const path = require('path');
const { inWsl, pathInWsl, runInWsl } = require('./wsl.js');

const hasBin = (p) => !/^[\\/]{2}/.test(p);

// Deletes one for good. Linux does it itself in WSL: seen from Windows, a link there can look
// like the folder it leads to. The name goes in as data, which nothing reads as an option or
// takes apart.
async function deleteForGood(p, run = runInWsl) {
  const where = inWsl(p);
  if (!where) return fs.rm(p, { recursive: true });
  const file = pathInWsl(p);
  if (file.split('/').filter(Boolean).length < 2 || path.posix.normalize(file) !== file) throw new Error('That folder is part of Linux itself.');
  await run({ ...where, path: '/' }, 'xargs', ['-0', '-r', 'rm', '-r', '--'], { input: file + '\0', timeout: 120000 });
}

// Only the ones that aren't inside another of them.
const outermost = (paths) => paths.filter((p) => !paths.some((other) => p.startsWith(other + path.sep)));

module.exports = { hasBin, deleteForGood, outermost };
