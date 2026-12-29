// Formulas saved without results: what they come to, and that anything unknown is left alone.
const assert = require('assert');

(async () => {
  const { calculator, parse, Unknown, isFault } = await import('../src/renderer/sheet-formulas.mjs');
  const sheets = {
    Checks: [['Owner', 'Count', 'Status'], ['Infra', 3, 'DONE'], ['Net', 4, 'WAITING'], ['infra', null, 'DONE'], ['a*b', 'text', null]],
    'My notes': [[10], [20]],
    Odd: [[0.1, 0.2, 0.3], ['x', 5, true], [null, null, false], ['abc', null, 1]],
    数据: [[1], [2]], بيانات: [[7]],
  };
  const work = calculator({ cellAt: (s, r, c) => sheets[s][r]?.[c] ?? null, sizeOf: (s) => ({ rows: sheets[s].length, cols: sheets[s][0].length }) });
  const result = (text, at) => work(parse(text), { sheet: 'Checks', ...at });
  for (const [text, want] of [
    ['1+2*3^2', 19], ['-2^2', 4], ['10%', 0.1], ['(1+2)*3', 9], ['2^-1', 0.5], ['0.1+0.2&""', '0.3'], ['"a ""b"""', 'a "b"'],
    ['"Done "&COUNTIFS($A$2:$A$5,"Infra",$C$2:$C$5,"DONE",$B$2:$B$5,"<>")&"/2"', 'Done 1/2'],
    ['COUNTIF(A2:A5,"infra")', 2], ['COUNTIF(A2:A5,"in*")', 2], ['COUNTIF(A2:A5,"a~*b")', 1], ['COUNTIF(B2:B5,">3")', 1], ['COUNTIF(C2:C5,"")', 1],
    ['SUM(B:B)', 7], ['SUM(B2:B3,1)', 8], ['AVERAGE(B2:B3)', 3.5], ['MAX(B1:B5)', 4], ['MIN(A1:A2)', 0], ['COUNTA(A:A)', 5], ['COUNTBLANK(B1:B5)', 1],
    ['SUMIF(A2:A5,"infra",B2:B5)', 3], ['SUMIFS(B2:B5,C2:C5,"<>DONE")', 4], ['SUM(\'My notes\'!A1:A2)', 30],
    ['IF(B2>2,"yes","no")', 'yes'], ['IFERROR(1/0,"none")', 'none'], ['AND(A2="INFRA",LEN(B4)=0)', true], ['ROUND(1.005,2)', 1.01], ['A2&B2&TRUE', 'Infra3TRUE'],
    ['IF(Odd!A1+Odd!B1=Odd!C1,"ok","off")', 'ok'], ['AND(Odd!A2:B2)', true], ['OR(Odd!A2:A3,Odd!C2)', true], ['AND("true",1)', true], ['COUNTIF(Odd!C1:C4,"TRUE")', 1], ['COUNTIF(Odd!C2:C3,"<>true")', 1],
    ['PRODUCT(Odd!A3:B3)', 0], ['PRODUCT(Odd!B2,2)', 10], ['ISNUMBER(1/0)', false], ['ISTEXT(1/0)', false], ['ISBLANK(1/0)', false], ['ISBLANK(Odd!A3)', true],
    ['LEFT(Odd!A4,2)', 'ab'], ['RIGHT(Odd!A4,1.9)', 'c'], ['RIGHT(Odd!A4,0)', ''], ['MID(Odd!A4,2,5)', 'bc'],
    ['SUM(数据!A1:A2)', 3], ['SUM(بيانات!A:A)', 7], ['COUNTBLANK(Odd!A:A)', 1048576 - 3], ['COUNTIF(Odd!A:A,"<>")', 3], ['SUMIF(数据!A:A,2,Odd!C:C)', 0],
  ]) assert.strictEqual(result(text), want, text);
  // A condition is written for its first cell, and moves along with each one.
  assert.strictEqual(result('C2="DONE"', { down: 1 }), false);
  assert.strictEqual(result('$C$2="DONE"', { down: 1 }), true);
  for (const text of ['1/0', 'LEFT(Odd!A4,LEN(Odd!A4)-5)', 'RIGHT(Odd!A4,-1)', 'MID(Odd!A4,0,2)', 'MID(Odd!A4,1,-1)', 'AND(Odd!A2:A3)', 'OR("x",TRUE)']) assert.throws(() => result(text), isFault, text);
  for (const text of ['TODAY()', 'VLOOKUP(1,A1:B2,2)', 'A1:A2', 'Table1[Count]', '1+', 'constructor()', 'COUNTIF(A:A,"")', 'COUNTIFS(A:A,"<>x")']) assert.throws(() => result(text), Unknown, text);

  // The worker, with a file as a script writes it: a result that isn't there yet, in a format SheetJS can't read.
  const JSZip = require('jszip'), ns = 'http://schemas.openxmlformats.org/';
  const saved = (...sheets) => {
    const zip = new JSZip(), each = (say) => sheets.map((_, i) => say(i + 1)).join('');
    zip.file('[Content_Types].xml', `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`);
    zip.file('_rels/.rels', `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${ns}package/2006/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId99" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    zip.file('xl/workbook.xml', `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets>${each((n) => `<sheet name="S${n}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`);
    zip.file('xl/styles.xml', `<styleSheet xmlns="${ns}spreadsheetml/2006/main"><numFmts><numFmt numFmtId="164" formatCode="£#,##0.00"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="yyyy-mm-dd"/></numFmts><fonts><font/></fonts><fills><fill/></fills><borders><border/></borders><cellXfs><xf numFmtId="0"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="166" applyNumberFormat="1"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`);
    sheets.forEach(([rows, after = '', before = ''], i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, `<worksheet xmlns="${ns}spreadsheetml/2006/main">${before}<sheetData>${rows}</sheetData>${after}</worksheet>`));
    return zip.generateAsync({ type: 'uint8array' });
  };
  // Rows of cells, each a value or what's in its element.
  const rowsOf = (...rows) => rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => (v === null ? '' : `<c r="${'ABCDEF'[c]}${r + 1}"${v?.s ? ` s="${v.s}"` : ''}>${typeof v === 'number' ? `<v>${v}</v>` : v.f}</c>`)).join('')}</row>`).join('');
  globalThis.self = globalThis;
  await import('../src/renderer/sheet-worker.js');
  const ask = (data) => new Promise((resolve) => { globalThis.postMessage = resolve; self.onmessage({ data }); });
  const read = async (sheets, which = 0) => {
    const source = await saved(...sheets);
    assert.strictEqual((await ask({ id: 1, source, ext: 'xlsx' })).value.names.length, sheets.length);
    const { value, error } = await ask({ id: 2, sheet: which });
    assert(value, error);
    return value;
  };
  const f = (text, s) => ({ f: `<f>${text}</f>`, s });
  assert.deepStrictEqual((await read([[rowsOf([5, 6, f('A1+B1', 1), f('A1/10', 2)])]])).rows, [['5', '6', '11', '50.0%']]);

  // A formula several cells share is written once. Text in it, and whole columns, move as in Excel.
  const first = (text) => ({ f: `<f t="shared" ref="B1:B3" si="0">${text}</f>` }), again = { f: '<f t="shared" si="0"/>' }, empty = { f: '<f t="shared" si="0"></f><v></v>' };
  const shared = [rowsOf([1, first('A1*2')], [2, again], [3, empty], [null, f('SUM(B1:B3)')])];
  assert.deepStrictEqual((await read([shared])).rows, [['1', '2'], ['2', '4'], ['3', '6'], ['', '12']]);
  assert.strictEqual((await read([shared])).formulas['1,1'], 'A2*2');
  assert.deepStrictEqual((await read([[rowsOf([1, first('IF(A1&gt;0,"Q1","")')], [2, again])]])).rows, [['1', 'Q1'], ['2', 'Q1']]);
  assert.deepStrictEqual((await read([[rowsOf([1, 2, null], [first('SUM(A$1:A$1)'), again, null])]])).rows[1].slice(0, 2), ['1', '2']);
  assert.deepStrictEqual((await read([[rowsOf([1, { f: '<f t="shared" ref="B1:B2" si="0">A1*2</f><v>2</v>' }], [2, again])]])).rows, [['1', '2'], ['2', '4']], 'its first cell can have a result');
  assert.deepStrictEqual((await read([[rowsOf([f('SUM(S2!B1:B3)')])], shared])).rows, [['=SUM(S2!B1:B3)']], 'another sheet\'s are left alone');

  // An empty cell comes to 0, which counts. Dates don't add up.
  assert.deepStrictEqual((await read([[rowsOf([null, f('A1'), f('AVERAGE(B1:B3)')], [null, 10, f('COUNT(B1:B3)')], [null, 20])]])).rows.map((r) => r.slice(-2)), [['0', '10'], ['10', '3'], ['20', '']]);
  assert.deepStrictEqual((await read([[rowsOf([45000, f('A1+1', 3), f('A1+2', 4), f('A1+3')])]])).nums, [[45000, null, null, 45003]]);

  // Columns merged whole, and cells that start far down.
  const merged = await read([[rowsOf([1, 2], [3, 4]), '<mergeCells count="1"><mergeCell ref="A1:Z1048576"/></mergeCells>']]);
  assert.deepStrictEqual(merged.merges, [{ s: { r: 0, c: 0 }, e: { r: 1, c: 1 } }]);
  const low = await read([['<row r="6000"><c r="A6000"><v>1</v></c></row><row r="6001"><c r="B6001"><v>2</v></c></row>', '', '<dimension ref="A6000:B6001"/>']]);
  assert.deepStrictEqual([low.rows, low.firstRow, low.cut], [[['1', ''], ['', '2']], 5999, false]);
  console.log('ok - formulas saved without results are worked out, or left alone');
})();
