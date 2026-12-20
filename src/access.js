// What the page may touch on disk. The page shows untrusted documents, so the main
// process only reads, lists or acts on paths inside places the user opened through
// something the page can't fake: a file or folder dialog, a drop, the command line, the
// WSL picker or a save dialog. Opening a file grants its folder, so the files next to it
// show in the list. Kept in plain Node so the test can check it.
const WSL = /^\\\\wsl(\.localhost|\$)\\[^\\]+/i;
const isWslPath = (p) => typeof p === 'string' && WSL.test(p);
// WSL mounts the Windows drives under /mnt, so opening a distribution's root would open
// all of C: with it. Windows drops dots and spaces ending a name, so "mnt." is mnt too.
const WSL_DRIVE = /^\\\\wsl(\.localhost|\$)\\[^\\]+\\mnt[. ]*\\[a-z][. ]*(\\|$)/i;
const isWslDrive = (p) => typeof p === 'string' && WSL_DRIVE.test(require('path').win32.resolve(p));

class Access {
  // paths: Node's path module for the rules to follow (win32 on Windows), so the test can
  // check Windows paths on any system.
  constructor(places = [], { limit = 50, paths = require('path') } = {}) {
    this.limit = limit;
    this.path = paths;
    // Windows paths ignore case; lower case keeps "C:\Docs" and "c:\docs" the same. Inside
    // WSL, Docs and docs are two folders, so there only the distribution's name folds.
    const fold = (s) => (paths.sep !== '\\' ? s : isWslPath(s) ? s.replace(WSL, (m) => m.toLowerCase()) : s.toLowerCase());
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

  // The opened places p is in, going by its path alone.
  holding(p) {
    if (typeof p !== 'string' || !p) return [];
    const k = this.key(p);
    const sep = this.path.sep;
    const drive = isWslDrive(k);
    return [...this.places].filter(([place]) => (!drive || isWslDrive(place))
      && (k === place || k.startsWith(place.endsWith(sep) ? place : place + sep))).map(([, dir]) => dir);
  }

  allows(p) {
    return this.holding(p).length > 0;
  }

  // allows, following links: a link inside an opened folder may lead out of it. The
  // folder may itself be reached through one, so both ends are compared as they really
  // are. realpath: fs.realpath; a drive that can't tell goes by the path.
  async reaches(p, realpath) {
    const places = this.holding(p);
    if (!places.length) return false;
    const real = (x) => realpath(x).catch(() => x);
    const target = await real(p);
    return this.allows(target) || new Access(await Promise.all(places.map(real)), { paths: this.path }).allows(target);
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

module.exports = { Access, Chosen, isWslPath, isWslDrive };
