// What isn't saved on a page survives a crash, and goes once the question about it is answered.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Kept } = require('../src/kept.js');

(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-kept-')), dir = path.join(home, 'items');
  const [a, b, gone] = ['a.pdf', 'b.pdf', 'gone.pdf'].map((n) => path.join(home, n));
  for (const p of [a, b]) fs.writeFileSync(p, '');
  const again = () => new Kept(dir);

  let k = again();
  await k.keep(a, 'one');
  assert.deepStrictEqual(await again().list(), [a], 'nobody closed it');
  assert.strictEqual(await again().read(a), 'one');
  k.closed();
  assert.deepStrictEqual(await again().list(), [], 'closed, with the question answered');

  // The page stopped, and the window was closed instead of trying again. Or Windows shut down.
  k = again();
  await k.keep(a, 'two');
  k.hold = true;
  k.closed();
  k = again();
  assert.deepStrictEqual(await k.list(), [a]);

  // Another file's, not put back yet, isn't this window's to let go.
  await k.keep(b, 'three');
  k.closed();
  assert.deepStrictEqual(await again().list(), [a]);

  await k.keep(gone, 'four');
  assert.deepStrictEqual(await again().list(), [a], 'one that isn\'t there now isn\'t opened');
  assert.strictEqual(await again().read(gone), 'four', 'but may be back');
  const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
  fs.utimesSync(k.copies.file(gone), old, old);
  await k.list();
  assert.strictEqual(await k.read(gone), null, 'for a month');

  await k.keep(a, { not: 'text' });
  assert.strictEqual(await k.read(a), 'two');
  await k.drop(a);
  assert.strictEqual(await k.read(a), null);
  fs.rmSync(home, { recursive: true });
  console.log('ok: unsaved items are kept until the question about them is answered');
})();
