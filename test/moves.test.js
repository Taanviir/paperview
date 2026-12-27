// Moving files: nothing is ever replaced or lost.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { moveInto } = require('../src/moves.js');

(async () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-moves-'));
  const at = (...p) => path.join(top, ...p);
  const put = (p, text) => { fs.mkdirSync(path.dirname(at(p)), { recursive: true }); fs.writeFileSync(at(p), text); };
  const read = (p) => fs.readFileSync(at(p), 'utf8');
  const otherDrive = { rename: async () => { throw Object.assign(new Error('cross-device link'), { code: 'EXDEV' }); } };
  put('a.txt', 'A'); put('b/a.txt', 'other A'); put('c/x.txt', 'X'); put('d/keep', ''); put('data', 'D');

  await assert.rejects(moveInto(at('a.txt'), at('b')), /already has something named "a.txt"/);
  assert.deepStrictEqual([read('a.txt'), read('b/a.txt')], ['A', 'other A']);
  assert.strictEqual(await moveInto(at('a.txt'), at('c')), at('c', 'a.txt'));
  assert.strictEqual(read('c/a.txt'), 'A');
  await assert.rejects(moveInto(at('c'), at('c')), /inside itself/);
  fs.mkdirSync(at('c', 'in'));
  await assert.rejects(moveInto(at('c'), at('c', 'in')), /inside itself/);
  await assert.rejects(moveInto(at('data'), top), /already in that folder/);
  await assert.rejects(moveInto(at('gone'), at('b')), /no longer there/);
  await moveInto(at('c'), at('d'));
  assert.strictEqual(read('d/c/x.txt'), 'X', 'a folder goes with what is in it');

  const old = new Date('2020-01-02T03:04:05Z');
  fs.utimesSync(at('data'), old, old);
  // Node reads no file over 2 GB whole.
  const { readFile } = fs.promises;
  fs.promises.readFile = async () => { throw new RangeError('File size is greater than 2 GiB'); };
  await moveInto(at('data'), at('b'), otherDrive);
  fs.promises.readFile = readFile;
  assert.strictEqual(read('b/data'), 'D');
  assert.strictEqual(fs.statSync(at('b/data')).mtimeMs, old.getTime(), 'the date stays');
  assert.ok(!fs.existsSync(at('data')));
  await assert.rejects(moveInto(at('d'), at('b'), otherDrive), /only files between drives/);
  assert.strictEqual(read('d/c/x.txt'), 'X');
  fs.symlinkSync(at('b/data'), at('link'));
  await assert.rejects(moveInto(at('link'), at('b'), otherDrive), /"link" is a link on another drive/);
  put('a.txt', 'A2');
  // Someone else's file turns up there just before the copy.
  await assert.rejects(moveInto(at('a.txt'), at('new'), { rename: () => { put('new/a.txt', 'theirs'); return otherDrive.rename(); } }));
  assert.deepStrictEqual([read('a.txt'), read('new/a.txt')], ['A2', 'theirs']);
  fs.rmSync(top, { recursive: true });
  console.log('ok: files move without replacing or losing anything');
})();
