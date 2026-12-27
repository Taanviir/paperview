// Deleting, moving, turning and adding pages of a PDF: the others stay as they were, and nothing of a
// deleted page is left in the file: its text, notes, form fields, bookmarks or tags. Reads the saved PDF back
// with pdf.js to check, and looks through every object in it.
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const lib = require('pdf-lib');
const { PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream, degrees } = lib;
const { arrangePages, buildPdf } = require('../src/renderer/pdf-pages.js');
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

// And what the file starts with, which can be outside of any object.
const everything = async (bytes) => (await insides(bytes)) + (await PDFDocument.load(bytes, { updateMetadata: false })).catalog;

const read = (data) => pdfjs.getDocument({ data: new Uint8Array(data), disableFontFace: true, verbosity: 0 }).promise;
async function arranged(bytes, order, turns) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  arrangePages(lib, doc, order, turns);
  return doc.save();
}
async function without(bytes, indexes) {
  const count = (await PDFDocument.load(bytes)).getPageCount();
  return arranged(bytes, Array.from({ length: count }, (_v, i) => i).filter((i) => !indexes.includes(i)));
}
const eachPage = (pdf, read) => Promise.all(Array.from({ length: pdf.numPages }, async (_v, i) => read(await pdf.getPage(i + 1))));
const wordsOf = (pdf) => eachPage(pdf, async (p) => (await p.getTextContent()).items.map((t) => t.str).join(''));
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
  assert(!inside.includes('mark-delta'), 'the bookmark of a deleted page is out of the file');
  // Bravo's bookmark stays as the heading of charlie's; delta's, which went by a name, is gone.
  assert.deepEqual(marksOf(await pdf.getOutline()), ['mark-alpha', ['mark-bravo', ['mark-charlie']], 'mark-echo']);
  assert.deepEqual(await pdf.getPageLabels(), ['i', '1', '3'], 'pages keep the numbers they had');
  assert(!(await PDFDocument.load(saved)).catalog.has(N('OpenAction')), 'it no longer opens at a page that went');
  assert.deepEqual([...(await pdf.getFieldObjects()).keys()].sort(), ['both', 'field-alpha', 'field-charlie', 'field-echo']);
  console.log('ok - deleted pages leave nothing behind, and the others stay as they were');
}

{
  const pdf = await read(await without(src, [0, 1, 2, 3]));
  assert.deepEqual(await wordsOf(pdf), ['text-echo']);
  assert.deepEqual(marksOf(await pdf.getOutline()), ['mark-echo']);
  assert.deepEqual([...(await pdf.getFieldObjects()).keys()], ['field-echo'], 'a field goes with the last of its boxes');
  assert(!(await insides(await without(src, [4]))).includes('mark-echo'), 'so is the last bookmark, when its page goes');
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
  const shown = await eachPage(pdf, (p) => [p.view[3], p.rotate]);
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
  const shown = await eachPage(pdf, (p) => [p.view[2], p.view[3], p.rotate]);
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

// Three pages, with fields that go by the same names in each PDF, one of them on two pages; links from
// the first page to the second, by a name, and to the third; and a hidden layer.
async function part(who) {
  const doc = await PDFDocument.create();
  const { context, catalog } = doc;
  const form = doc.getForm(), both = form.createTextField('both'), name = form.createTextField('name');
  both.setText('both-' + who);
  name.setText('name-' + who);
  const pages = [1, 2, 3].map((n) => {
    const page = doc.addPage([300, 400 + n]);
    page.drawText(`${who}-${n}`, { x: 40, y: 300 });
    page.node.set(N('StructParents'), context.obj(n));
    if (n === 1) name.addToPage(page, { x: 40, y: 200, width: 100, height: 20 });
    if (n !== 2) both.addToPage(page, { x: 40, y: 100, width: 100, height: 20 });
    return page;
  });
  const link = (more) => pages[0].node.addAnnot(context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], ...more })));
  link({ Dest: PDFString.of('second') });
  link({ A: { S: 'GoTo', D: [pages[2].ref, 'Fit'] } });
  catalog.set(N('Names'), context.obj({ Dests: { Names: [PDFString.of('second'), [pages[1].ref, 'Fit']] } }));
  const layer = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('layer-' + who) }));
  catalog.set(N('OCProperties'), context.obj({ OCGs: [layer], D: { OFF: [layer], Order: [layer] } }));
  return doc.save();
}
const build = async (files, pages) => (await buildPdf(lib, files, pages.map(([file, at, turn = 0]) => ({ file, at, turn })))).save();
const boxesOf = (pdf) => eachPage(pdf, async (p) => (await p.getAnnotations()).filter((a) => a.subtype === 'Widget').map((a) => `${a.fieldName}=${a.fieldValue}`).sort());

{
  const [one, two] = [await part('one'), await part('two')];
  const saved = await build([one, two], [[1, 0], [0, 0], [1, 1, 90], [0, 1], [0, 2], [1, 2]]);
  const pdf = await read(saved);
  assert.deepEqual(await wordsOf(pdf), ['two-1', 'one-1', 'two-2', 'one-2', 'one-3', 'two-3']);
  assert.equal((await pdf.getPage(3)).rotate, 90);
  assert.deepEqual(await boxesOf(pdf), [['both (2)=both-two', 'name (2)=name-two'], ['both=both-one', 'name=name-one'], [], [], ['both=both-one'], ['both (2)=both-two']], 'fields with one name stay apart');
  // As another program finds them: in the form, where filling one in leaves the other.
  const again = await PDFDocument.load(saved), form = again.getForm();
  assert.deepEqual(form.getFields().map((f) => f.getName()).sort(), ['both', 'both (2)', 'name', 'name (2)']);
  form.getTextField('both (2)').setText('changed');
  assert.deepEqual((await boxesOf(await read(await again.save()))).flat(), ['both (2)=changed', 'name (2)=name-two', 'both=both-one', 'name=name-one', 'both=both-one', 'both (2)=changed']);
  const linksOn = async (n) => Promise.all((await (await pdf.getPage(n)).getAnnotations()).filter((a) => a.subtype === 'Link').map(async (a) => pdf.getPageIndex((typeof a.dest === 'string' ? await pdf.getDestination(a.dest) : a.dest)[0])));
  assert.deepEqual(await linksOn(1), [2, 5], 'links lead to the pages that came with them');
  assert.deepEqual(await linksOn(2), [3, 4]);
  const layers = await pdf.getOptionalContentConfig();
  assert.deepEqual([...layers].map(([, g]) => [g.name, g.visible]), [['layer-one', false], ['layer-two', false]], 'hidden layers stay hidden');
  const tagged = async (bytes) => (await insides(bytes)).match(/StructParents/g).length;
  assert.equal(await tagged(saved), await tagged(one), 'only the first PDF\'s pages have their tags');
  console.log('ok - pages of two PDFs go into one, with their fields, links and layers');
}

{
  const [one, two] = [await part('one'), await part('two')];
  const saved = await build([one, two], [[0, 0], [1, 2]]);
  const inside = await insides(saved);
  for (const what of ['one-2', 'one-3', 'two-1', 'two-2', 'name-two']) assert(!inside.includes(what), `${what} isn't in the file`);
  for (const what of ['one-1', 'two-3', 'both-two']) assert(inside.includes(what), `${what} is`);
  assert.deepEqual(await wordsOf(await read(await build([one, two], [[1, 1]]))), ['two-2'], 'none need be of the first');
  // Into one without a form, and the same PDF twice.
  const plain = await PDFDocument.create();
  plain.addPage();
  assert.deepEqual(await boxesOf(await read(await build([await plain.save(), one, one], [[0, 0], [1, 0], [2, 0]]))), [[], ['both=both-one', 'name=name-one'], ['both (2)=both-one', 'name (2)=name-one']]);
  console.log('ok - of pages that weren\'t added, nothing comes along');
}

// The names links can lead to are often headings.
{
  const bytes = await (async () => {
    const doc = await PDFDocument.create(), { context, catalog } = doc;
    const pages = ['one', 'two'].map((word) => { const page = doc.addPage(); page.drawText(word); return page; });
    const names = ['heading-one', 'heading-two'].map((name, i) => [PDFString.of(name), context.obj({ D: [pages[i].ref, 'Fit'] })]);
    // As big PDFs have them: in branches, each with its first and last name.
    const branch = context.register(context.obj({ Names: names.flat(), Limits: [names[0][0], names[1][0]] }));
    catalog.set(N('Names'), context.obj({ Dests: { Kids: [branch] } }));
    catalog.set(N('Dests'), context.obj({ 'older-one': [pages[0].ref, 'Fit'], 'older-two': [pages[1].ref, 'Fit'] }));
    const link = (more) => pages[0].node.addAnnot(context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], ...more })));
    link({ Dest: PDFString.of('heading-two') });
    link({ A: { S: 'GoTo', D: PDFString.of('heading-two') } });
    link({ Dest: PDFString.of('heading-one') });
    link({ A: { S: 'GoToR', F: PDFString.of('other.pdf'), D: PDFString.of('older-two') } });
    return doc.save();
  })();
  const inside = await everything(await without(bytes, [1]));
  assert(!/heading-two/.test(inside), 'the names of places on a deleted page go');
  assert(!inside.includes('/older-two') && inside.includes('(older-two)'), 'but not one in another file');
  const pdf = await read(await without(bytes, [1]));
  assert.deepEqual([...(await pdf.getDestinations()).keys()].sort(), ['heading-one', 'older-one']);
  assert.equal(await pdf.getPageIndex((await pdf.getDestination('heading-one'))[0]), 0);
  assert.match(await everything(await arranged(bytes, [1, 0])), /heading-two/, 'and stay when all pages do');
  console.log('ok - names of places on a deleted page go with it');
}

{
  // Bookmarks into another PDF, one with a bookmark to a page that goes under it, by a name this one has too.
  const doc = await PDFDocument.create(), { context, catalog } = doc;
  const [, two] = [doc.addPage(), doc.addPage()];
  catalog.set(N('Names'), context.obj({ Dests: { Names: [PDFString.of('chapter.2'), [two.ref, 'Fit']] } }));
  const [root, a, b, under] = [0, 0, 0, 0].map(() => context.nextRef());
  const other = { S: 'GoToR', F: PDFString.of('other.pdf'), D: PDFString.of('chapter.2') };
  context.assign(root, context.obj({ First: a, Last: b }));
  context.assign(a, context.obj({ Title: PDFString.of('mark-other'), Parent: root, Next: b, A: other }));
  context.assign(b, context.obj({ Title: PDFString.of('mark-heading'), Parent: root, Prev: a, First: under, Last: under, Count: 1, A: other }));
  context.assign(under, context.obj({ Title: PDFString.of('mark-under'), Parent: b, Dest: PDFString.of('chapter.2') }));
  catalog.set(N('Outlines'), root);
  const pdf = await read(await without(await doc.save(), [1]));
  assert.deepEqual((await pdf.getOutline())?.map((o) => [o.title, o.items.length]), [['mark-other', 0], ['mark-heading', 0]]);
  console.log('ok - bookmarks into another PDF stay, whatever its places are called');
}

{
  const doc = await PDFDocument.create();
  for (const word of ['one', 'two']) doc.addPage().drawText(word);
  await doc.attach(Buffer.from('attached'), 'salaries.txt', {});
  const bytes = await doc.save(), page = [{ file: 0, at: 0, turn: 0 }];
  const names = async (more) => [...((await (await read(await (await buildPdf(lib, [bytes], page, more)).save())).getAttachments()) || new Map()).keys()];
  assert.deepEqual(await names(), ['salaries.txt'], 'an edited copy keeps what is attached');
  assert.deepEqual(await names({ attachments: false }), []);
  assert(!(await everything(await (await buildPdf(lib, [bytes], page, { attachments: false })).save())).includes('salaries'));
  console.log('ok - an extracted page doesn\'t take along what is attached to the PDF');
}

{
  // A layer shown and one hidden, said in either way: all show but some, or none but some.
  const layered = async (who, base) => {
    const doc = await PDFDocument.create(), { context, catalog } = doc;
    doc.addPage().drawText(who);
    const [shown, hidden] = ['shown', 'hidden'].map((is) => context.register(context.obj({ Type: 'OCG', Name: PDFString.of(`${who} ${is}`) })));
    const D = base === 'OFF' ? { BaseState: 'OFF', ON: [shown] } : base === 'ON' ? { OFF: [hidden] } : null;
    catalog.set(N('OCProperties'), context.obj({ OCGs: [shown, hidden], ...(D && { D }) }));
    return doc.save();
  };
  for (const [a, b] of [['ON', 'ON'], ['ON', 'OFF'], ['OFF', 'ON'], ['OFF', 'OFF']]) {
    const pdf = await read(await build([await layered('one', a), await layered('two', b)], [[0, 0], [1, 0]]));
    const seen = Object.fromEntries([...(await pdf.getOptionalContentConfig())].map(([, g]) => [g.name, g.visible]));
    assert.deepEqual(seen, { 'one shown': true, 'one hidden': false, 'two shown': true, 'two hidden': false }, `${a} with ${b}`);
  }
  console.log('ok - layers show or hide as they did, however each PDF says it');
}
