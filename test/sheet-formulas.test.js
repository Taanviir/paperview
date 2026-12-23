// Formulas saved without results: what they come to, and that anything unknown is left alone.
const assert = require('assert');

(async () => {
  const { calculator, parse, Unknown, isFault } = await import('../src/renderer/sheet-formulas.mjs');
  const sheets = {
    Checks: [['Owner', 'Count', 'Status'], ['Infra', 3, 'DONE'], ['Net', 4, 'WAITING'], ['infra', null, 'DONE'], ['a*b', 'text', null]],
    'My notes': [[10], [20]],
  };
  const work = calculator({ cellAt: (s, r, c) => sheets[s][r]?.[c] ?? null, sizeOf: (s) => ({ rows: sheets[s].length, cols: sheets[s][0].length }) });
  const result = (text, at) => work(parse(text), { sheet: 'Checks', ...at });
  for (const [text, want] of [
    ['1+2*3^2', 19], ['-2^2', 4], ['10%', 0.1], ['(1+2)*3', 9], ['2^-1', 0.5], ['0.1+0.2&""', '0.3'], ['"a ""b"""', 'a "b"'],
    ['"Done "&COUNTIFS($A$2:$A$5,"Infra",$C$2:$C$5,"DONE",$B$2:$B$5,"<>")&"/2"', 'Done 1/2'],
    ['COUNTIF(A2:A5,"infra")', 2], ['COUNTIF(A2:A5,"in*")', 2], ['COUNTIF(A2:A5,"a~*b")', 1], ['COUNTIF(B2:B5,">3")', 1], ['COUNTIF(C2:C5,"")', 1],
    ['SUM(B:B)', 7], ['SUM(B2:B3,1)', 8], ['AVERAGE(B2:B3)', 3.5], ['MAX(B1:B5)', 4], ['MIN(A1:A2)', 0], ['COUNTA(A:A)', 5], ['COUNTBLANK(B1:B5)', 1],
    ['SUMIF(A2:A5,"infra",B2:B5)', 3], ['SUMIFS(B2:B5,C2:C5,"<>DONE")', 4], ['SUM(\'My notes\'!A1:A2)', 30],
    ['IF(B2>2,"yes","no")', 'yes'], ['IFERROR(1/0,"none")', 'none'], ['AND(A2="INFRA",LEN(B4)=0)', true], ['ROUND(2.345,2)', 2.35], ['A2&B2&TRUE', 'Infra3TRUE'],
  ]) assert.strictEqual(result(text), want, text);
  // A condition is written for its first cell, and moves along with each one.
  assert.strictEqual(result('C2="DONE"', { down: 1 }), false);
  assert.strictEqual(result('$C$2="DONE"', { down: 1 }), true);
  assert.throws(() => result('1/0'), isFault);
  for (const text of ['TODAY()', 'VLOOKUP(1,A1:B2,2)', 'A1:A2', 'Table1[Count]', '1+', 'constructor()']) assert.throws(() => result(text), Unknown, text);
  console.log('ok - formulas saved without results are worked out, or left alone');
})().catch((e) => { console.error(e); process.exit(1); });
