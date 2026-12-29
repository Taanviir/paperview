// The numbers of a CSV file, from places that write them differently.
const assert = require('assert');

(async () => {
  const { numbersIn } = await import('../src/renderer/sheet-numbers.mjs');
  const column = (texts, semicolons = false) => { const { nums, commas, unclear } = numbersIn(texts.map((t) => [t]), () => false, semicolons); return unclear.length ? 'unclear' : [commas.length ? ',' : '.', ...nums.map((n) => n[0])]; };
  assert.deepStrictEqual(column(['1.234,56', '10,50', '2,5']), [',', 1234.56, 10.5, 2.5]);
  assert.deepStrictEqual(column(['1,234.56', '10.50', '2.5']), ['.', 1234.56, 10.5, 2.5]);
  // One number says it for the others in its column, else for the file.
  assert.deepStrictEqual(column(['1.234', '7', '0,5']), [',', 1234, 7, 0.5]);
  assert.deepStrictEqual(column(['1,234', '7', '0.5']), ['.', 1234, 7, 0.5]);
  assert.deepStrictEqual(numbersIn([['1.234', '3,14159'], ['20', '2,7']], () => false, false).nums, [[1234, 3.14159], [20, 2.7]]);
  // With nothing to go by, what parts the cells tells where it's from.
  assert.deepStrictEqual(column(['1.234', '5.678'], true), [',', 1234, 5678]);
  assert.deepStrictEqual(column(['1.234', '5.678']), ['.', 1.234, 5.678]);
  assert.deepStrictEqual(column(['1,234', '5,678']), ['.', 1234, 5678]);
  assert.strictEqual(column(['1,5', '1.5']), 'unclear');
  // Money, percent, minus and spaces, before or after.
  assert.deepStrictEqual(column(['€ 5,00', '-3,2', '(4,5)', '12,5%', '1 234,50 kr', '−1,5 EUR', '-€2,50']), [',', 5, -3.2, -4.5, 0.125, 1234.5, -1.5, -2.5]);
  assert.deepStrictEqual(column(['£5', '$1,200.50', "1'234.50", '+2.5', '1,23,456.50']), ['.', 5, 1200.5, 1234.5, 2.5, 123456.5]);
  // Other text isn't a number.
  assert.deepStrictEqual(column(['01.02.2024', '1.2.3', 'Room 5', '12:30', '555-1234', 'A4', '3', '']), ['.', null, null, null, null, null, null, 3, null]);
  assert.deepStrictEqual(numbersIn([['1.5']], () => true, false).nums, [[null]], 'nor is what is known to be a date');
  console.log('ok: numbers with a decimal comma and with a point are read as they were meant');
})().catch((e) => { console.error(e); process.exit(1); });
