// A file that's written again is whole at every moment that counts, whatever stops it halfway.
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeWhole } = require('../src/safe-write.js');

process.exitCode = 1;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-write-')), at = (name) => path.join(dir, name), read = (name) => fs.readFileSync(at(name), 'utf8');
  try {
    await writeWhole(at('new.txt'), 'new');
    assert.strictEqual(read('new.txt'), 'new');
    fs.writeFileSync(at('a.txt'), 'long enough to be cut');
    fs.chmodSync(at('a.txt'), 0o640);
    fs.symlinkSync(at('a.txt'), at('link.txt'));
    fs.linkSync(at('a.txt'), at('same.txt'));
    await writeWhole(at('link.txt'), 'short');
    assert.deepStrictEqual([read('a.txt'), read('same.txt'), fs.lstatSync(at('link.txt')).isSymbolicLink(), fs.statSync(at('a.txt')).mode & 0o777], ['short', 'short', true, 0o640], 'links and permissions stay');
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['a.txt', 'link.txt', 'new.txt', 'same.txt'], 'nothing is left beside it');

    // No room for the new one. A limit on how large a file may get stands in for a full disk.
    fs.writeFileSync(at('b.txt'), 'as it was');
    const said = execFileSync('sh', ['-c', `ulimit -f 64; exec "$0" -e "$1"`, process.execPath, `require(${JSON.stringify(require.resolve('../src/safe-write.js'))}).writeWhole(${JSON.stringify(at('b.txt'))}, Buffer.alloc(3e5, 65)).then(() => console.log('written'), (e) => console.log(e.code))`]).toString().trim();
    assert.deepStrictEqual([said, read('b.txt'), fs.readdirSync(dir).length], ['EFBIG', 'as it was', 5], 'the old one stays whole');

    // It fails once the file itself is being written: the first time it's put back, the second it can't be.
    const file = await fs.promises.open(at('a.txt')), Handle = Object.getPrototypeOf(file), { write } = Handle;
    await file.close();
    for (const [fails, left] of [[1, 'as it was'], [2, null]]) {
      fs.writeFileSync(at('b.txt'), 'as it was');
      let n = 0;
      Handle.write = function (...args) { return ++n > 1 && n <= 1 + fails ? Promise.reject(Object.assign(new Error('gone'), { code: 'EIO' })) : write.apply(this, args); };
      const e = await writeWhole(at('b.txt'), 'the new text').then(() => null, (x) => x);
      Handle.write = write;
      const aside = fs.readdirSync(dir).filter((name) => name.endsWith('.paperview'));
      if (left) assert.deepStrictEqual([e.message, read('b.txt'), aside], ['gone', left, []]);
      else {
        assert.strictEqual(aside.length, 1);
        assert(e.message.includes(aside[0]) && read(aside[0]) === 'the new text', 'all of it is beside the file, and that is said');
      }
    }
    console.log('ok - a file is never left in pieces');
    process.exitCode = 0;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
