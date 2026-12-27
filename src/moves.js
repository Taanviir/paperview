// Moving one file or folder into another folder. Never over something that's there, and
// between drives only files: copied, checked, and only then removed from where they were.
// test/moves.test.js checks it.
const fs = require('fs/promises');
const { createHash } = require('crypto');
const { constants, createReadStream } = require('fs');
const path = require('path');

const onWindows = process.platform === 'win32';
const there = (p) => fs.lstat(p).catch(() => null);

// Returns the new path. rename: replaceable, so the test can act out a move between drives.
async function moveInto(from, dir, { rename = fs.rename } = {}) {
  from = path.resolve(from);
  const name = path.basename(from);
  const to = path.join(path.resolve(dir), name);
  const st = await there(from);
  if (!st) throw new Error(`"${name}" is no longer there.`);
  if (to === from) throw new Error(`"${name}" is already in that folder.`);
  if ((to + path.sep).startsWith(from + path.sep)) throw new Error(`"${name}" can't go inside itself.`);
  if (await there(to)) throw new Error(`"${path.basename(dir)}" already has something named "${name}".`);
  try {
    await rename(from, to);
  } catch (e) {
    if (e.code !== 'EXDEV') throw new Error(why(e, name));
    if (!st.isFile()) throw new Error(`"${name}" is a ${st.isDirectory() ? 'folder' : 'link'} on another drive. Paperview moves only files between drives${onWindows ? ', or between Windows and WSL' : ''}.`);
    await copyAcross(from, to, st, name);
  }
  return to;
}

// In pieces, as a file can be larger than what can be read at once.
async function hashOf(p) {
  const hash = createHash('sha256');
  for await (const piece of createReadStream(p)) hash.update(piece);
  return hash.digest('hex');
}

async function copyAcross(from, to, st, name) {
  let made = false;
  try {
    await fs.copyFile(from, to, constants.COPYFILE_EXCL);
    made = true;
    if (await hashOf(from) !== await hashOf(to)) throw new Error('The copy came out different.');
    await fs.utimes(to, st.atime, st.mtime).catch(() => {});
    await fs.unlink(from);
  } catch (e) {
    if (made) await fs.unlink(to).catch(() => {});  // the original is still in place
    throw new Error(why(e, name));
  }
}

function why(e, name) {
  if (['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) return onWindows ? `Windows wouldn't move "${name}". It may be open in another program, or not yours to change.` : `You don't have permission to move "${name}".`;
  if (e.code === 'ENOSPC') return `There isn't room for "${name}" there.`;
  return `"${name}" couldn't be moved: ${e.message}`;
}

module.exports = { moveInto };
