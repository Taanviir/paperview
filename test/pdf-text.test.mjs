// Text taken out of a PDF is gone from the file, and what's around it stays where it was.
// node test/pdf-text.test.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const lib = require('pdf-lib');
const { commands, eraseText } = require('../src/renderer/pdf-text.js');
const { PDFDocument, PDFName, StandardFonts, degrees } = lib;

const read = async (bytes, page = 1) => {
  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0, disableFontFace: true }).promise;
  const { items } = await (await pdf.getPage(page)).getTextContent();
  return items.filter((i) => i.str.trim()).map((i) => ({ text: i.str, x: Math.round(i.transform[4]), y: Math.round(i.transform[5]), w: i.width }));
};
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const sample = async (draw) => {
  const doc = await PDFDocument.create(), page = doc.addPage([400, 300]);
  await draw(page, await doc.embedFont(StandardFonts.Helvetica), doc);
  return PDFDocument.load(await doc.save());
};

{
  const doc = await sample((page, font) => ['first line', 'second line', 'third line'].forEach((t, i) => page.drawText(t, { x: 40, y: 200 - i * 20, size: 12, font })));
  assert.equal(eraseText(lib, doc, 0, [box(39, 181, 100, 8)]), 'second line'.length);
  assert.deepEqual((await read(await doc.save())).map((i) => [i.text, i.x, i.y]), [['first line', 40, 200], ['third line', 40, 160]]);
  console.log('ok - a line goes, and those above and below stay');
}

{
  const doc = await sample((page, font) => page.drawText('keep THIS keep', { x: 40, y: 200, size: 20, font }));
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  const from = 40 + font.widthOfTextAtSize('keep ', 20), wide = font.widthOfTextAtSize('THIS', 20);
  const [was] = await read(await doc.save());
  assert.equal(eraseText(lib, doc, 0, [box(from - 1, 202, wide + 1, 10)]), 4);
  const left = await read(await doc.save());
  assert.equal(left.map((i) => i.text.trim()).join(' '), 'keep keep');
  assert(Math.abs(left.at(-1).x + left.at(-1).w - (was.x + was.w)) < 1, 'the last word is where it was');
  console.log('ok - a word in the middle of a line goes, and the rest of the line stays in place');
}

{
  // A stamp used on two pages: only the one on this page changes.
  const inner = await PDFDocument.create(), sheet = inner.addPage([200, 50]);
  sheet.drawText('stamped', { x: 10, y: 20, size: 12 });
  const doc = await PDFDocument.create(), [stamp] = await doc.embedPdf(await inner.save());
  for (let i = 0; i < 2; i++) doc.addPage([400, 300]).drawPage(stamp, { x: 100, y: 100 });
  const again = await PDFDocument.load(await doc.save());
  assert.equal(eraseText(lib, again, 0, [box(105, 118, 100, 12)]), 7);
  const bytes = await again.save();
  assert.deepEqual([(await read(bytes)).length, (await read(bytes, 2)).length], [0, 1]);
  console.log('ok - text inside a form goes from this page only');
}

{
  const doc = await sample((page, font) => page.drawText('slanted', { x: 100, y: 100, size: 12, font, rotate: degrees(90) }));
  assert.equal(eraseText(lib, doc, 0, [box(92, 99, 7, 60)]), 7);
  assert.deepEqual(await read(await doc.save()), []);
  console.log('ok - text that runs upwards');
}

{
  const doc = await sample((page, font) => page.drawText('stays', { x: 40, y: 200, size: 12, font })), page = doc.getPage(0);
  const was = page.node.get(PDFName.of('Contents')).toString();
  assert.equal(eraseText(lib, doc, 0, [box(300, 10, 50, 10)]), 0);
  assert.equal(page.node.get(PDFName.of('Contents')).toString(), was);
  console.log('ok - a page with nothing to take out is left alone');
}

{
  const text = 'BT (a \\) b) Tj <4142> Tj [(x) -20 (y)] TJ ET BI /W 1 /H 1 ID \x01EI\x02 EI Q';
  const names = [...commands(Uint8Array.from(text, (c) => c.charCodeAt(0)))].map((c) => c.op);
  assert.deepEqual(names.filter((n) => ['BT', 'Tj', 'TJ', 'ET', 'Q'].includes(n)), ['BT', 'Tj', 'Tj', 'TJ', 'ET', 'Q']);
  console.log('ok - commands are read past brackets in text and pictures in the page');
}

{
  const doc = await sample((page, font) => page.drawText('one', { x: 40, y: 200, size: 12, font })), page = doc.getPage(0);
  page.drawText('two', { x: 40, y: 150, size: 12 });
  assert.equal(eraseText(lib, doc, 0, [box(39, 149, 60, 60)]), 6);
  const font = page.node.newFontDictionary('Later', (await doc.embedFont(StandardFonts.Helvetica)).ref);
  page.node.addContentStream(doc.context.register(doc.context.flateStream(`BT ${font} 12 Tf 40 150 Td (three) Tj ET`)));
  assert.deepEqual((await read(await doc.save())).map((i) => [i.text, i.x, i.y]), [['three', 40, 150]]);
  console.log('ok - text added since goes too, and more can be written after');
}
