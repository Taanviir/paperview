// Earlier versions are kept, given back and tidied away, and nothing is lost by going back.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { keepHistory } = require('../src/history/store.js');

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-history-')), dir = path.join(base, 'history'), DAY = 864e5;
  const at = (name) => path.join(base, name), read = (name) => fs.readFileSync(at(name), 'utf8');
  let clock = new Date(2026, 0, 10, 12).getTime(), saved = clock;
  const put = (name, text, time = (saved += 5000)) => { fs.writeFileSync(at(name), text); fs.utimesSync(at(name), time / 1000, time / 1000); };
  const open = (more) => keepHistory(dir, { now: () => clock, ...more });
  const kept = async (h, name) => Promise.all((await h.versions(at(name))).map(async ({ id }) => String(await h.contentOf(at(name), id))));
  const blobs = () => fs.readdirSync(path.join(dir, 'blobs')).length;
  try {
    // Off, it keeps nothing.
    let h = open();
    put('a.md', 'one');
    assert.deepStrictEqual([h.isOn(), await h.note(at('a.md')), fs.existsSync(dir)], [false, false, false]);

    await h.start();
    await h.note(at('a.md'));
    assert.deepStrictEqual(await kept(h, 'a.md'), [], 'the version there is now is not an earlier one');
    for (const text of ['two', 'three']) { put('a.md', text); await h.note(at('a.md')); }
    assert.deepStrictEqual(await kept(h, 'a.md'), ['two', 'one']);
    put('app.js', 'code');
    assert.strictEqual(await h.note(at('app.js')), false, 'code is left to Git');

    // Going back keeps what was there, even if nobody had seen it yet.
    put('a.md', 'four');
    const one = (await h.versions(at('a.md'))).at(-1);
    put('a.md', 'five');
    await h.restore(at('a.md'), one.id);
    assert.strictEqual(read('a.md'), 'one');
    assert.deepStrictEqual(await kept(h, 'a.md'), ['five', 'four', 'three', 'two']);
    await assert.rejects(h.restore(at('a.md'), 1), /no longer there/);
    assert.strictEqual(read('a.md'), 'one');

    // It's all there the next time, and follows a file that's renamed, or in a folder that is.
    h.flush();
    h = open();
    assert(h.isOn());
    fs.mkdirSync(at('old'));
    fs.renameSync(at('a.md'), at('old/b.md'));
    await h.moved(at('a.md'), at('old/b.md'));
    fs.renameSync(at('old'), at('new'));
    await h.moved(at('old'), at('new'));
    assert.strictEqual((await kept(h, 'new/b.md')).length, 4);
    assert.deepStrictEqual(await h.versions(at('a.md')), []);

    // A name that turns out the same changes nothing, and comes to an end.
    await h.moved(at('new'), at('new'));
    assert.strictEqual((await kept(h, 'new/b.md')).length, 4);

    // Deleted, the last version is an earlier one too.
    const last = read('new/b.md');
    fs.rmSync(at('new/b.md'));
    assert.deepStrictEqual((await kept(h, 'new/b.md'))[0], last);
    put('new/b.md', last);
    await h.note(at('new/b.md'));

    // One that can't be written to isn't Windows' doing on Linux.
    fs.chmodSync(at('new/b.md'), 0o444);
    await assert.rejects(h.restore(at('new/b.md'), (await h.versions(at('new/b.md')))[0].id), process.platform === 'win32' ? /Windows/ : /permission/);
    fs.chmodSync(at('new/b.md'), 0o644);

    // An index that can't be read keeps history off, and loses nothing when it's switched on again.
    h.flush();
    const index = path.join(dir, 'index.json'), good = fs.readFileSync(index), all = blobs();
    fs.rmSync(index);
    fs.mkdirSync(index);  // reading it fails, as when another program has it
    h = open();
    assert.strictEqual(h.isOn(), false);
    await assert.rejects(h.start(), /can't be read just now/);
    fs.rmdirSync(index);
    fs.writeFileSync(index, good);
    await h.start();
    await h.tidy();
    assert.deepStrictEqual([blobs(), (await kept(h, 'new/b.md')).length], [all, 4]);
    // A damaged one is set aside with its versions.
    fs.writeFileSync(index, '{"cut sh');
    h = open();
    await h.start();
    await h.tidy();
    assert.deepStrictEqual([blobs(), fs.readdirSync(path.join(dir + '-damaged', 'blobs')).length], [0, all]);
    fs.rmSync(dir, { recursive: true });
    fs.renameSync(dir + '-damaged', dir);
    fs.writeFileSync(index, good);
    h = open();

    // One renamed to a name that had versions before keeps both.
    put('was.md', 'was one');
    await h.note(at('was.md'));
    fs.rmSync(at('was.md'));
    clock += 1000;
    put('next.md', 'next');
    await h.note(at('next.md'));
    fs.renameSync(at('next.md'), at('was.md'));
    await h.moved(at('next.md'), at('was.md'));
    assert.deepStrictEqual(await kept(h, 'was.md'), ['was one']);
    await h.forget(at('was.md'));

    // The same content is there once. Forgotten, it goes, unless another file has it.
    const before = blobs();
    put('copy.md', 'two');
    await h.note(at('copy.md'));
    assert.strictEqual(blobs(), before);
    await h.forget(at('new/b.md'));
    assert.strictEqual(blobs(), 1);

    // Old ones thin out by when they were replaced, not by how old they are.
    put('c.md', 'from last year', clock - 300 * DAY);
    await h.note(at('c.md'));
    clock += 100 * DAY;
    await h.tidy();
    put('c.md', 'morning', clock);
    await h.note(at('c.md'));
    put('c.md', 'noon', clock + 36e5);
    await h.note(at('c.md'));
    await h.tidy();
    assert.deepStrictEqual(await kept(h, 'c.md'), ['morning', 'from last year'], 'replaced today');
    put('c.md', 'evening', clock + 72e5);
    await h.note(at('c.md'));
    clock += 2 * DAY;
    await h.tidy();
    assert.deepStrictEqual(await kept(h, 'c.md'), ['from last year'], 'the last of each day, which is the one there now');
    clock += 40 * DAY;
    await h.tidy();
    assert.deepStrictEqual(await kept(h, 'c.md'), []);
    put('c.md', 'overwritten', clock);
    assert.deepStrictEqual(await kept(h, 'c.md'), ['evening'], 'the latest is kept however old it gets');

    // Past the limit, replaced versions go before anything's latest.
    h.flush();
    h = open({ most: 250 });
    put('big.md', 'x'.repeat(100));
    await h.note(at('big.md'));
    clock += 1000;
    put('big.md', 'y'.repeat(100));
    await h.note(at('big.md'));
    put('other.md', 'z'.repeat(100));
    await h.note(at('other.md'));
    await h.tidy();
    assert(h.size() <= 250);
    assert.deepStrictEqual(await kept(h, 'big.md'), []);
    put('c.md', 'changed');
    assert.deepStrictEqual(await kept(h, 'c.md'), ['overwritten']);
    put('other.md', 'changed');
    assert.strictEqual((await kept(h, 'other.md')).length, 1);

    fs.mkdirSync(dir + '-damaged');
    await h.stop();
    assert.deepStrictEqual([h.isOn(), fs.existsSync(dir), fs.existsSync(dir + '-damaged')], [false, false, false]);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  console.log('ok - earlier versions of files are kept, given back and tidied away');
})();
