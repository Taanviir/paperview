// Copies of what's put on a page, filled in or done to a PDF's pages, and not saved yet. A crash or a power cut leaves
// them, and src/renderer/keep.js puts them back when the file is opened again. Once that's settled they go, also
// when it's settled by closing the window. test/kept.test.js checks it.
const fs = require('fs');
const { Backups } = require('./editor/backups.js');

const MOST = 300e6;  // letters, pictures included
const DAYS = 30 * 24 * 60 * 60 * 1000;

class Kept {
  constructor(dir) {
    this.copies = new Backups(dir);
    this.now = null;      // the file with a copy of what's on the screen
    this.hold = false;    // the page stopped, or Windows is shutting down: nobody has said the copy may go
  }

  async keep(p, what) {
    if (typeof what !== 'string' || what.length > MOST) return;
    this.now = p;
    await this.copies.keep(p, what);
  }

  drop(p) {
    if (this.now === p) this.now = null;
    return this.copies.drop(p);
  }

  async read(p) { return (await this.copies.read(p))?.text ?? null; }

  // The files to open again. One that isn't there now, as on a drive that's out, may be back later.
  async list() {
    this.hold = false;
    const there = [];
    for (const p of await this.copies.list()) {
      const old = Date.now() - (fs.statSync(this.copies.file(p), { throwIfNoEntry: false })?.mtimeMs ?? 0) > DAYS;
      if (old) await this.copies.drop(p);
      else if (fs.existsSync(p)) there.push(p);
    }
    return there;
  }

  // The window closed, and the question about saving was answered. At once, as Paperview may be about to end.
  closed() {
    const p = this.now;
    if (!p || this.hold) return;
    this.drop(p);
    try { fs.rmSync(this.copies.file(p), { force: true }); } catch {}
  }
}

module.exports = { Kept };
