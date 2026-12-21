// Search inside files: text comes out of each kind, and matching lines come back.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const { search, textOf, matches } = require('../src/search.js');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-search-'));
  const put = (name, data) => fs.writeFileSync(path.join(dir, name), data);
  const zip = async (files) => { const z = new JSZip(); for (const [n, x] of Object.entries(files)) z.file(n, x); return z.generateAsync({ type: 'nodebuffer' }); };
  put('notes.md', '# Plan\n\nPatch the FortiGate boxes first.\n');
  put('report.docx', await zip({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Fortinet</w:t></w:r><w:r><w:t xml:space="preserve"> &amp; Veeam</w:t></w:r></w:p><w:p><w:r><w:t>Second paragraph</w:t></w:r></w:p></w:body></w:document>' }));
  put('deck.pptx', await zip({ 'ppt/slides/slide2.xml': '<p:sld><a:p><a:r><a:t>Slide two</a:t></a:r></a:p></p:sld>', 'ppt/slides/slide1.xml': '<p:sld><a:p><a:r><a:t>Slide one</a:t></a:r></a:p></p:sld>' }));
  put('book.xlsx', await zip({ 'xl/sharedStrings.xml': '<sst><si><t>CVE-2024-55591</t></si></sst>', 'xl/worksheets/sheet1.xml': '<worksheet><c t="inlineStr"><is><t>inline cell</t></is></c></worksheet>' }));
  put('picture.png', 'not text');
  put('app.ts', 'const vendor = "fortinet";\n');
  put('.env', 'KEY=value\n');
  put('tool.bin', Buffer.from([0x4d, 0x5a, 0, 0, 102, 111, 114, 116, 105]));

  assert.strictEqual(await textOf(path.join(dir, 'report.docx')), 'Fortinet & Veeam\nSecond paragraph');
  assert.strictEqual(await textOf(path.join(dir, 'deck.pptx')), 'Slide one\nSlide two');
  assert.match(await textOf(path.join(dir, 'book.xlsx')), /CVE-2024-55591[\s\S]*inline cell/);
  assert.strictEqual(await textOf(path.join(dir, 'picture.png')), null);

  const m = matches('one\nPatch the FortiGate boxes', 'fortigate');
  assert.deepStrictEqual(m, [{ line: 2, before: 'Patch the ', match: 'FortiGate', after: ' boxes' }]);

  const files = fs.readdirSync(dir).sort().map((n) => path.join(dir, n));
  const hits = await search(files, 'forti');
  assert.deepStrictEqual(hits.map((h) => path.basename(h.path)), ['app.ts', 'notes.md', 'report.docx'], 'code too, but not a program');
  assert.deepStrictEqual(await search(files, 'forti', { allowed: async (f) => !f.endsWith('.md') }).then((h) => h.length), 2, 'only files the page may read');
  fs.rmSync(dir, { recursive: true });
  console.log('ok: search reads Word, slides, sheets and text, and finds the lines');
})();
