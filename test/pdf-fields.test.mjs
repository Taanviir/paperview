// Fields that the PDF's fonts can't show get a picture, the right way up, and keep their text.
// node test/pdf-fields.test.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const lib = require('pdf-lib');
const { blankFields, setPicture, drawnByOthers, keepPictures } = require('../src/renderer/pdf-fields.js');
const { PDFDocument, PDFName, PDFBool, decodePDFRawStream } = lib;
const N = (name) => PDFName.of(name);
const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Two fields, the first with nothing to show, and their boxes' ids as PDF.js writes them.
async function sample() {
  const doc = await PDFDocument.create(), page = doc.addPage([300, 300]), form = doc.getForm();
  for (const [name, y] of [['blank', 200], ['shown', 100]]) {
    const field = form.createTextField(name);
    field.setText('text');
    field.addToPage(page, { x: 50, y, width: 200, height: 20, borderWidth: 0 });
  }
  const again = await PDFDocument.load(await doc.save());
  const ids = again.getPage(0).node.Annots().asArray().map((ref) => `${ref.objectNumber}R`);
  const box = (d, i) => d.context.lookup(d.getPage(0).node.Annots().get(i));
  box(again, 0).delete(N('AP'));
  again.catalog.lookup(N('AcroForm')).set(N('NeedAppearances'), PDFBool.True);
  return { doc: again, ids, box };
}

{
  const { doc, ids, box } = await sample();
  assert.deepEqual(blankFields(lib, doc, ids), [ids[0]]);
  await setPicture(lib, doc, ids[0], { png: DOT, fill: [255, 255, 255], line: [0, 51, 255], lineWidth: 2 });
  assert.deepEqual(blankFields(lib, doc, ids), []);
  assert(drawnByOthers(lib, doc));
  keepPictures(lib, doc);

  const saved = await PDFDocument.load(await doc.save());
  assert(!drawnByOthers(lib, saved), 'other programs show the picture, not their own drawing');
  assert.equal(saved.getForm().getTextField('blank').getText(), 'text', 'the text stays');
  const look = box(saved, 0).lookup(N('AP')).lookup(N('N'));
  assert.equal(String(look.dict.get(N('BBox'))), '[ 0 0 200 20 ]');
  const draw = Buffer.from(look.getContents()).toString();
  assert.match(draw, /q 1 1 1 rg 0 0 200 20 re f Q\nq 0 0\.2 1 RG 2 w 1 1 198 18 re S Q\n\/Tx BMC q 200 0 0 20 0 0 cm \/Text Do Q EMC/);
  const image = look.dict.lookup(N('Resources')).lookup(N('XObject')).lookup(N('Text'));
  assert.equal(String(image.dict.get(N('Subtype'))), '/Image');
  assert(decodePDFRawStream(image).decode().length, 'the picture is in the file');
  console.log('ok - a field its font can\'t show gets a picture, and keeps its text');
}

{
  // A box turned on its side: what's in it is as long as the box is high.
  for (const [turn, bbox, matrix] of [[90, '[ 0 0 20 200 ]', '[ 0 1 -1 0 200 0 ]'], [180, '[ 0 0 200 20 ]', '[ -1 0 0 -1 200 20 ]'], [270, '[ 0 0 20 200 ]', '[ 0 -1 1 0 0 20 ]']]) {
    const { doc, ids, box } = await sample();
    await setPicture(lib, doc, ids[0], { png: DOT, turn });
    const { dict } = box(doc, 0).lookup(N('AP')).lookup(N('N'));
    assert.deepEqual([String(dict.get(N('BBox'))), String(dict.get(N('Matrix')))], [bbox, matrix], `turned ${turn}`);
  }
  const { doc } = await sample();
  assert.deepEqual(blankFields(lib, doc, ['9999R', 'pdfjs_internal']), ['9999R', 'pdfjs_internal']);
  console.log('ok - a field turned on its side gets its picture turned too');
}
