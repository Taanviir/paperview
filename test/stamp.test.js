// Checks that stamps land in the paragraph the viewer showed them next to,
// and that the saved package is still well formed.
const assert = require('assert');
const JSZip = require('jszip');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const { applyStamps, tagParagraphs } = require('../src/renderer/docx-edit.js');

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const para = (t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;

async function sampleDocx(docPath = 'word/document.xml') {
  const name = docPath.slice('word/'.length);
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    `<Override PartName="/${docPath}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file('_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${docPath}"/></Relationships>`);
  zip.file(`word/_rels/${name}.rels`,
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>');
  zip.file(docPath,
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}"><w:body>` +
    para('P0 intro') +
    `<w:tbl><w:tblGrid><w:gridCol w:w="4000"/><w:gridCol w:w="4000"/></w:tblGrid>` +
    `<w:tr><w:tc>${para('P1 cell A')}</w:tc><w:tc>${para('P2 cell B')}</w:tc></w:tr></w:tbl>` +
    `<w:sdt><w:sdtContent>${para('P3 in content control')}</w:sdtContent></w:sdt>` +
    `<w:p><w:r><w:t>P4 before break</w:t></w:r><w:r><w:br w:type="page"/><w:t>still P4</w:t></w:r></w:p>` +
    para('P5 Signature:') +
    `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>` +
    `</w:body></w:document>`);
  return zip.generateAsync({ type: 'uint8array' });
}

// 1x1 transparent PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

(async () => {
  const input = await sampleDocx();

  // The viewer tags paragraphs in docx-preview's parse tree; the numbers must agree with docx-edit's XML walk.
  global.DOMParser = DOMParser;
  global.XMLSerializer = XMLSerializer;
  global.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
  // xmldom lacks firstElementChild, which docx-preview uses.
  const nodeProto = Object.getPrototypeOf(Object.getPrototypeOf(new DOMParser().parseFromString('<a/>', 'application/xml')));
  Object.defineProperty(nodeProto, 'firstElementChild', {
    get() { for (let c = this.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) return c; return null; },
  });
  const docx = require('docx-preview');
  const parsed = await docx.parseAsync(input, {});
  tagParagraphs(parsed);
  const tagged = [];
  (function find(n) {
    if (n.type === 'paragraph' && /\bpv-para-\d+\b/.test(n.className)) {
      const text = [];
      (function collect(c) { for (const k of c.children || []) { if (k.type === 'text') text.push(k.text); collect(k); } })(n);
      tagged[Number(n.className.match(/\bpv-para-(\d+)\b/)[1])] = text.join('').slice(0, 2);
    }
    for (const c of n.children || []) find(c);
  })(parsed.documentPart.body);
  assert.deepStrictEqual(tagged, ['P0', 'P1', 'P2', 'P3', 'P4', 'P5']);

  const out = await applyStamps(input, [
    { paraIndex: 4, x: 10, y: -4, w: 180, h: 60, png: PNG },
    { paraIndex: 2, x: 0, y: 0, w: 50, h: 20, png: PNG },
  ], { JSZip, DOMParser, XMLSerializer });

  const zip = await JSZip.loadAsync(out);
  const xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const ps = Array.from(doc.getElementsByTagNameNS(W, 'p'));
  const withDrawing = ps.filter((p) => p.getElementsByTagNameNS(W, 'drawing').length);
  const textOf = (p) => Array.from(p.getElementsByTagNameNS(W, 't')).map((t) => t.textContent).join('');
  assert.deepStrictEqual(withDrawing.map(textOf).sort(), ['P2 cell B', 'P4 before breakstill P4']);
  assert.match(xml, /<wp:positionH[^>]*><wp:posOffset>95250</);    // 10px
  assert.match(xml, /<wp:positionV[^>]*><wp:posOffset>-38100</);   // -4px
  assert.match(xml, /cx="1714500" cy="571500"/);                   // 180 x 60 px

  const rels = await zip.file('word/_rels/document.xml.rels').async('string');
  assert.strictEqual((rels.match(/relationships\/image/g) || []).length, 2);
  assert.ok(zip.file('word/media/stamp1.png') && zip.file('word/media/stamp2.png'));
  assert.match(await zip.file('[Content_Types].xml').async('string'), /Extension="png"/);

  // The saved file must still open in the viewer, showing both images.
  const reparsed = await docx.parseAsync(out, {});
  const drawings = JSON.stringify(reparsed.documentPart.body, (k, v) => (k === 'parent' ? undefined : v)).match(/"type":"image"/g) || [];
  assert.strictEqual(drawings.length, 2);

  // Some generators name the main part differently; the root rels point to it.
  const renamed = await JSZip.loadAsync(await applyStamps(await sampleDocx('word/document2.xml'), [
    { paraIndex: 0, x: 0, y: 0, w: 10, h: 10, png: PNG },
  ], { JSZip, DOMParser, XMLSerializer }));
  assert.ok(!renamed.file('word/document.xml'));
  assert.match(await renamed.file('word/document2.xml').async('string'), /<w:drawing>/);
  assert.match(await renamed.file('word/_rels/document2.xml.rels').async('string'), /media\/stamp1\.png/);
  assert.ok(renamed.file('word/media/stamp1.png'));

  // Word's Strict format goes by other names, and says so instead of failing on them.
  const strict = await JSZip.loadAsync(input);
  strict.file('word/document.xml', (await strict.file('word/document.xml').async('string')).replace(W, 'http://purl.oclc.org/ooxml/wordprocessingml/main'));
  await assert.rejects(applyStamps(await strict.generateAsync({ type: 'uint8array' }), [{ paraIndex: 0, x: 0, y: 0, w: 10, h: 10, png: PNG }], { JSZip, DOMParser, XMLSerializer }), /Strict format/);
  console.log('ok: stamps anchored to the right paragraphs; package valid; reopens with 2 images');
})();
