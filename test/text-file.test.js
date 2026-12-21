// Saving a text file changes only what was edited.
const assert = require('assert');
const { decode, encode } = require('../src/editor/text-file.js');

const same = (bytes, format, what) => {
  const r = decode(bytes);
  assert.deepStrictEqual(r.format, format, what);
  assert.ok(encode(r.text, r.format).equals(bytes), what + ': unchanged text gives the same bytes');
  return r;
};
const u = (enc, bom, eol) => ({ encoding: enc, bom, eol });
same(Buffer.from('a\nb\n'), u('utf-8', false, 'LF'), 'plain');
same(Buffer.from(''), u('utf-8', false, 'LF'), 'empty');
same(Buffer.from('no newline at the end'), u('utf-8', false, 'LF'), 'no last newline');
same(Buffer.from('مرحبا 北京 😀\n'), u('utf-8', false, 'LF'), 'any script');
same(Buffer.from('\ufeffa\r\nb\r\n'), u('utf-8', true, 'CRLF'), 'Notepad');
same(Buffer.from('\ufeffa\r\nb', 'utf16le'), u('utf-16le', true, 'CRLF'), 'UTF-16');
same(Buffer.from('\ufeffab\n', 'utf16le').swap16(), u('utf-16be', true, 'LF'), 'UTF-16, the other way round');
same(Buffer.from('a\r\nb\nc\r\n'), u('utf-8', false, 'mixed'), 'mixed');
same(Buffer.from('a\rb\n'), u('utf-8', false, 'mixed'), 'a lone return');
same(Buffer.from([...Array(256).keys()].filter((b) => b !== 13)), u('western', false, 'LF'), 'every Western byte');

const win = decode(Buffer.from('one\r\ntwo\r\n'));
assert.strictEqual(win.text, 'one\ntwo\n');
assert.strictEqual(encode('one\nnew\ntwo\n', win.format).toString(), 'one\r\nnew\r\ntwo\r\n', 'a new line ends like the others');

const old = decode(Buffer.from('caf\u00e9 \u0080', 'latin1'));
assert.strictEqual(old.text, 'café €');
assert.strictEqual(encode('café 北', old.format), null, 'a letter the old encoding does not have');
assert.strictEqual(decode(Buffer.from([0xff, 0xfe, 0x00])), null, 'broken UTF-16');

console.log('ok: saving a text file keeps its encoding and line endings');
