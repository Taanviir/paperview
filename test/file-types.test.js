// Which files count as text.
const assert = require('assert');
const { kindOf, iconOf, looksBinary } = require('../src/renderer/file-types.js');

assert.strictEqual(kindOf('a.DOCX'), 'docx');
for (const name of ['main.ts', '.env', 'Makefile', 'old.doc']) assert.strictEqual(kindOf(name), 'other', name);
for (const [name, look] of [['a.pdf', 'pdf'], ['setup.EXE', 'program'], ['a.tar.gz', 'archive'], ['page.html', 'code'], ['data.xml', 'code'], ['talk.srt', 'text'], ['Makefile', 'other']]) assert.strictEqual(iconOf(name), look, name);

const text = (s, enc = 'utf8') => looksBinary(Buffer.from(s, enc));
assert.ok(!text(''), 'empty');
assert.ok(!text('const a = 1;\r\n\tb\n'));
assert.ok(!text('مرحبا, 你好'), 'letters past ASCII');
assert.ok(!text('caf\u00e9', 'latin1'), 'older Western text');
assert.ok(!text('\u001b[31mred\u001b[0m log'), 'coloured terminal output');
assert.ok(!text('\ufeffhello', 'utf16le'), 'UTF-16 that says so');
assert.ok(text('MZ\u0000\u0003'), 'a program');
assert.ok(looksBinary(Buffer.from([1, 2, 3, 4, 200, 201])), 'control characters');

// About shows what's new in the version it is.
const { version } = require('../package.json');
assert.ok(require('../src/whats-new.json').some((n) => n.version === version && n.items.length), `src/whats-new.json says what's new in ${version}`);

console.log('ok: text and data are told apart');
