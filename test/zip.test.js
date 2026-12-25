// What's in a zip is listed, one file comes out as it was, and a bad one does no harm.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const { listZip, takeOut } = require('../src/inside/zip.js');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-zip-')), at = (name) => path.join(dir, name);
  let n = 0;
  const save = (bytes) => { const p = at(`${++n}.zip`); fs.writeFileSync(p, bytes); return p; };
  const out = async (p, entry) => { const to = at(`out ${++n}`); await takeOut(p, entry, to); return fs.readFileSync(to, 'utf8'); };
  try {
    const zip = new JSZip(), long = 'All work and no play. '.repeat(5000);
    zip.file('letter.txt', 'Dear Ada');
    zip.file('photos/été ☀.txt', long);
    zip.file('empty.txt', '');
    zip.folder('nothing');
    for (const compression of ['STORE', 'DEFLATE']) {
      const p = save(await zip.generateAsync({ type: 'nodebuffer', compression, comment: 'A note at its end' })), { files, whole } = await listZip(p);
      assert.deepStrictEqual([whole, files.map((f) => f.name).sort()], [true, ['empty.txt', 'letter.txt', 'photos/été ☀.txt']]);
      const of = (name) => files.find((f) => f.name.includes(name));
      assert.deepStrictEqual([await out(p, of('letter')), await out(p, of('empty')), (await out(p, of('photos'))) === long], ['Dear Ada', '', true]);
    }

    // One that lies about a size, holds something else, or is cut short.
    const good = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), p = save(good), { files } = await listZip(p), photo = files.find((f) => f.name.includes('photos'));
    await assert.rejects(out(p, { ...photo, size: 100 }), /damaged/);
    await assert.rejects(out(p, { ...photo, crc: 1 }), /damaged/);
    await assert.rejects(out(p, { ...photo, at: 7 }), /damaged/);
    await assert.rejects(out(p, { ...photo, size: 2 ** 31 }), /too large/);
    await assert.rejects(out(p, { ...photo, locked: true }), /password/);
    assert(!fs.readdirSync(dir).some((f) => f.startsWith('out ') && fs.statSync(at(f)).size === 100), 'nothing of a bad one is left');
    for (const bad of [Buffer.alloc(0), Buffer.from('no zip'), good.subarray(0, good.length - 30), good.subarray(good.length - 60)]) await assert.rejects(listZip(save(bad)), /damaged/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('ok - zips are listed, and a file comes out of one as it was');
})().catch((e) => { console.error(e); process.exit(1); });
