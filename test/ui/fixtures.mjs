// The files the interface tests open, made afresh in dir for each run.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.join(import.meta.dirname, '..', '..');

export async function makeFixtures(dir) {
  const put = (name, data) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  };
  put('report.docx', fs.readFileSync(path.join(root, 'test/fixtures/sample.docx')));
  put('picture.png', fs.readFileSync(path.join(root, 'build/icon.png')));
  put('notes.txt', 'First line\r\nSecond line\r\n');
  put('readme.md', '# Reading list\n\nSome **bold** words.\n');
  put('people.csv', 'Name,City\nAda,London\nLin,Taipei\n');
  put('page.html', '<!doctype html><title>Page</title><h1>Plain</h1><script>document.querySelector("h1").textContent = "Drawn by its script"</script>');
  for (let i = 1; i <= 8; i++) put(`more/item ${i}.txt`, `Item ${i}\n`);
  put('book.xlsx', workbook());
  put('paper.pdf', await pdf());
  put('deck.pptx', await deck());
}

function workbook() {
  const XLSX = require('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Month', 'Rent'], ['January', 1200]]), 'Costs');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Month', 'Pay'], ['January', 5400]]), 'Income');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

async function pdf() {
  const { PDFDocument } = require('pdf-lib');
  const doc = await PDFDocument.create();
  for (const text of ['Page one of the paper', 'Page two of the paper']) doc.addPage([595, 842]).drawText(text, { x: 60, y: 700, size: 24 });
  return doc.save();
}

// Two slides with a line of text each, and nothing else a deck can do without.
async function deck() {
  const JSZip = require('jszip');
  const zip = new JSZip();
  const xml = (name, body) => zip.file(name, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body);
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = (list) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
  const slides = ['Opening slide', 'Closing slide'];
  xml('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`);
  xml('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]));
  xml('ppt/presentation.xml', `<p:presentation ${NS}><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  xml('ppt/_rels/presentation.xml.rels', rels(slides.map((_, i) => [`rId${i + 1}`, 'slide', `slides/slide${i + 1}.xml`])));
  slides.forEach((text, i) => xml(`ppt/slides/slide${i + 1}.xml`, `<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="7000000" cy="1200000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="3200"/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`));
  return zip.generateAsync({ type: 'nodebuffer' });
}
