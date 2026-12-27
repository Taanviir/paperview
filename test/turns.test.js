// What an agent changed is found, with files as they were.
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { keepTurns } = require('../src/agents/turns.js');

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-turns-')), dir = path.join(base, 'work'), store = path.join(base, 'store');
  const put = (name, text) => { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text); };
  const seen = (changes) => changes?.files.map((f) => `${f.kind} ${path.relative(dir, f.path)}`);
  let turns;
  const was = async (changes, name) => String(await turns.contentBefore(changes, path.join(dir, name)));
  // Times a moment apart, however fast this runs.
  const later = () => new Promise((r) => setTimeout(r, 10));
  try {
    for (const name of ['a.md', 'b.md', 'same.md', 'sub/c.csv', 'app.js', '.hidden/x.md', 'node_modules/y.md']) put(name, 'one');
    fs.mkdirSync(store);
    fs.writeFileSync(path.join(store, 'left behind.kept'), '');
    turns = keepTurns(store);
    assert.strictEqual(await turns.stop('s'), null, 'no start, nothing to compare with');
    await turns.start('s', dir);
    assert.strictEqual(fs.readdirSync(store).length, 4, 'documents only, and none from the last run');
    await later();
    for (const name of ['a.md', 'sub/c.csv', 'app.js', '.hidden/x.md', 'new.txt', '~$new.docx']) put(name, 'two');
    put('same.md', 'one');  // written again, but the same
    fs.rmSync(path.join(dir, 'b.md'));
    const first = await turns.stop('s');
    assert.deepStrictEqual(seen(first), ['edited a.md', `edited ${path.join('sub', 'c.csv')}`, 'new new.txt', 'deleted b.md']);
    assert.deepStrictEqual([await was(first, 'a.md'), await was(first, 'b.md')], ['one', 'one']);
    assert.strictEqual(await turns.contentBefore(first, path.join(dir, 'new.txt')), null);

    // Undone, and done again. What's there is kept each time, also what the user wrote meanwhile.
    const at = (name) => path.join(dir, name), read = (name) => (fs.existsSync(at(name)) ? fs.readFileSync(at(name), 'utf8') : null);
    const remove = async (p) => { fs.rmSync(p); return true; };
    let asked = 0, agree = true;
    const noted = [], given = { remove, ask: async () => { asked++; return agree; }, noteAs: (_p, bytes) => noted.push(String(bytes)) };
    const swap = async () => { for (const { path: p } of first.files) await turns.swap(first, p, given); return ['a.md', 'sub/c.csv', 'new.txt', 'b.md'].map(read); };
    assert.deepStrictEqual(await swap(), ['one', 'one', null, 'one']);
    assert(first.files.every((f) => f.undone));
    assert.deepStrictEqual(await swap(), ['two', 'two', 'two', null]);
    assert.strictEqual(asked, 0);
    put('a.md', 'two, and more');
    agree = false;
    await assert.rejects(turns.swap(first, at('a.md'), given), /left as it is/);
    assert.deepStrictEqual([asked, read('a.md')], [1, 'two, and more'], 'what the user wrote since is asked about');
    agree = true;
    await turns.swap(first, at('a.md'), given);
    assert(noted.includes('two, and more'), 'and goes into history');
    assert.strictEqual(turns.contentBefore(first, at('same.md')), null, 'only what changed can be read');
    await turns.swap(first, at('a.md'), given);
    assert.strictEqual(read('a.md'), 'two, and more');
    await assert.rejects(turns.swap(first, at('new.txt'), { ...given, remove: async () => false }), /still there/);
    assert.deepStrictEqual([read('new.txt'), first.files.find((f) => f.kind === 'new').undone], ['two', false]);
    await assert.rejects(turns.swap(first, at('same.md'), given), /no copy/);

    // Not looked at, they stay until they are.
    await turns.start('s', dir);
    await later();
    put('a.md', 'three');
    turns.letGo(first);
    const second = await turns.stop('s');
    assert.strictEqual(second.files.length, 4);
    assert.strictEqual(await was(second, 'a.md'), 'one');
    second.turn.seen = true;
    await turns.start('s', dir);
    assert.strictEqual(await was(second, 'a.md'), 'one', 'kept while it shows');
    assert.deepStrictEqual(seen(await turns.stop('s')), []);

    // Approved in a review, a file isn't told about again.
    await turns.letGo(first);
    await turns.letGo(second);
    assert.strictEqual(fs.readdirSync(store).length, 4, 'nor is what was kept to redo it');
    await turns.start('s', dir);
    assert.strictEqual(fs.readdirSync(store).filter((n) => !n.includes('.')).length, 4, 'copies nothing shows any more are gone');
    await later();
    put('a.md', 'four');
    put('new.txt', 'four');
    await turns.accept([path.join(dir, 'a.md')]);
    assert.deepStrictEqual(seen(await turns.stop('s')), ['edited new.txt']);

    // What Git ignores was built, not written.
    const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
    git('init', '-q');
    put('.gitignore', 'out/\n');
    await turns.start('t', dir);
    await later();
    put('out/page.html', 'built');
    put('kept.html', 'written');
    assert.deepStrictEqual(seen(await turns.stop('t')), ['new kept.html']);

    // One too large to copy is told about too. One that can't be looked at isn't gone.
    put('large.pdf', '');
    fs.truncateSync(at('large.pdf'), 51 * 1024 * 1024);
    await turns.start('u', dir);
    fs.rmSync(at('large.pdf'));
    fs.chmodSync(at('sub'), 0);
    const large = await turns.stop('u');
    fs.chmodSync(at('sub'), 0o700);
    assert.deepStrictEqual([seen(large), large.files[0].stuck], [['deleted large.pdf'], true]);
    fs.renameSync(dir, dir + ' away');
    assert.strictEqual(await turns.stop('u'), null);

    // A folder that couldn't be looked at once is looked at again the next time.
    await turns.start('v', dir);
    fs.renameSync(dir + ' away', dir);
    fs.mkdirSync(at('many'));
    for (let i = 0; i < 20001; i++) fs.writeFileSync(at(`many/${i}.md`), '');
    await turns.start('w', dir);
    fs.rmSync(at('many'), { recursive: true });
    await turns.start('w', dir);
    put('late.md', 'x');
    assert.deepStrictEqual(seen(await turns.stop('w')), ['new late.md']);
    await turns.clear();
    assert.deepStrictEqual(fs.readdirSync(store), []);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  console.log('ok - what an agent changed is found, beside what it was');
})();
