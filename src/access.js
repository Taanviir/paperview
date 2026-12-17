// What the page may touch on disk. The page shows untrusted documents, so the main
// process only reads, lists or acts on paths inside places the user opened through
// something the page can't fake: a file or folder dialog, a drop, the command line, the
// WSL picker or a save dialog. Opening a file grants its folder, so the files next to it
// show in the list. Kept in plain Node so the test can check it.
const WSL = /^\\\\wsl(\.localhost|\$)\\[^\\]+/i;
const isWslPath = (p) => typeof p === 'string' && WSL.test(p);

class Access {
  // paths: Node's path module for the rules to follow (win32 on Windows), so the test can
  // check Windows paths on any system.
  constructor(places = [], { limit = 50, paths = require('path') } = {}) {
    this.limit = limit;
    this.path = paths;
    // Windows paths ignore case; lower case keeps "C:\Docs" and "c:\docs" the same.
    const fold = paths.sep === '\\' ? (s) => s.toLowerCase() : (s) => s;
    this.key = (p) => fold(paths.resolve(p)).replace(/[\\/]+$/, '') || paths.sep;
    this.places = new Map();  // key -> path as given, newest last
    for (const p of places) this.grantFolder(p);
  }

  grantFolder(dir) {
    if (typeof dir !== 'string' || !dir) return;
    const k = this.key(dir);
    this.places.delete(k);
    this.places.set(k, dir);
    while (this.places.size > this.limit) this.places.delete(this.places.keys().next().value);
  }

  grantFile(file) {
    if (typeof file === 'string' && file) this.grantFolder(this.path.dirname(file));
  }

  allows(p) {
    if (typeof p !== 'string' || !p) return false;
    const k = this.key(p);
    const sep = this.path.sep;
    for (const place of this.places.keys()) {
      if (k === place || k.startsWith(place.endsWith(sep) ? place : place + sep)) return true;
    }
    return false;
  }

  list() {
    return [...this.places.values()];
  }
}

// Save dialogs: the page may write only to a path the user just picked, once.
class Chosen {
  constructor() { this.paths = new Set(); }
  add(p) { this.paths.add(p); }
  take(p) {
    if (!this.paths.delete(p)) throw new Error('That location was not chosen in a save dialog.');
  }
}

module.exports = { Access, Chosen, isWslPath };
