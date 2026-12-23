// When Paperview itself goes wrong: a log of what happened, kept on this PC, and starting the
// page again if it stops. test/problems.test.js checks the log and how often it tries.
const fs = require('fs');
const path = require('path');

const MAX_LOG = 200 * 1024;

class Log {
  constructor(file) {
    this.file = file;
    this.left = 200;  // lines for one run: something that fails over and over says no more after
  }

  add(what, error) {
    if (this.left-- <= 0) return;
    const text = String(error?.stack || error?.message || error).slice(0, 4000);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      // Full, it starts again, and the one before stays beside it.
      if (fs.statSync(this.file, { throwIfNoEntry: false })?.size > MAX_LOG) fs.renameSync(this.file, this.file.replace(/\.log$/, ' (older).log'));
      fs.appendFileSync(this.file, `${new Date().toISOString()} ${what}\n${text}\n\n`);
    } catch { /* nowhere left to say so */ }
  }

  exists() { return fs.existsSync(this.file); }
}

// What to do about a page that stopped, by how many times it did in the last minute: start again
// as it was, then without the file that was open, then ask.
class Restarts {
  constructor(now = Date.now) {
    this.now = now;
    this.at = [];
  }

  next() {
    this.at = [...this.at.filter((t) => this.now() - t < 60000), this.now()];
    return ['same', 'without file'][this.at.length - 1] || 'ask';
  }

  forget() { this.at = []; }
}

module.exports = { Log, Restarts };
