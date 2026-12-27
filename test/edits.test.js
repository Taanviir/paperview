// The files agents change are found, each with what it was, and only theirs.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { keepEdits } = require('../src/agents/edits.js');
const { filesOf } = require('../src/agents/turn.js');

(async () => {
  assert.deepStrictEqual(filesOf({ file_path: '/a.md', content: '*** Update File: no' }), ['/a.md']);
  assert.deepStrictEqual(filesOf({ notebook_path: '/n.ipynb' }), ['/n.ipynb']);
  assert.deepStrictEqual(filesOf({ command: '*** Begin Patch\n*** Update File: a b.md\n*** Move to: c.md\r\n@@\n-x\n+*** no\n*** Add File: d.md\n+x\n*** End Patch' }), ['a b.md', 'c.md', 'd.md']);
  assert.deepStrictEqual(filesOf({ command: 'ls' }), []);

  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'paperview-edits-')), store = path.join(base, 'store'), at = (name) => path.join(base, name);
  const put = (name, text) => fs.writeFileSync(at(name), text), read = (name) => (fs.existsSync(at(name)) ? fs.readFileSync(at(name), 'utf8') : null);
  const claude = { key: 'claude', name: 'Claude' }, noted = [];
  let asked = 0, agree = true;
  const given = { remove: async (p) => { fs.rmSync(p); return true; }, ask: async () => { asked++; return agree; } };
  try {
    fs.mkdirSync(store);
    fs.writeFileSync(path.join(store, 'left behind'), '');
    const edits = keepEdits(store, { keyOf: (p) => p.toLowerCase(), noteAs: (_p, bytes) => noted.push(String(bytes)) });
    const listed = () => edits.list().map((e) => `${e.kind}${e.undone ? ' undone' : ''}${e.stuck ? ' stuck' : ''} ${path.basename(e.path)}`);
    const edit = async (name, text) => { await edits.before(at(name), claude); put(name, text); await edits.after(at(name), claude); };
    put('a.md', 'one');
    put('mine.md', 'mine');
    await edit('a.md', 'two');
    put('mine.md', 'changed by the user');
    await edit('new.md', 'made');
    assert.deepStrictEqual(listed(), ['edited a.md', 'new new.md'], 'only what the agent changed');
    assert.strictEqual(fs.readdirSync(store).length, 1, 'and only that is copied');
    assert.deepStrictEqual(noted, ['one']);
    assert.strictEqual(String(await edits.contentBefore(at('A.md'))), 'one');

    // Edits add up, and one taken back by the agent itself is none.
    await edit('a.md', 'three');
    assert.strictEqual(String(await edits.contentBefore(at('a.md'))), 'one');
    await edit('a.md', 'one');
    assert.deepStrictEqual(listed(), ['new new.md']);
    await edit('a.md', 'two');

    // One the user turned down changes nothing, also when they edit the file later.
    await edits.before(at('mine.md'), claude);
    put('mine.md', 'by hand');
    await edits.check();
    assert.deepStrictEqual(listed(), ['new new.md', 'edited a.md']);

    // Undone and done again. What the user wrote since is asked about.
    await edits.swap(at('a.md'), given);
    assert.deepStrictEqual([read('a.md'), listed()[1]], ['one', 'edited undone a.md']);
    await edits.swap(at('a.md'), given);
    assert.deepStrictEqual([read('a.md'), listed()[1], asked], ['two', 'edited a.md', 0]);
    put('a.md', 'two, and more');
    agree = false;
    await assert.rejects(edits.swap(at('a.md'), given), /left as it is|left as it was/);
    agree = true;
    await edits.swap(at('a.md'), given);
    assert.deepStrictEqual([read('a.md'), asked], ['one', 2]);
    await edits.swap(at('a.md'), given);
    assert.strictEqual(read('a.md'), 'two, and more');
    await assert.rejects(edits.swap(at('new.md'), { ...given, remove: async () => false }), /still there/);
    assert.strictEqual(read('new.md'), 'made');
    await edits.swap(at('new.md'), given);
    assert.strictEqual(read('new.md'), null);

    // Done with it, the next change is told from there.
    await edits.done(at('a.md'));
    assert.deepStrictEqual(listed(), ['new undone new.md']);
    await edit('a.md', 'later');
    assert.strictEqual(String(await edits.contentBefore(at('a.md'))), 'two, and more');

    // By a script: said before it, or only after.
    put('book.xlsx', 'old');
    await edits.before(at('book.xlsx'), claude, true);
    await edits.before(at('made.docx'), claude, true);
    await edits.check();
    assert(!listed().some((l) => /book|made/.test(l)), 'not yet');
    put('book.xlsx', 'raised');
    put('made.docx', 'letter');
    await edits.check();
    assert.deepStrictEqual(listed().slice(-2), ['edited book.xlsx', 'new made.docx']);
    put('told late.md', 'x');
    await edits.after(at('told late.md'), claude);
    assert.strictEqual(listed().at(-1), 'edited stuck told late.md');
    await assert.rejects(edits.swap(at('told late.md'), given), /no copy/);

    // Too large to copy, and gone.
    put('large.pdf', '');
    fs.truncateSync(at('large.pdf'), 51 * 1024 * 1024);
    await edit('large.pdf', 'small');
    assert.strictEqual(listed().at(-1), 'edited stuck large.pdf');
    await edits.before(at('a.md'), claude);
    fs.rmSync(at('a.md'));
    await edits.after(at('a.md'), claude);
    assert(!listed().some((l) => l.endsWith(' a.md')));

    // Many at once lose nothing.
    await Promise.all(Array.from({ length: 30 }, (_, i) => { put(`m${i}`, 'x'); return edits.before(at(`m${i}`), claude).then(() => { put(`m${i}`, 'y'); return edits.after(at(`m${i}`), claude); }); }));
    for (let i = 0; i < 30; i++) assert.strictEqual(String(await edits.contentBefore(at(`m${i}`))), 'x');
    edits.seen(at('m1'));
    assert(edits.list().find((e) => e.path === at('m1')).seen);
    await edits.clear();
    assert.deepStrictEqual([edits.list(), fs.readdirSync(store)], [[], []]);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  console.log('ok - what agents changed is found, beside what it was, and nothing else is');
})();
