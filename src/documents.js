// The documents in a folder, for keeping earlier versions of them: history/store.js and
// agents/edits.js do.
const fs = require('fs/promises');
const path = require('path');
const { writeWhole } = require('./safe-write.js');
const { kindOf } = require('./renderer/file-types.js');
const { walk, skipDir } = require('./walk.js');
const { inWsl, timesInWsl } = require('./wsl.js');

const MAX_FOLDERS = 5000, MAX_FILES = 20000, MAX_FILE = 50 * 1024 * 1024;
// Code is left to Git, and Word keeps a ~$ file beside each one it has open.
const isDocument = (file) => !['other', 'media', 'archive'].includes(kindOf(file)) && !path.basename(file).startsWith('~$');
const sameTime = (a, b) => Math.abs(a - b) < 2;

async function each(list, work, atOnce = 12) {
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => { while (next < list.length) await work(list[next++]); }));
}

// The documents under a folder: path -> when it was last changed. null if there's too much in it.
async function documentsIn(dir) {
  if (inWsl(dir)) {
    const all = await timesInWsl(dir).catch(() => null);
    const found = all && [...all].filter(([p]) => isDocument(p));
    return found && found.length <= MAX_FILES ? new Map(found) : null;
  }
  const files = [], times = new Map();
  const whole = await walk([dir], (at, entries) => {
    for (const e of entries) if (e.isFile() && isDocument(e.name)) files.push(path.join(at, e.name));
    return entries.filter((e) => e.isDirectory() && !skipDir(e.name)).map((e) => e.name);
  }, { max: MAX_FOLDERS, stopped: () => files.length > MAX_FILES });
  if (!whole || files.length > MAX_FILES) return null;
  await each(files, async (p) => { const st = await fs.stat(p).catch(() => null); if (st) times.set(p, st.mtimeMs); });
  return times;
}

// Writes a file's bytes back. A program that has it open can hold on to it.
async function putBack(p, bytes) {
  try {
    await fs.mkdir(path.dirname(p), { recursive: true });
    await writeWhole(p, bytes);
  } catch (e) {
    const name = path.basename(p);
    if (['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw new Error(process.platform === 'win32' ? `Windows wouldn't change "${name}". Close it in other programs, then try again.` : `You don't have permission to change "${name}".`);
    throw new Error(`"${name}" couldn't be put back: ${e.message}`);
  }
}

module.exports = { MAX_FILE, isDocument, sameTime, each, documentsIn, putBack };
