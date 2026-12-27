// Unsaved edits survive a crash, and go once they're settled.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Backups } = require('../src/editor/backups.js');

(async () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pv-backups-')), 'unsaved');
  const b = new Backups(dir);
  assert.deepStrictEqual(await b.list(), []);
  await b.keep('/docs/a.md', 'one', 'h1');
  await b.keep('/docs/b.md', 'two ü\r\n', 'h2', { eol: 'CRLF' });
  const later = new Backups(dir);
  assert.deepStrictEqual((await later.list()).sort(), ['/docs/a.md', '/docs/b.md']);
  assert.deepStrictEqual(await later.read('/docs/b.md'), { path: '/docs/b.md', text: 'two ü\r\n', base: 'h2', format: { eol: 'CRLF' } });
  // Asked for all at once, the last one wins.
  b.keep('/docs/a.md', 'x', 'h1'); b.keep('/docs/a.md', 'y', 'h1');
  assert.strictEqual((await b.read('/docs/a.md')).text, 'y');
  b.keep('/docs/a.md', 'z', 'h1'); await b.drop('/docs/a.md');
  assert.strictEqual(await b.read('/docs/a.md'), null);
  fs.writeFileSync(path.join(dir, 'broken.json'), '{"path":');
  assert.deepStrictEqual(await b.list(), ['/docs/b.md'], 'half a file is passed over');
  fs.rmSync(path.dirname(dir), { recursive: true });
  console.log('ok: unsaved edits are kept until they are saved or dropped');
})();
