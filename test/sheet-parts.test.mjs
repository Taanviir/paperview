// The first rows of a workbook, read from its parts, are those read from the whole file.
import assert from 'node:assert';
import * as XLSX from 'xlsx/xlsx.mjs';
import { firstRows, partsOf, textsFor } from '../src/renderer/sheet-parts.mjs';

const ROWS = 51, opts = { cellDates: true, cellStyles: true, cellFormula: true, dense: true, sheetRows: ROWS };
const workbook = (rows, how) => {
  const book = XLSX.utils.book_new();
  for (const name of ['One', 'Two']) {
    const sheet = XLSX.utils.aoa_to_sheet(Array.from({ length: rows }, (_, i) => [name + ' ' + (i % 7), i, 'é 中 ' + 'x'.repeat(3000) + i, i % 2 ? true : null, new Date(2026, 1, 1 + (i % 20))]));
    sheet['!merges'] = [XLSX.utils.decode_range('A2:B2'), XLSX.utils.decode_range(`A${rows - 1}:B${rows}`)];
    sheet['!cols'] = [{ wch: 30 }, { hidden: true }];
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  return new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx', ...how }));
};
for (const rows of [10, 50, 51, 52, 400]) for (const how of [{}, { bookSST: true }, { compression: true, bookSST: true }]) {
  const file = workbook(rows, how), parts = await partsOf(file, ROWS);
  for (const sheets of [0, 1]) {
    const whole = XLSX.read(file, { ...opts, type: 'array', sheets }), some = XLSX.parse_zip(parts, { ...opts, cellNF: true, sheetStubs: true, sheets });
    assert.deepStrictEqual([some.SheetNames, some.Sheets], [whole.SheetNames, whole.Sheets], `${rows} rows, sheet ${sheets}`);
  }
  if (rows === 400) assert(parts.FileIndex.every((f) => f.size < 400000), 'the rest is left out, also of the texts');
}

const sheet = (rows) => `<worksheet><sheetData>${rows}</sheetData><mergeCells/></worksheet>`;
assert.equal(firstRows(sheet('<row r="1"/><row r="9"><c/></row>'), 5), sheet('<row r="1"/>'), 'by their numbers');
assert.equal(firstRows(sheet('<row/><row/><row/>'), 2), sheet('<row/><row/>'), 'or without any');
assert.equal(firstRows('<x:worksheet><x:sheetData><x:row r="9"/></x:sheetData></x:worksheet>', 5), '<x:worksheet><x:sheetData><x:row r="9"/></x:sheetData></x:worksheet>', 'written another way, it stays');
const list = '<sst><si><t>a</t></si><si><t>b</t></si><si><t>c</t></si></sst>';
assert.equal(textsFor(list, [sheet('<row><c r="A1" t="s"><v>1</v></c></row>')]), '<sst><si><t/></si><si><t>b</t></si></sst>');
assert.equal(textsFor(list, [sheet('<row><c r="A1" t="s"><f>A2</f><v>2</v></c><c r="B1" t="s"><v>0</v></c></row>')]), list, 'unsure, all of it');
await assert.rejects(partsOf(new TextEncoder().encode('PK no zip, but long enough to look for its end'), 5));
console.log('ok: the first rows of a workbook are the same read from its parts');
