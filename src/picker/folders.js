// The folders the Open panel finds by name: those under the user's home folders and beside
// the ones opened before. Kept on disk, so they're there at once, and read again when the
// panel opens.
const fs = require('fs/promises');
const path = require('path');
const { walk, skipDir } = require('../walk.js');

const DEPTH = 7;
const MAX_FOLDERS = 30000;
const FRESH = 60 * 1000;
const known = { file: null, folders: null, at: 0, reading: null };

async function knownFolders(file) {
  known.file = file;
  known.folders ||= await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => []);
  return known.folders;
}

// roots: async, the folders to look under. Resolves once read, true if anything changed.
function readFolders(roots) {
  if (known.reading) return known.reading;
  if (Date.now() - known.at < FRESH) return Promise.resolve(false);
  known.reading = (async () => {
    const found = new Set();
    // In turn, so one inside another is read only if that one skipped it.
    for (const root of await roots()) {
      if (found.has(root)) continue;
      found.add(root);
      await walk([root], (dir, entries, depth) => {
        const names = entries.filter((e) => e.isDirectory() && !skipDir(e.name) && e.name !== 'AppData').map((e) => e.name);
        const fresh = names.filter((n) => !found.has(path.join(dir, n)));
        for (const n of fresh) found.add(path.join(dir, n));
        return depth + 1 < DEPTH ? fresh : [];
      }, { max: Math.max(0, MAX_FOLDERS - found.size), atOnce: 3 });
    }
    known.at = Date.now();
    const changed = JSON.stringify([...found].sort()) !== JSON.stringify(known.folders);
    known.folders = [...found].sort();
    if (changed && known.file) await fs.writeFile(known.file, JSON.stringify(known.folders)).catch(() => {});
    return changed;
  })().finally(() => (known.reading = null));
  return known.reading;
}

module.exports = { knownFolders, readFolders };
