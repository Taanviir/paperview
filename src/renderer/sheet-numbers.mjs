// What the numbers of a CSV file are worth. It has only their text, in which 1.234 can be a thousand or a bit over one:
// it depends on where the file is from. So each column is looked at as a whole. test/sheet-numbers.test.js checks it.

const SIGNS = '[€£$¥₹₽₺₩₪฿%]|[A-Z]{3}|kr\\.?|zł|Kč|Ft|lei|R\\$', SPACE = '[ \\u00a0\\u202f\'’]';
const AROUND = new RegExp(`^(?:${SIGNS})${SPACE}?|${SPACE}?(?:${SIGNS})$`, 'g');

// The digits, points and commas of a number, without the rest: { core, negative, percent }. Null for other text.
function parts(text) {
  let t = text.trim(), negative = false;
  if (/^\(.*\)$/.test(t)) { negative = true; t = t.slice(1, -1).trim(); }
  const percent = t.endsWith('%');
  for (let n = 0; n < 2; n++) {
    t = t.replace(AROUND, '').trim();
    if (/^[-+−]/.test(t)) { negative ||= t[0] !== '+'; t = t.slice(1).trim(); }
  }
  // 1 234,50 and 1'234.50
  if (new RegExp(`^\\d{1,3}(?:${SPACE}\\d{3})+(?:[.,]\\d+)?$`).test(t)) t = t.replace(new RegExp(SPACE, 'g'), '');
  return /^(?=.*\d)[\d.,]+$/.test(t) ? { core: t, negative, percent } : null;
}

// Which of the two starts the decimals, if this number alone says so.
function decimalOf(core) {
  if (/^\d{1,3}(\.\d{3})+,\d+$|^\d{1,3}(\.\d{3}){2,}$/.test(core)) return ',';
  if (/^\d{1,3}(,\d{3})+\.\d+$|^\d{1,3}(,\d{3}){2,}$|^\d{1,2}(,\d{2})+,\d{3}(\.\d+)?$/.test(core)) return '.';
  const [, before, mark, after] = /^(\d*)([.,])(\d+)$/.exec(core) || [];
  return mark && (after.length !== 3 || before.length > 3 || !Number(before)) ? mark : null;
}

function valueOf({ core, negative, percent }, decimal) {
  const [group, mark] = decimal === ',' ? ['\\.', ','] : [',', '\\.'];
  if (!new RegExp(`^(?:\\d{1,3}(?:${group}\\d{3})+|\\d{1,2}(?:${group}\\d{2})+${group}\\d{3}|\\d*)(?:${mark}\\d+)?$`).test(core)) return null;
  const n = Number(core.replaceAll(decimal === ',' ? '.' : ',', '').replace(',', '.'));
  return (negative ? -n : n) / (percent ? 100 : 1);
}

// rows: the text of each cell. known(r, c): whether that one is something else, such as a date. semicolons: whether these
// part the cells, as where the comma is for decimals. Returns { nums, commas, unclear }: the values, or null, and the
// columns with a decimal comma, and those with both, of which nothing can be said.
export function numbersIn(rows, known, semicolons) {
  const cells = rows.map((row, r) => row.map((text, c) => (text && !known(r, c) ? parts(text) : null)));
  const width = Math.max(0, ...rows.map((row) => row.length)), said = Array.from({ length: width }, () => new Set());
  for (const row of cells) row.forEach((p, c) => { const d = p && decimalOf(p.core); if (d) said[c].add(d); });
  const all = new Set(said.flatMap((s) => [...s])), usual = all.size === 1 ? [...all][0] : semicolons ? ',' : '.';
  const decimals = said.map((s) => (s.size > 1 ? null : [...s][0] || usual));
  return {
    nums: cells.map((row) => row.map((p, c) => (p && decimals[c] ? valueOf(p, decimals[c]) : null))),
    commas: decimals.flatMap((d, c) => (d === ',' ? [c] : [])),
    unclear: decimals.flatMap((d, c) => (d ? [] : [c])),
  };
}
