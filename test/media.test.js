// Handing videos to the player in pieces.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { TYPES, mediaFile, rangeOf, piecesOf } = require('../src/media.js');
const { KINDS } = require('../src/renderer/file-types.js');

for (const ext of KINDS.media.exts) assert.ok(TYPES[ext], 'a type for ' + ext);
// Linux offers Paperview for what its package lists, where a .wav goes by another name.
const { mimeTypes } = require('../package.json').build.linux;
for (const type of Object.values(TYPES)) assert.ok(mimeTypes.includes(type.replace('audio/wav', 'audio/x-wav')), type);

const url = (p) => 'paperview-media://file/' + encodeURIComponent(p);
for (const p of ['C:\\Videos\\50% done #2?.mp4', '\\\\wsl.localhost\\Ubuntu\\home\\\u4f60\u597d.webm']) assert.strictEqual(mediaFile(url(p)), p);
for (const p of ['C:\\me\\keys.txt', 'C:\\me\\id_rsa', 'C:\\x\0.mp4']) assert.strictEqual(mediaFile(url(p)), null, p);
assert.strictEqual(mediaFile('paperview-media://file/%'), null);

assert.strictEqual(rangeOf(null, 100), null);
assert.strictEqual(rangeOf('bytes=-', 100), null);
assert.deepStrictEqual(rangeOf('bytes=0-', 100), { start: 0, end: 99 });
assert.deepStrictEqual(rangeOf('bytes=10-19', 100), { start: 10, end: 19 });
assert.deepStrictEqual(rangeOf('bytes=90-500', 100), { start: 90, end: 99 });
assert.deepStrictEqual(rangeOf('bytes=-10', 100), { start: 90, end: 99 });
assert.strictEqual(rangeOf('bytes=100-', 100), false, 'past the end');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'media-'));
  const file = path.join(dir, 'a.mp4');
  const bytes = Buffer.from(Array.from({ length: 700000 }, (_, i) => i % 251));
  fs.writeFileSync(file, bytes);
  const read = async (start, end) => Buffer.from(await new Response(await piecesOf(file, start, end)).arrayBuffer());
  assert.ok((await read(0, 699999)).equals(bytes));
  assert.ok((await read(5, 300004)).equals(bytes.subarray(5, 300005)));
  const { open } = fs.promises;
  let handle;
  fs.promises.open = async (p) => (handle = await open(p));
  const reader = (await piecesOf(file, 0, 699999)).getReader();
  await reader.read();
  await reader.cancel();  // the player jumped elsewhere
  assert.strictEqual(handle.fd, -1, 'the file is closed');
  fs.rmSync(dir, { recursive: true });
  console.log('ok: a video is read in the pieces the player asks for, and nothing else is');
})();
