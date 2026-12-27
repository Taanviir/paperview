// What's put on a PDF's page lands where it was on the screen, also when the page is turned.
// node test/pdf-write.test.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const lib = require('pdf-lib');
const { writer } = require('../src/renderer/pdf-write.js');
const { PDFDocument, StandardFonts, degrees } = lib;
const SCALE = 96 / 72;
const stream = (page) => page.node.normalizedEntries().Contents.asArray().map((r) => page.doc.context.lookup(r)).map((c) => Buffer.from(lib.decodePDFRawStream(c).decode()).toString('latin1')).join('\n');
const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const open = (bytes) => getDocument({ data: new Uint8Array(bytes), verbosity: 0, disableFontFace: true }).promise;

// A page turned that way, cropped, and how the screen sees it.
async function turned(angle) {
  const doc = await PDFDocument.create(), page = doc.addPage([400, 300]);
  page.setCropBox(10, 20, 380, 260);
  page.setRotation(degrees(angle));
  const again = await PDFDocument.load(await doc.save());
  const viewport = (await (await open(await again.save())).getPage(1)).getViewport({ scale: SCALE });
  return { doc: again, page: again.getPage(0), viewport, write: writer(lib, again) };
}
const near = (a, b, what, by = 1) => a.forEach((v, i) => assert(Math.abs(v - b[i]) < by, `${what}: ${a} is not ${b}`));

for (const angle of [0, 90, 180, 270]) {
  const { doc, page, viewport, write } = await turned(angle);
  const spot = { x: 40, y: 60, w: 120, h: 30 };
  write.field(page, viewport, { ...spot, field: 'text', name: 'Name' });
  write.link(page, viewport, { ...spot, y: 100, url: 'https://example.com/a?b=(c)' });
  write.link(page, viewport, { ...spot, y: 140, toPage: 1 });

  // Text that was set on a page of its own, with the copy that others read.
  const set = await PDFDocument.create(), font = await set.embedFont(StandardFonts.Helvetica);
  const sheet = set.addPage([(120 + 20) / SCALE, (30 + 20) / SCALE]);
  sheet.drawText('shown', { x: 10 / SCALE, y: (10 + 8) / SCALE, size: 15, font });
  const [typeset] = await doc.embedPages((await PDFDocument.load(await set.save())).getPages());
  const chars = [...'مرحبا'].reverse().map((ch, i) => ({ ch, x: i * 10, w: 10 }));
  await write.text(page, viewport, { ...spot, y: 180, text: 'مرحبا', size: 20, margin: 10, lines: [{ base: 22, chars }] }, typeset);
  write.shape(page, viewport, { ...spot, y: 220, kind: 'box', shape: 'rect', line: '#ff0000', fill: '', lineWidth: 2 });
  await write.picture(page, viewport, { ...spot, y: 20, h: 20, bytes: DOT });

  const seen = await (await open(await doc.save({ updateFieldAppearances: false }))).getPage(1), view = seen.getViewport({ scale: SCALE });
  assert.deepEqual([view.width, view.height], [viewport.width, viewport.height]);
  const all = await seen.getAnnotations(), notes = [all.find((a) => a.fieldName), all.find((a) => a.url), all.find((a) => a.dest)];
  const at = ({ rect }) => { const [a, b] = view.convertToViewportPoint(rect[0], rect[1]), [c, d] = view.convertToViewportPoint(rect[2], rect[3]); return [Math.min(a, c), Math.min(b, d), Math.abs(a - c), Math.abs(b - d)]; };
  near(at(notes[0]), [40, 60, 120, 30], `the field at ${angle}`, 1.6);
  near(at(notes[1]), [40, 100, 120, 30], `the link at ${angle}`);
  assert.equal(notes[0].fieldName, 'Name');
  assert.equal(notes[0].rotation || 0, angle);
  assert.equal(new URL(notes[1].url).search, '?b=%28c%29');
  assert(notes[2], 'the link to a page');

  const { items } = await seen.getTextContent(), arabic = items.filter((i) => /\p{Script=Arabic}/u.test(i.str));
  assert.equal(arabic.map((i) => i.str).join(''), 'مرحبا');
  const [x, y] = view.convertToViewportPoint(arabic[0].transform[4], arabic[0].transform[5]);
  assert(x > 35 && x < 95 && Math.abs(y - 202) < 1.5, `the text at ${angle}: ${x} ${y}`);
  assert(!items.some((i) => i.str.includes('shown')), 'only the copy is read');
}
console.log('ok - fields, links and text land where they were, on pages turned any way');

{
  const { doc, page, viewport, write } = await turned(0);
  for (const s of [{ field: 'text', name: 'a.b' }, { field: 'text', name: 'a b' }, { field: 'lines', name: 'More', needed: true }, { field: 'tick', name: 'Yes' }, { field: 'list', name: 'Pick', options: ['One', 'أحمر'] }]) {
    write.field(page, viewport, { x: 20, y: 20, w: 100, h: 20, ...s });
  }
  const form = (await PDFDocument.load(await doc.save({ updateFieldAppearances: false }))).getForm();
  assert.deepEqual(form.getFields().map((f) => f.getName()), ['a b', 'a b (2)', 'More', 'Yes', 'Pick']);
  assert(form.getTextField('More').isMultiline() && form.getTextField('More').isRequired());
  assert(!form.getCheckBox('Yes').isChecked());
  assert.deepEqual(form.getDropdown('Pick').getOptions(), ['One', 'أحمر']);
  console.log('ok - every kind of field, each with a name of its own');
}

{
  const { page, viewport, write } = await turned(0);
  write.shape(page, viewport, { x: 20, y: 20, w: 100, h: 40, kind: 'box', shape: 'rect', line: '#ff0000', lineWidth: 4, outline: false, fill: '#ffffff' });
  const drawn = stream(page);
  assert.match(drawn, /1 1 1 rg\n0 0 100 40 re f/);
  assert(!/RG|\bB\b/.test(drawn), 'no line around it');
  console.log('ok - a box without an outline is only filled, to its edges');
}
