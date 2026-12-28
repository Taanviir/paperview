// Which files count as text.
const assert = require('assert');
const { kindOf, hasApp, iconOf, isCode, showLimit, looksBinary, decodeText } = require('../src/renderer/file-types.js');

assert.strictEqual(kindOf('a.DOCX'), 'docx');
for (const name of ['main.ts', '.env', 'Makefile', 'old.doc']) assert.strictEqual(kindOf(name), 'other', name);
assert.deepStrictEqual(['a.pdf', 'old.doc', 'OLD.PPT', 'page.html', 'setup.exe', 'run.bat', 'a.js'].map(hasApp), [true, true, true, true, false, false, false], 'nothing that would run');
for (const [name, look] of [['a.pdf', 'pdf'], ['setup.EXE', 'program'], ['a.tar.gz', 'archive'], ['page.html', 'code'], ['data.xml', 'code'], ['a.mts', 'code'], ['talk.srt', 'text'], ['Makefile', 'other']]) assert.strictEqual(iconOf(name), look, name);

for (const [name, is] of [['a.js', true], ['a.html', true], ['server.log', true], ['Makefile', true], ['src/.gitignore', true], ['.env', true], ['a.txt', false], ['a.md', false], ['LICENSE', false], ['a.csv', false]]) assert.strictEqual(isCode(name), is, name);

const text = (s, enc = 'utf8') => looksBinary(Buffer.from(s, enc));
assert.ok(!text(''), 'empty');
assert.ok(!text('const a = 1;\r\n\tb\n'));
assert.ok(!text('مرحبا, 你好'), 'letters past ASCII');
assert.ok(!text('caf\u00e9', 'latin1'), 'older Western text');
assert.ok(!text('\u001b[31mred\u001b[0m log'), 'coloured terminal output');
assert.ok(!text('\ufeffhello', 'utf16le'), 'UTF-16 that says so');
assert.ok(text('MZ\u0000 and then only letters'), 'a program');
assert.ok(looksBinary(Buffer.from([1, 2, 3, 4, 200, 201])), 'control characters');

for (const [name, mb] of [['a.json', 20], ['a.log', 20], ['a.txt', 20], ['a.md', 5], ['disk.img', 2], ['Makefile', 2]]) assert.strictEqual(showLimit(name), mb * 1024 * 1024, name);

assert.strictEqual(decodeText(Buffer.from('caf\u00e9', 'latin1')), 'caf\u00e9', 'Western Windows text to its last letter');
assert.strictEqual(decodeText(Buffer.from('caf\u00e9 \u00e9').subarray(0, -1)), 'caf\u00e9 ', 'a file cut in the middle of a letter');

// About shows what's new in the version it is.
const { version } = require('../package.json');
assert.ok(require('../src/whats-new.json').some((n) => n.version === version && n.items.length), `src/whats-new.json says what's new in ${version}`);

console.log('ok: text and data are told apart');
