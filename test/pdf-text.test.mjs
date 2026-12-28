// Text taken out of a PDF is gone from the file, and what's around it stays where it was.
// node test/pdf-text.test.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const lib = require('pdf-lib');
const { commands, eraseText } = require('../src/renderer/pdf-text.js');
const { dropUnused, eraseNotes } = require('../src/renderer/pdf-pages.js');
const { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream, degrees } = lib;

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

// Everything in a saved PDF as text, with its streams unpacked and its strings read.
async function insides(bytes) {
  const { context } = await PDFDocument.load(bytes, { updateMetadata: false });
  const all = context.enumerateIndirectObjects().map(([, o]) => (o instanceof PDFRawStream ? o.dict + '\n' + Buffer.from(decodePDFRawStream(o).decode()).toString('latin1') : String(o))).join('\n');
  return all + all.replace(/<([0-9A-Fa-f]+)>/g, (_m, hex) => Buffer.from(hex, 'hex').toString('latin1').replaceAll('\0', ''));
}

{
  const doc = await sample((page, font) => { page.drawText('SECRET-4711', { x: 40, y: 200, size: 12, font }); page.drawText('stays', { x: 40, y: 100, size: 12, font }); });
  assert((await insides(await doc.save())).includes('SECRET-4711'), 'it can be found at all');
  eraseText(lib, doc, 0, [box(38, 194, 110, 18)]);
  // What's added after, in ways that pdf-lib writes only as it saves.
  const other = await sample((page, font) => page.drawText('from another', { x: 10, y: 10, size: 12, font }));
  const [sheet] = await doc.embedPages(other.getPages());
  doc.getPage(0).drawPage(sheet, { x: 100, y: 50 });
  doc.getPage(0).drawText('in Times', { x: 40, y: 80, size: 12, font: await doc.embedFont(StandardFonts.TimesRoman) });
  await dropUnused(lib, doc);
  const bytes = await doc.save(), all = await insides(bytes);
  assert(!all.includes('SECRET'), 'nothing in the file has it');
  assert(all.includes('stays') && all.includes('Times-Roman'));
  assert.deepEqual((await read(bytes)).map((i) => i.text).sort(), ['from another', 'in Times', 'stays']);
  console.log('ok - what was erased is nowhere in the saved file, and what was added is');
}

{
  // The words once more for screen readers: in the tag of the line, in the one around it, and in a list on the page.
  const doc = await sample((page, font, d) => {
    const { context } = d, name = page.node.newFontDictionary('F', font.ref).asString().slice(1);
    page.node.set(PDFName.of('Contents'), context.register(context.stream(`/P <</MCID 0>> BDC BT /${name} 12 Tf 40 200 Td (SECRET-1) Tj ET EMC /P <</MCID 1>> BDC BT /${name} 12 Tf 40 100 Td (stays) Tj ET EMC /Span /Words BDC BT /${name} 12 Tf 90 200 Td (SECRET-2) Tj ET EMC`)));
    page.node.Resources().set(PDFName.of('Properties'), context.obj({ Words: { ActualText: PDFString.of('SECRET-2') } }));
    const tag = (K, more) => context.register(context.obj({ Type: 'StructElem', S: 'P', Pg: page.ref, K, ...more }));
    const lines = [tag(0, { ActualText: PDFString.of('SECRET-1') }), tag([1], { ActualText: PDFString.of('stays, as a tag') })];
    d.catalog.set(PDFName.of('StructTreeRoot'), context.register(context.obj({ Type: 'StructTreeRoot', K: [tag([lines[0]], { Alt: PDFString.of('about SECRET-1') }), lines[1]] })));
  });
  assert.equal(eraseText(lib, doc, 0, [box(38, 194, 130, 18)]), 16);
  await dropUnused(lib, doc);
  const all = await insides(await doc.save());
  assert(!all.includes('SECRET'), 'nothing in the file has it');
  assert(all.includes('stays, as a tag'), 'what others say stays');
  console.log('ok - it goes from what screen readers are told too');
}

{
  // Under a cover, pictures, fields and notes go too, and nothing of them stays in the file.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const make = () => sample(async (page, font, doc) => {
    page.drawImage(await doc.embedPng(png), { x: 40, y: 200, width: 100, height: 50 });
    const form = doc.getForm();
    for (const [name, y] of [['secret', 150], ['open', 40]]) { const f = form.createTextField(name); f.addToPage(page, { x: 40, y, width: 100, height: 20 }); f.setText(`${name} value`); }
    const note = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [200, 150, 220, 170], Contents: PDFString.of('a secret note') }));
    const answer = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [300, 20, 320, 40], Contents: PDFString.of('a secret answer'), IRT: note }));
    page.node.addAnnot(note);
    page.node.addAnnot(answer);
  });
  const covered = async (spot) => {
    const doc = await make(), cover = {}, gone = new Set();
    eraseText(lib, doc, 0, [spot], cover);
    eraseNotes(lib, doc, 0, [spot], gone);
    await dropUnused(lib, doc, gone);
    const again = await PDFDocument.load(await doc.save({ useObjectStreams: false }), { updateMetadata: false });
    const all = again.context.enumerateIndirectObjects().map(([, o]) => (o instanceof PDFRawStream ? `${o.dict} ${/Image/.test(o.dict) ? '' : Buffer.from(decodePDFRawStream(o).decode())}` : String(o))).join('\n');
    const says = (text) => all.includes(text) || all.includes(Buffer.from(text).toString('hex').toUpperCase());
    return { partly: Boolean(cover.partly), picture: /Subtype \/Image/.test(all), fields: again.getForm().getFields().map((f) => f.getName()), left: ['secret value', 'a secret note', 'a secret answer', 'open value'].filter(says) };
  };
  assert.deepEqual(await covered(box(300, 250, 20, 20)), { partly: false, picture: true, fields: ['secret', 'open'], left: ['secret value', 'a secret note', 'a secret answer', 'open value'] });
  assert.deepEqual(await covered(box(30, 140, 220, 120)), { partly: false, picture: false, fields: ['open'], left: ['open value'] });
  assert.deepEqual(await covered(box(60, 210, 20, 20)), { partly: true, picture: true, fields: ['secret', 'open'], left: ['secret value', 'a secret note', 'a secret answer', 'open value'] });
  assert.deepEqual((await covered(box(130, 160, 100, 5))).fields, ['open'], 'a field covered in part goes whole');
  assert.equal((await covered(box(140, 200, 20, 50))).partly, false, 'beside a picture isn\'t on it');
  console.log('ok - pictures, fields and notes under a cover are out of the file');
}
