// Reading folder trees, breadth first and a few folders at a time: hundreds at once would
// keep an open file waiting its turn. test/walk.test.js checks it.
const fs = require('fs/promises');
const path = require('path');

// Hidden, system ($Recycle.Bin) and package folders never hold documents worth listing.
const skipDir = (name) => /^[.$]/.test(name) || name === 'node_modules';

// Calls each(dir, entries, depth) for every folder under the roots, and goes into the
// subfolders it returns. Stops after max folders, or once stopped() is true.
// true if it saw everything.
async function walk(roots, each, { max = Infinity, atOnce = 8, stopped = () => false } = {}) {
  const left = roots.map((dir) => [dir, 0]);
  let next = 0;
  let running = 0;
  await new Promise((resolve, reject) => {
    const step = () => {
      while (running < atOnce && next < left.length && next < max && !stopped()) {
        const [dir, depth] = left[next];
        left[next++] = null;
        running++;
        fs.readdir(dir, { withFileTypes: true }).catch(() => []).then((entries) => {
          for (const name of each(dir, entries, depth)) left.push([path.join(dir, name), depth + 1]);
        }).catch(reject).finally(() => { running--; step(); });
      }
      if (!running) resolve();
    };
    step();
  });
  return next >= left.length;
}

module.exports = { walk, skipDir };
