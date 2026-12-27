// Copies of unsaved edits, so a crash or a power cut doesn't take them. One file for each
// edited file, kept in Paperview's own folder and gone once the edits are saved or dropped.
// test/backups.test.js checks it.
const { createHash } = require('crypto');
const fs = require('fs/promises');
const path = require('path');

class Backups {
  constructor(dir) {
    this.dir = dir;
    this.busy = new Map();  // path -> the last thing asked for it, so they happen in turn
  }

  file(p) { return path.join(this.dir, createHash('sha256').update(p).digest('hex').slice(0, 32) + '.json'); }

  inTurn(p, job) {
    const next = (this.busy.get(p) || Promise.resolve()).then(job, job);
    this.busy.set(p, next.catch(() => {}));
    return next;
  }

  // base: the hash of the saved file the edits were made on. format: how it's written, as text-file.js has it.
  keep(p, text, base, format) {
    return this.inTurn(p, async () => {
      await fs.mkdir(this.dir, { recursive: true });
      const file = this.file(p);
      // Written beside it first: a crash halfway leaves the last whole one.
      await fs.writeFile(file + '.new', JSON.stringify({ path: p, text, base, format }));
      await fs.rename(file + '.new', file);
    });
  }

  drop(p) {
    return this.inTurn(p, () => fs.rm(this.file(p), { force: true }));
  }

  async read(p) {
    await this.busy.get(p);
    return this.load(this.file(p));
  }

  async load(file) {
    const b = await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => null);
    return typeof b?.path === 'string' && typeof b.text === 'string' ? b : null;
  }

  // The files with edits left behind.
  async list() {
    const names = (await fs.readdir(this.dir).catch(() => [])).filter((n) => n.endsWith('.json'));
    return (await Promise.all(names.map((n) => this.load(path.join(this.dir, n))))).filter(Boolean).map((b) => b.path);
  }
}

module.exports = { Backups };
