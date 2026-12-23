// The files the interface tests open, made afresh in dir for each run.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.join(import.meta.dirname, '..', '..');

// A Git repository with one commit, and changes since if wanted. It's made inside WSL, where Git is.
export function makeRepo(dir, change = true) {
  fs.mkdirSync(dir);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, stdio: 'ignore' });
  const put = (name, data) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  };
  const lines = Array.from({ length: 60 }, (_v, i) => `const n${i + 1} = ${i + 1};`);
  git('init', '-q', '-b', 'main');
  put('code/app.js', lines.join('\n') + '\n');
  put('gone.txt', 'It was here\n');
  put('same.txt', 'The same\n');
  put('logo.png', fs.readFileSync(path.join(root, 'build/icon.png')));
  git('add', '.');
  git('commit', '-q', '-m', 'First');
  if (!change) return;
  lines[29] = 'const n30 = 3000;';
  put('code/app.js', lines.join('\n') + '\n');
  put('fresh.md', '# Fresh\n');
  put('logo.png', fs.readFileSync(path.join(root, 'site/link-preview.png')));
  fs.unlinkSync(path.join(dir, 'gone.txt'));
}

export async function makeFixtures(dir) {
  const put = (name, data) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  };
  put('picture.png', fs.readFileSync(path.join(root, 'build/icon.png')));
  put('notes.txt', 'First line\r\nSecond line\r\n');
  put('readme.md', '# Reading list\n\nSome **bold** words.\n');
  put('people.csv', 'Name,City\nAda,London\nLin,Taipei\n');
  put('page.html', '<!doctype html><title>Page</title><h1>Plain</h1><script>document.querySelector("h1").textContent = "Drawn by its script"</script>');
  for (let i = 1; i <= 8; i++) put(`more/item ${i}.txt`, `Item ${i}\n`);
  put('book.xlsx', workbook());
  put('styled.xlsx', await styled());
  put('checks.xlsx', await checks());
  put('report.docx', await word());
  put('paper.pdf', await pdf());
  put('deck.pptx', await deck());
  put('aloud/story.md', '# The plan\n\nDr. Lee went home. It rained.\n\n```js\nconst skipped = 1;\n```\n\n- Buy milk\n- Call **Ada** today\n');
  put('aloud/wrapped.txt', 'This line is long enough that it was only broken to keep it\r\nshort. A second sentence follows it on the same line here.\r\n\r\nTitle\r\nNext\r\n');
  put('aloud/long.pdf', await longPdf());
}

function workbook() {
  const XLSX = require('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Month', 'Rent'], ['January', 1200]]), 'Costs');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Month', 'Pay'], ['January', 5400]]), 'Income');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

// SheetJS can't write how cells look, so that is put into its file afterwards: a red heading
// row, and a note in the first row under it that is long.
async function styled() {
  const XLSX = require('xlsx');
  const book = XLSX.utils.book_new();
  const rows = [['Task', 'Note'], ['First', 'A note long enough to need several lines in its column. '.repeat(4)]];
  for (let i = 2; i < 200; i++) rows.push(['Task ' + i, 'Short']);
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Tasks');
  const zip = await require('jszip').loadAsync(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
  const change = async (name, ...swaps) => zip.file(name, swaps.reduce((xml, [from, to]) => xml.replace(from, to), await zip.file(name).async('string')));
  await change('xl/styles.xml',
    [/<fills[^]*<\/fills>/, '<fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFAA2020"/></patternFill></fill></fills>'],
    [/<cellXfs[^]*<\/cellXfs>/, '<cellXfs><xf fontId="0" fillId="0" borderId="0"/><xf fontId="0" fillId="1" borderId="0"/></cellXfs>']);
  await change('xl/worksheets/sheet1.xml', [/<c r="([AB]1)"/g, '<c r="$1" s="1"']);
  return zip.generateAsync({ type: 'nodebuffer' });
}

// As a script writes it: a formula with no result saved, a condition that colours a cell, and
// a note too long for the empty cells beside it. Wider than the window.
async function checks() {
  const XLSX = require('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([['TOTAL'], ['A note that goes on past every column beside it. '.repeat(12)], ['Check', 'Status', 'Notes', 'More'], ['Disk', 'DONE', 'a', 'b'], ['Network', 'WAITING', 'c', 'd']]);
  sheet['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 70 }, { wch: 70 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Checks');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['TWO', 'x']]), 'Totals');
  const zip = await require('jszip').loadAsync(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
  const change = async (name, from, to) => zip.file(name, (await zip.file(name).async('string')).replace(from, to));
  await change('xl/styles.xml', /<dxfs[^>]*\/>/, '<dxfs count="1"><dxf><fill><patternFill patternType="solid"><bgColor rgb="FF22AA44"/></patternFill></fill></dxf></dxfs>');
  await change('xl/worksheets/sheet1.xml', /<c r="A1"[^]*?<\/c>/, '<c r="A1"><f>"Done "&amp;COUNTIFS($B$4:$B$5,"DONE",$C$4:$C$5,"&lt;&gt;")&amp;"/2"</f><v></v></c>');
  await change('xl/worksheets/sheet1.xml', /<c r="D5"[^]*?<\/c>/, '<c r="D5"><f>Totals!A1+1</f><v></v></c>');
  await change('xl/worksheets/sheet2.xml', /<c r="A1"[^]*?<\/c>/, '<c r="A1"><f>1+1</f><v></v></c>');
  await change('xl/worksheets/sheet1.xml', '</sheetData>', '</sheetData><conditionalFormatting sqref="B4:B5"><cfRule type="expression" priority="1" dxfId="0"><formula>B4="DONE"</formula></cfRule></conditionalFormatting>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function pdf() {
  const { PDFDocument } = require('pdf-lib');
  const doc = await PDFDocument.create();
  for (const text of ['Page one of the paper', 'Page two of the paper']) doc.addPage([595, 842]).drawText(text, { x: 60, y: 700, size: 24 });
  return doc.save();
}

// Three pages with what a book has around its text: a header, page numbers, contents with
// dots, and a word split over two lines.
async function longPdf() {
  const { PDFDocument } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const mono = await doc.embedFont('Courier');
  const bodies = [
    ['Foreword . . . . . . . . . . . . . . 2', 'Vectors . . . . . . . . . . . . . . . 3'],
    ['A vector has a length and a direc-', 'tion. The sum of two vectors is a', 'vector too, and that goes on over'],
    ['the page. The end.'],
  ];
  bodies.forEach((lines, i) => {
    const page = doc.addPage([595, 842]);
    page.drawText('The Matrix Book', { x: 60, y: 800, size: 10 });
    page.drawText(String(i + 1), { x: 290, y: 40, size: 10 });
    page.drawText('let skipped = 1;', { x: 60, y: 600, size: 12, font: mono });
    lines.forEach((text, n) => page.drawText(text, { x: 60, y: 700 - n * 18, size: 14 }));
  });
  return doc.save();
}

// The parts every Office file has: a list of its types, and one that says where it starts.
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (list) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
export function office(start, types) {
  const JSZip = require('jszip');
  const zip = new JSZip();
  const xml = (name, body) => zip.file(name, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body);
  xml('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.map(([part, type]) => `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`);
  xml('_rels/.rels', rels([['rId1', 'officeDocument', start]]));
  return { xml, bytes: () => zip.generateAsync({ type: 'nodebuffer' }) };
}

function word() {
  const { xml, bytes } = office('word/document.xml', [['word/document.xml', 'wordprocessingml.document.main']]);
  const lines = ['Quarterly report', 'Sales went up in the spring.', 'Signature:'];
  xml('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map((t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return bytes();
}

// Two slides with a line of text each, and nothing else a deck can do without.
export function deck() {
  const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
  const slides = ['Opening slide', 'Closing slide'];
  const { xml, bytes } = office('ppt/presentation.xml', [['ppt/presentation.xml', 'presentationml.presentation.main'], ...slides.map((_, i) => [`ppt/slides/slide${i + 1}.xml`, 'presentationml.slide'])]);
  xml('ppt/presentation.xml', `<p:presentation ${NS}><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  xml('ppt/_rels/presentation.xml.rels', rels(slides.map((_, i) => [`rId${i + 1}`, 'slide', `slides/slide${i + 1}.xml`])));
  slides.forEach((text, i) => xml(`ppt/slides/slide${i + 1}.xml`, `<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="7000000" cy="1200000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="3200"/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`));
  return bytes();
}
