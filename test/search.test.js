// Search inside files: text comes out of each kind, and matching lines come back.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const { search, textOf, matches, kept, forgetAll } = require('../src/search.js');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-search-'));
  const put = (name, data) => fs.writeFileSync(path.join(dir, name), data);
  const zip = async (files) => { const z = new JSZip(); for (const [n, x] of Object.entries(files)) z.file(n, x); return z.generateAsync({ type: 'nodebuffer' }); };
  put('notes.md', '# Plan\n\nPatch the FortiGate boxes first.\n');
  put('report.docx', await zip({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Fortinet</w:t></w:r><w:r><w:t xml:space="preserve"> &amp; Veeam</w:t></w:r></w:p><w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>Second</w:t><w:tab/><w:t>paragraph</w:t><w:br/><w:t>here</w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><w:r><w:instrText>PAGEREF</w:instrText></w:r><wp:posOffset>914400</wp:posOffset></w:p></w:body></w:document>', 'word/endnotes.xml': '<w:endnotes><w:p><w:r><w:t>At the end</w:t></w:r></w:p></w:endnotes>' }));
  put('deck.pptx', await zip({ 'ppt/slides/slide2.xml': '<p:sld><a:p><a:r><a:t>Slide two</a:t></a:r></a:p></p:sld>', 'ppt/slides/slide1.xml': '<p:sld><a:p><a:r><a:t>Slide one</a:t></a:r></a:p></p:sld>' }));
  put('book.xlsx', await zip({ 'xl/sharedStrings.xml': '<sst><si><t>CVE-2024-55591</t></si></sst>', 'xl/worksheets/sheet1.xml': '<worksheet><c r="A1" s="1"/><c r="B1" t="s"><v>0</v></c><c><f>SUM(C1:C2)</f><v>555</v></c><c t="inlineStr"><is><t>inline cell</t></is></c></worksheet>' }));
  put('book.ods', await zip({ 'content.xml': '<table:table-cell><dc:date>2024</dc:date><text:p>one <text:span>cell</text:span><text:s/>here</text:p><text:p/><text:p>another</text:p></table:table-cell>' }));
  // Text from older Windows programs, some with letters of two bytes.
  const utf16 = Buffer.from('\ufeffcaf\u00e9 forge', 'utf16le');
  put('small.log', utf16);
  put('big.txt', Buffer.from(utf16).swap16());
  put('western.txt', Buffer.from('caf\u00e9 forge', 'latin1'));
  put('picture.png', 'not text');
  put('app.ts', 'const vendor = "fortinet";\n');
  put('.env', 'KEY=value\n');
  put('tool.bin', Buffer.from([0x4d, 0x5a, 0, 0, 102, 111, 114, 116, 105]));

  assert.strictEqual(await textOf(path.join(dir, 'report.docx')), 'Fortinet & Veeam\nSecond paragraph here\nAt the end');
  assert.strictEqual(await textOf(path.join(dir, 'deck.pptx')), 'Slide one\nSlide two');
  assert.strictEqual(await textOf(path.join(dir, 'book.xlsx')), 'CVE-2024-55591\n555\ninline cell');
  assert.strictEqual(await textOf(path.join(dir, 'book.ods')), 'one cell here\nanother');
  for (const name of ['small.log', 'big.txt', 'western.txt']) assert.strictEqual(await textOf(path.join(dir, name)), 'caf\u00e9 forge', name);
  assert.strictEqual(await textOf(path.join(dir, 'picture.png')), null);
  put('.md', 'only an ending');
  assert.strictEqual(await textOf(path.join(dir, '.md')), 'only an ending');
  fs.rmSync(path.join(dir, '.md'));

  const m = matches('one\nPatch the FortiGate boxes', 'fortigate');
  assert.deepStrictEqual(m, [{ line: 2, before: 'Patch the ', match: 'FortiGate', after: ' boxes' }]);

  assert.deepStrictEqual(matches('aXb a.b\r\nA.B a.b\r\n\r\na.b\r\na.b', 'a.b').map((l) => [l.line, l.match, l.after]), [[1, 'a.b', ''], [2, 'A.B', ' a.b'], [4, 'a.b', '']], 'one for each line, three at most');
  // Files made to keep it busy: one that never ends a tag, and one that unpacks to far more than it is.
  for (const [name, xml] of [['tags.docx', '<w:t '.repeat(4e5) + '<'.repeat(4e5)], ['bomb.docx', Buffer.alloc(210 * 1024 * 1024, 32)]]) {
    const zip = new JSZip(), file = path.join(os.tmpdir(), 'paperview-' + name);
    zip.file('word/document.xml', xml);
    fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
    const from = Date.now();
    assert.strictEqual(await textOf(file).then(() => 'read', () => 'left'), name.startsWith('tags') ? 'read' : 'left');
    assert(Date.now() - from < 3000, `${name} took ${Date.now() - from} ms`);
    fs.unlinkSync(file);
  }
  const files = fs.readdirSync(dir).sort().map((n) => path.join(dir, n));
  const hits = await search(files, 'forti');
  assert.deepStrictEqual(hits.map((h) => path.basename(h.path)), ['app.ts', 'notes.md', 'report.docx'], 'code too, but not a program');
  assert.deepStrictEqual(await search(files, 'forti', { allowed: async (f) => !f.endsWith('.md') }).then((h) => h.length), 2, 'only files the page may read');

  // What's kept stays within its limit, makes room for a newer search, and all goes in the end.
  forgetAll();
  const texts = (from, to) => Array.from({ length: to - from }, (_, i) => path.join(dir, `long${from + i}.txt`));
  for (const f of texts(0, 10)) fs.writeFileSync(f, 'forti'.padEnd(1000));
  const names = () => [...kept.texts.keys()].map((f) => path.basename(f, '.txt').slice(4)).sort().join('');
  kept.limit = 4 * 1200;
  assert.strictEqual((await search(texts(0, 6), 'forti')).length, 6, 'files past the limit are searched too');
  assert.strictEqual(kept.texts.size, 4);
  assert.strictEqual(kept.chars, 4 * 1200);
  await search(texts(6, 9), 'forti');
  assert.ok(names().endsWith('678') && kept.texts.size === 4, 'the newer search has room: ' + names());
  fs.writeFileSync(texts(6, 7)[0], 'changed');
  fs.utimesSync(texts(6, 7)[0], 1, 1);
  assert.strictEqual((await search(texts(6, 7), 'changed')).length, 1, 'a changed file is read again');
  forgetAll();
  assert.deepStrictEqual([kept.texts.size, kept.chars], [0, 0]);
  fs.rmSync(dir, { recursive: true });
  console.log('ok: search reads Word, slides, sheets and text, and finds the lines, and keeps only so much');
})();
