// What the page may touch on disk. The page shows untrusted documents, so the main
// process only reads, lists or acts on paths inside places the user opened through
// something the page can't fake: a file or folder dialog, a drop, the command line, the
// Open panel or a save dialog. Opening a file grants its folder, so the files next to it
// show in the list. Kept in plain Node so the test can check it.
const path = require('path');

const WSL = /^\\\\wsl(\.localhost|\$)\\[^\\]+/i;
// WSL mounts the Windows drives under /mnt, so opening a distribution's root would open
// all of C: with it. Windows drops dots and spaces ending a name, so "mnt." is mnt too.
const WSL_DRIVE = /^\\\\wsl(\.localhost|\$)\\[^\\]+\\mnt[. ]*\\[a-z][. ]*(\\|$)/i;
const isWslDrive = (p) => WSL_DRIVE.test(path.win32.resolve(p));

// By the paths alone. A drive's root ends in a separator already.
const within = (p, dir) => p === dir || p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);

class Access {
  // paths: Node's path module for the rules to follow (win32 on Windows), so the test can
  // check Windows paths on any system.
  constructor(places = [], { limit = 50, paths = path } = {}) {
    this.limit = limit;
    this.path = paths;
    // Windows paths ignore case; lower case keeps "C:\Docs" and "c:\docs" the same. Inside
    // WSL, Docs and docs are two folders, so there only the distribution's name folds.
    const fold = (s) => (paths.sep !== '\\' ? s : WSL.test(s) ? s.replace(WSL, (m) => m.toLowerCase()) : s.toLowerCase());
    this.key = (p) => fold(paths.resolve(p)).replace(/[\\/]+$/, '') || paths.sep;
    this.inside = new Map();  // folders found to be inside -> when
    this.places = new Map();  // key -> path as given, newest last
    this.pins = new Map();  // the same for pinned folders, which are never forgotten
    for (const p of places) this.grantFolder(p);
  }

  grantFolder(dir) {
    if (typeof dir !== 'string' || !dir) return;
    const k = this.key(dir);
    this.places.delete(k);
    this.places.set(k, dir);
    while (this.places.size > this.limit) this.places.delete(this.places.keys().next().value);
  }

  setPins(dirs) {
    this.pins = new Map(dirs.map((d) => [this.key(d), d]));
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
    return [...this.places, ...this.pins].filter(([place]) => (!drive || isWslDrive(place))
      && (k === place || k.startsWith(place.endsWith(sep) ? place : place + sep))).map(([, dir]) => dir);
  }

  allows(p) {
    return this.holding(p).length > 0;
  }

  // allows, following links: a link inside an opened folder may lead out of it. The
  // folder may itself be reached through one, so both ends are compared as they really
  // are. realpath: fs.realpath; a drive that can't tell goes by the path.
  //
  // Finding where a path really is takes a while over WSL, so a folder found to be inside is
  // remembered for a few seconds. lstat: fs.lstat, to see that the file itself is no link.
  async reaches(p, realpath, lstat) {
    if (!lstat || !this.allows(p)) return this.reallyReaches(p, realpath);
    const dir = this.key(this.path.dirname(this.path.resolve(p)));
    if (Date.now() - (this.inside.get(dir) || 0) < 5000) {
      const st = await lstat(p).catch(() => null);
      if (st && !st.isSymbolicLink()) return true;
    }
    const ok = await this.reallyReaches(p, realpath);
    if (ok && await this.reallyReaches(this.path.dirname(this.path.resolve(p)), realpath)) {
      if (this.inside.size > 500) this.inside.clear();
      this.inside.set(dir, Date.now());
    }
    return ok;
  }

  async reallyReaches(p, realpath) {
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

module.exports = { Access, Chosen, within };
