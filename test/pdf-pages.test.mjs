// Deleting, moving and turning pages of a PDF: the others stay as they were, and nothing of a
// deleted page is left in the file: its text, notes, form fields, bookmarks or tags. Reads the saved PDF back
// with pdf.js to check, and looks through every object in it.
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const lib = require('pdf-lib');
const { PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream, degrees } = lib;
const { arrangePages } = require('../src/renderer/pdf-pages.js');
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url).href;

const N = PDFName.of;
const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];

// Five pages, each with a word, a note, a text field and a bookmark, and a tag with the word in it.
async function sample() {
  const doc = await PDFDocument.create();
  const { context, catalog } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const both = form.createTextField('both');  // on the first two pages
  both.setText('shared');
  const pages = WORDS.map((word, i) => {
    const page = doc.addPage([400, 500 + i]);
    page.drawText('text-' + word, { x: 40, y: 400, font });
    page.setRotation(degrees(i === 3 ? 90 : 0));
    const field = form.createTextField('field-' + word);
    field.setText('typed-' + word);
    field.addToPage(page, { x: 40, y: 300, width: 100, height: 20 });
    if (i < 2) both.addToPage(page, { x: 40, y: 200, width: 100, height: 20 });
    page.node.addAnnot(context.register(context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [10, 10, 30, 30], Contents: PDFString.of('note-' + word) })));
    return page;
  });
  // The first page links to the second.
  pages[0].node.addAnnot(context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: [pages[1].ref, 'Fit'] })));

  // Bookmarks: alpha, bravo (over charlie), delta by name, echo by an action.
  const refs = WORDS.map(() => context.nextRef()), root = context.nextRef();
  const top = [0, 1, 3, 4];
  const item = (i, more) => context.assign(refs[i], context.obj({ Title: PDFString.of('mark-' + WORDS[i]), ...more }));
  const beside = (i) => { const at = top.indexOf(i); return { Parent: root, ...(at > 0 && { Prev: refs[top[at - 1]] }), ...(at < 3 && { Next: refs[top[at + 1]] }) }; };
  item(0, { ...beside(0), Dest: [pages[0].ref, 'Fit'] });
  item(1, { ...beside(1), Dest: [pages[1].ref, 'Fit'], First: refs[2], Last: refs[2], Count: 1 });
  item(2, { Parent: refs[1], Dest: [pages[2].ref, 'Fit'] });
  item(3, { ...beside(3), Dest: PDFString.of('to-delta') });
  item(4, { ...beside(4), A: { S: 'GoTo', D: [pages[4].ref, 'Fit'] } });
  context.assign(root, context.obj({ Type: 'Outlines', First: refs[0], Last: refs[4], Count: 5 }));
  catalog.set(N('Outlines'), root);
  catalog.set(N('Names'), context.obj({ Dests: { Names: [PDFString.of('to-delta'), [pages[3].ref, 'Fit']] } }));
  catalog.set(N('OpenAction'), context.obj([pages[1].ref, 'Fit']));
  catalog.set(N('PageLabels'), context.obj({ Nums: [0, { S: 'r' }, 2, { S: 'D' }] }));  // i, ii, 1, 2, 3

  const tags = context.nextRef();
  const kids = pages.map((p, i) => context.register(context.obj({ Type: 'StructElem', S: 'P', P: tags, Pg: p.ref, K: 0, ActualText: PDFHexString.fromText('tag-' + WORDS[i]) })));
  context.assign(tags, context.obj({ Type: 'StructTreeRoot', K: kids, ParentTree: { Nums: kids.flatMap((k, i) => [i, [k]]) } }));
  catalog.set(N('StructTreeRoot'), tags);
  return doc.save();
}

// Everything in a PDF as text, with its streams unpacked and its strings read.
async function insides(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  let all = '';
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    all += (o instanceof PDFRawStream ? o.dict + '\n' + Buffer.from(decodePDFRawStream(o).decode()).toString('latin1') : o.toString()) + '\n';
  }
  return all + all.replace(/<([0-9A-Fa-f\s]+)>/g, (_m, hex) => Buffer.from(hex.replace(/\s/g, ''), 'hex').toString('latin1').replaceAll('\0', ''));
}

const read = (data) => pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
async function arranged(bytes, order, turns) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  arrangePages(lib, doc, order, turns);
  return doc.save();
}
async function without(bytes, indexes) {
  const count = (await PDFDocument.load(bytes)).getPageCount();
  return arranged(bytes, Array.from({ length: count }, (_v, i) => i).filter((i) => !indexes.includes(i)));
}
async function wordsOf(pdf) {
  const words = [];
  for (let i = 1; i <= pdf.numPages; i++) words.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => t.str).join(''));
  return words;
}
const marksOf = (items) => (items || []).map((m) => (m.items.length ? [m.title, marksOf(m.items)] : m.title));

const src = await sample();
const before = await insides(src);
for (const word of WORDS) for (const what of ['text-' + word, 'typed-' + word, 'note-' + word, 'mark-' + word, 'tag-' + word]) assert(before.includes(what), `the sample has ${what}`);

{
  const saved = await without(src, [1, 3]);
  const pdf = await read(saved);
  assert.deepEqual(await wordsOf(pdf), ['text-alpha', 'text-charlie', 'text-echo'], 'the other pages stay, in order');
  assert.equal((await pdf.getPage(3)).view[3], 504, 'at their own size');
  const inside = await insides(saved);
  for (const word of ['bravo', 'delta']) {
    for (const what of ['text-' + word, 'typed-' + word, 'field-' + word, 'note-' + word, 'tag-' + word]) assert(!inside.includes(what), `${what} is out of the file`);
  }
  for (const word of ['alpha', 'charlie', 'echo']) {
    for (const what of ['text-' + word, 'typed-' + word, 'note-' + word, 'mark-' + word, 'tag-' + word]) assert(inside.includes(what), `${what} is still there`);
  }
  // Bravo's bookmark stays as the heading of charlie's; delta's, which went by a name, is gone.
  assert.deepEqual(marksOf(await pdf.getOutline()), ['mark-alpha', ['mark-bravo', ['mark-charlie']], 'mark-echo']);
  assert.deepEqual(await pdf.getPageLabels(), ['i', '1', '3'], 'pages keep the numbers they had');
  assert.equal(await pdf.getOpenAction(), null, 'it no longer opens at a page that went');
  assert.deepEqual([...(await pdf.getFieldObjects()).keys()].sort(), ['both', 'field-alpha', 'field-charlie', 'field-echo']);
  console.log('ok - deleted pages leave nothing behind, and the others stay as they were');
}

{
  const pdf = await read(await without(src, [0, 1, 2, 3]));
  assert.deepEqual(await wordsOf(pdf), ['text-echo']);
  assert.deepEqual(marksOf(await pdf.getOutline()), ['mark-echo']);
  assert.deepEqual([...(await pdf.getFieldObjects()).keys()], ['field-echo'], 'a field goes with the last of its boxes');
  console.log('ok - all but one page can go');
}

{
  // A picture on two pages stays while one of them does, and goes with the last.
  const doc = await PDFDocument.create();
  const png = await doc.embedPng(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwnwEJMOIUAAD8Ag3xl3mQ5gAAAABJRU5ErkJggg==', 'base64'));
  for (let i = 0; i < 3; i++) { const p = doc.addPage(); if (i < 2) p.drawImage(png); }
  const bytes = await doc.save();
  assert((await insides(await without(bytes, [0]))).includes('/Subtype /Image'));
  assert(!(await insides(await without(bytes, [0, 1]))).includes('/Subtype /Image'));
  console.log('ok - what pages share stays while one of them does');
}

{
  const doc = await PDFDocument.load(src);
  assert.throws(() => arrangePages(lib, doc, []), /at least one page/);
  assert.equal(doc.getPageCount(), 5, 'and nothing was changed');
  console.log('ok - the last page can\'t be deleted');
}

{
  const saved = await arranged(src, [4, 0, 3, 1, 2], [90, 0, 0, 180, 0]);
  const pdf = await read(saved);
  assert.deepEqual(await wordsOf(pdf), ['echo', 'alpha', 'delta', 'bravo', 'charlie'].map((w) => 'text-' + w));
  const shown = [];
  for (let i = 1; i <= 5; i++) { const p = await pdf.getPage(i); shown.push([p.view[3], p.rotate]); }
  assert.deepEqual(shown, [[504, 0], [500, 90], [503, 270], [501, 0], [502, 0]], 'each keeps its size, and a turn adds to the one it had');
  const inside = await insides(saved);
  for (const word of WORDS) for (const what of ['text-' + word, 'typed-' + word, 'note-' + word, 'mark-' + word, 'tag-' + word]) assert(inside.includes(what), `${what} is still there`);
  // Bookmarks, by page, by name and by an action, and a link lead to the pages they did.
  const at = async (dest) => (await pdf.getPageIndex((typeof dest === 'string' ? await pdf.getDestination(dest) : dest)[0]));
  const marks = {};
  for (const m of (await pdf.getOutline()).flatMap((o) => [o, ...o.items])) marks[m.title] = await at(m.dest);
  assert.deepEqual(marks, { 'mark-alpha': 1, 'mark-bravo': 3, 'mark-charlie': 4, 'mark-delta': 2, 'mark-echo': 0 });
  const link = (await (await pdf.getPage(2)).getAnnotations()).find((a) => a.subtype === 'Link');
  assert.equal(await at(link.dest), 3);
  assert.deepEqual(await pdf.getPageLabels(), ['3', 'i', '2', 'ii', '1'], 'pages take their numbers along');
  const fields = await pdf.getFieldObjects();
  assert.deepEqual(fields.get('field-echo').map((f) => f.page).filter((n) => n >= 0), [0]);
  console.log('ok - moved and turned pages keep all they had, and links still reach them');
}

{
  // Two branches of the page tree, each with the size and turn of its pages, as many programs write them.
  const doc = await PDFDocument.create();
  const { context, catalog } = doc;
  const root = catalog.get(N('Pages'));
  const branch = (MediaBox, Rotate) => {
    const ref = context.nextRef();
    const Kids = [0, 1].map(() => context.register(context.obj({ Type: 'Page', Parent: ref })));
    return context.assign(ref, context.obj({ Type: 'Pages', Parent: root, Count: 2, Kids, MediaBox, Rotate, Resources: {} })) || ref;
  };
  context.lookup(root).set(N('Kids'), context.obj([branch([0, 0, 100, 200], 0), branch([0, 0, 300, 400], 90)]));
  context.lookup(root).set(N('Count'), context.obj(4));
  const bytes = await doc.save({ addDefaultPage: false });
  const pdf = await read(await arranged(bytes, [3, 0, 2], [0, 0, 90]));
  const shown = [];
  for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i); shown.push([p.view[2], p.view[3], p.rotate]); }
  assert.deepEqual(shown, [[300, 400, 90], [100, 200, 0], [300, 400, 180]]);
  console.log('ok - a page that takes its size and turn from the page tree keeps them when it moves');
}

{
  // A PDF that opens at its first page opens at the one that's first now.
  const doc = await PDFDocument.create();
  const pages = [doc.addPage(), doc.addPage()];
  doc.catalog.set(N('OpenAction'), doc.context.obj([pages[0].ref, 'Fit']));
  const bytes = await doc.save();
  assert.equal(await (await read(await arranged(bytes, [1, 0]))).getOpenAction(), null);
  assert(await (await read(await arranged(bytes, [0, 1], [90]))).getOpenAction());
  console.log('ok - it still opens at its first page');
}
