// Reads spreadsheets away from the page, which would freeze while it's done. One worker per
// open file. It gets the file, answers with the sheets' names, and then, asked for a
// sheet, answers with its text.

import * as XLSX from '../../node_modules/xlsx/xlsx.mjs';
import { readLook } from './sheet-look.mjs';
import { calculator, isFault, parse, sheetsIn } from './sheet-formulas.mjs';
import { numbersIn } from './sheet-numbers.mjs';
import { partsOf } from './sheet-parts.mjs';

// A sheet this big is shown in part: a table of a million cells would freeze the window.
const MAX_CELLS = 250000;
const MAX_ROWS = 5000;
// Up to this many cells, all of a sheet is read to compare it. It takes about a kilobyte for each.
const MOST_COMPARED = 1.5e6;

let source, ext, book, parts;  // parts: the file's, with only the rows that show

async function read(sheets, from = 0) {
  // cellStyles is what makes SheetJS read column widths.
  const opts = { sheetRows: from === Infinity ? 0 : from + MAX_ROWS + 1, cellDates: true, cellStyles: true, cellHTML: false, cellFormula: true, dense: true, bookFiles: true, sheets };
  if (typeof source === 'string') return XLSX.read(source, { ...opts, type: 'string', FS: ext === 'tsv' ? '\t' : undefined });
  if (source[0] === 0x50) {
    // A zip this can't read may still be one the library can.
    const all = await (from ? partsOf(source, opts.sheetRows || Infinity) : (parts ||= partsOf(source, opts.sheetRows))).catch(() => null);
    if (all) return XLSX.parse_zip(all, { ...opts, cellNF: true, sheetStubs: true });  // as XLSX.read adds for cellStyles
  }
  // Only the old formats need the code pages, which are large.
  if (source[0] !== 0x50) XLSX.set_cptable(await import('../../node_modules/xlsx/dist/cpexcel.full.mjs'));
  return XLSX.read(source, { ...opts, type: 'array' });
}

// Reads a sheet, once. The rows read count from the top, so one that starts far down needs more of them.
async function load(i) {
  const name = book.SheetNames[i];
  book.Sheets[name] ||= (await read(i)).Sheets[name];
  const all = book.Sheets[name]?.['!fullref'], from = all ? XLSX.utils.decode_range(all).s.r : 0;
  if (from > MAX_ROWS / 2) {
    const far = await read(i, from);
    book.Sheets[name] = far.Sheets[name];
    [book.files, book.keys] = [far.files, far.keys];  // how its cells look is read from there
  }
  return book.Sheets[name];
}

// A part of an .xlsx as text.
function part(name) {
  const file = book.files?.[book.keys?.find((k) => k.replace(/^.*?(?=xl\/)/, '') === name)];
  return file?.content && new TextDecoder().decode(file.content);
}

// The rows to keep in view: those frozen in Excel, or a table's heading, or the first row that
// reads like headings: text all along it, over rows with numbers or dates or a different look.
function headingRows({ firstRow, firstCol, rows, kinds }, look) {
  if (look?.frozenRows > firstRow) return [firstRow, look.frozenRows - 1];
  if (look?.tableHeads.length) return [look.tableHeads[0], look.tableHeads[0]];
  const filled = rows.slice(0, 30).map((row) => row.filter(Boolean).length);
  const most = Math.max(...filled);
  for (let n = 0; n < Math.min(10, rows.length - 1); n++) {
    if (filled[n] < 2 || filled[n] < most * 0.6) continue;
    if (kinds[n].some(Boolean) || rows[n].some((t) => t.length > 60)) return null;
    const differs = kinds[n + 1].some(Boolean)
      || (look && rows[n].some((t, c) => t && look.cssAt(firstRow + n, firstCol + c) !== look.cssAt(firstRow + n + 1, firstCol + c)));
    return differs || typeof source === 'string' ? [firstRow + n, firstRow + n] : null;
  }
  return null;
}

// ---------- formulas without results, and conditions ----------

// A format can name a language, as [$-ar-SA] does. The library takes that for a currency, and puts a dollar sign there.
// It can also ask for dates in the Islamic calendar, which it works out wrong.
const ISLAMIC = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
function shownAs(cell) {
  const z = XLSX.SSF.get_table()[cell.z] || cell.z;
  if (typeof z !== 'string' || !/\[\$-|^b2/i.test(z)) return XLSX.utils.format_cell(cell);
  const plain = z.replace(/\[\$-[^\]]*\]/g, '') || 'General';
  if (['n', 'd'].includes(cell.t) && /^b2|\[\$-(?:[0-9a-f]{0,2})?(?:06|17)[0-9a-f]{4}\]/i.test(z) && XLSX.SSF.is_date(plain)) {
    const [y, m, d] = XLSX.utils.format_cell({ t: cell.t, v: cell.v, z: 'yyyy-mm-dd' }).split('-').map(Number), is = Object.fromEntries(ISLAMIC.formatToParts(Date.UTC(y, m - 1, d)).map((p) => [p.type, p.value]));
    const two = (n, all) => (all.length > 1 ? n.padStart(2, '0') : n);
    // Its months have other names, so they go as numbers.
    return plain.replace(/;.*/, '').replace(/^b2/i, '').replace(/\\(.)|"([^"]*)"/g, '$1$2').replace(/y+|m+|d+/gi, (t) => (/y/i.test(t) ? (t.length < 3 ? is.year.slice(-2) : is.year) : /m/i.test(t) ? two(is.month, t) : two(is.day, t)));
  }
  return XLSX.utils.format_cell({ t: cell.t, v: cell.v, z: plain });
}

const isDone = (v) => !(v instanceof Error);
async function solve(name, look) {
  const trees = new Map();
  for (const text of [...look.unsolved.map((u) => u.formula), ...look.rules.flatMap((r) => r.formulas)]) {
    if (!trees.has(text)) try { trees.set(text, parse(text)); } catch (e) { trees.set(text, e); }
  }
  const others = new Set([...trees.values()].flatMap((t) => (isDone(t) ? sheetsIn(t) : [])));
  for (const other of others) {
    const n = book.SheetNames.indexOf(other);
    if (n >= 0) await load(n);
  }
  const open = new Map(look.unsolved.map((u) => [u.r + ',' + u.c, u]));
  const sizeOf = (of) => {
    const ws = book.Sheets[of];
    // Only part of a long sheet is read, so nothing that counts its rows would be right.
    if (!ws?.['!ref'] || (ws['!fullref'] && ws['!fullref'] !== ws['!ref'])) throw new Error('not all here');
    const { e } = XLSX.utils.decode_range(ws['!ref']);
    return { rows: e.r + 1, cols: e.c + 1 };
  };
  const work = calculator({
    sizeOf,
    cellAt(of, r, c) {
      const waiting = of === name && open.get(r + ',' + c);
      if (waiting) return resultOf(waiting);
      const cell = book.Sheets[of]?.['!data']?.[r]?.[c];
      // Read as empty, another sheet's formula or part of an array's would give a wrong answer.
      if (cell?.t === 'z' && (cell.f || cell.F)) return new Error('no result saved');
      if (!cell || cell.t === 'z' || cell.v === undefined) return null;
      return ['n', 's', 'b'].includes(cell.t) ? cell.v : new Error('a date or an error');
    },
  });
  function resultOf(u) {
    if (!('result' in u)) {
      u.result = new Error('goes round in a circle');
      try {
        const tree = trees.get(u.formula);
        u.result = isDone(tree) ? work(tree, { sheet: name, down: u.down, across: u.across }) ?? 0 : tree;  // an empty cell comes to 0
      } catch (e) { u.result = e; }
    }
    return u.result;
  }
  look.unsolved.forEach(resultOf);

  const compared = { equal: '=', notEqual: '<>', lessThan: '<', greaterThan: '>', lessThanOrEqual: '<=', greaterThanOrEqual: '>=' };
  const end = XLSX.utils.decode_range(book.Sheets[name]['!ref']).e;
  const stopped = new Set(), changes = new Map();
  for (const { areas, type, operator, formulas, change, last } of look.rules) {
    const [first, second] = formulas.map((f) => trees.get(f));
    if (!first || !isDone(first) || (second && !isDone(second))) continue;
    // cellIs compares the cell itself, which a formula here would write as its own address.
    const { from } = areas[0];
    const own = { from: { ...from, rowFixed: false, colFixed: false }, sheet: null };
    const test = type === 'expression' ? first
      : type !== 'cellIs' ? null
      : compared[operator] ? { op: compared[operator], args: [own, first] }
      : operator === 'between' && second ? { call: 'AND', args: [{ op: '>=', args: [own, first] }, { op: '<=', args: [own, second] }] }
      : operator === 'notBetween' && second ? { call: 'OR', args: [{ op: '<', args: [own, first] }, { op: '>', args: [own, second] }] } : null;
    if (!test) continue;
    try {
      for (const area of areas) for (let r = area.from.r; r <= Math.min(area.to.r, end.r); r++) for (let c = area.from.c; c <= Math.min(area.to.c, end.c); c++) {
        const key = r + ',' + c;
        if (stopped.has(key)) continue;
        let holds = false;
        try { holds = work(test, { sheet: name, down: r - from.r, across: c - from.c }); } catch (e) { if (!isFault(e)) throw e; }
        if (!holds || typeof holds === 'string') continue;
        changes.set(key, { ...change, ...changes.get(key) });  // the rule that comes first wins
        look.change(r, c, changes.get(key));
        if (last) stopped.add(key);
      }
    } catch { /* it needs something this can't work out: the cells keep their own look */ }
  }
}

// For a comparison: a number for each row of the file that stands for its text, also for the rows that don't show.
// Null if there are too many.
async function allRows(i) {
  const name = book.SheetNames[i], some = await load(i), all = some?.['!fullref'] || some?.['!ref'];
  if (!all) return [];
  const { s, e } = XLSX.utils.decode_range(all);
  if ((e.r + 1) * (e.c - s.c + 1) > MOST_COMPARED) return null;
  const data = (await read(i, Infinity)).Sheets[name]['!data'];
  return Array.from({ length: e.r + 1 }, (_, r) => {
    let a = 5381, b = 52711;
    for (const cell of data[r] || []) {
      const text = (cell ? (cell.t === 'z' && cell.f ? '=' + cell.f : shownAs(cell)) : '') + '\t';
      for (let n = 0; n < text.length; n++) { const c = text.charCodeAt(n); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) ^ c; }
    }
    return (a >>> 0) * 2 ** 21 + ((b >>> 0) & 0x1fffff);
  });
}

async function sheet(i) {
  const name = book.SheetNames[i], ws = await load(i);
  if (!ws?.['!ref']) return null;
  const { s, e } = XLSX.utils.decode_range(ws['!ref']);
  const cols = e.c - s.c + 1;
  const lastRow = Math.min(e.r, s.r + Math.floor(MAX_CELLS / cols) - 1, s.r + MAX_ROWS - 1);
  let look = null;
  try { look = readLook(part, i); } catch (e) { console.warn('Drawn plain:', e); }
  if (look && (look.unsolved.length || look.rules.length)) await solve(name, look);
  // nums: the number under each cell's text, or null. formulas: "row,column" -> how it's worked out.
  const rows = [], kinds = [], nums = [], formulas = {};
  let worked = 0;
  for (let r = s.r; r <= lastRow; r++) {
    const text = [], kind = [], num = [];
    for (let c = s.c; c <= e.c; c++) {
      const cell = ws['!data'][r]?.[c];
      text.push(cell ? shownAs(cell) : '');
      kind.push(cell?.t === 'n' || cell?.t === 'd' ? 'num' : cell?.t === 'e' ? 'err' : '');
      num.push(cell?.t === 'n' && !XLSX.SSF.is_date(cell.z || 'General') ? cell.v : null);
      if (cell?.f && worked < 50000) { formulas[r + ',' + c] = cell.f; worked++; }
    }
    rows.push(text);
    kinds.push(kind);
    nums.push(num);
  }
  let commas = [], unclear = [];
  if (typeof source === 'string') {
    const at = (r, c) => ws['!data'][s.r + r]?.[s.c + c], isDate = (cell) => cell?.t === 'd' || (cell?.t === 'n' && XLSX.SSF.is_date(cell.z || 'General'));
    const line = source.slice(0, source.search(/[\r\n]/) >>> 0).replace(/"[^"]*"/g, '');
    const read = numbersIn(rows, (r, c) => isDate(at(r, c)), line.includes(';'));
    [commas, unclear] = [read.commas, read.unclear].map((all) => all.map((c) => s.c + c));
    read.nums.forEach((row, r) => row.forEach((n, c) => {
      if (n !== null) kinds[r][c] = 'num';
      else if (/\d[.,]\d/.test(rows[r][c])) nums[r][c] = null;
      nums[r][c] = n ?? nums[r][c];
    }));
  }
  // Those the file hides, which show here all the same: { rows, cols }, whether each is one.
  const hidden = { rows: rows.map((_, r) => Boolean(ws['!rows']?.[s.r + r]?.hidden)), cols: rows[0].map((_, c) => Boolean(ws['!cols']?.[s.c + c]?.hidden)) };
  for (const { r, c, formula: written, result } of look?.unsolved || []) {
    if (r < s.r || r > lastRow || c < s.c || c > e.c) continue;
    const failed = result instanceof Error, formula = ws['!data'][r]?.[c]?.f || written, format = look.lookAt(r, c).format || 0;
    rows[r - s.r][c - s.c] = failed ? (isFault(result) ? result.message : '=' + (formula.length > 40 ? formula.slice(0, 40) + '…' : formula))
      : typeof result === 'number' ? shownAs({ t: 'n', v: result, z: format })
      : typeof result === 'boolean' ? String(result).toUpperCase() : result;
    kinds[r - s.r][c - s.c] = failed && isFault(result) ? 'err' : typeof result === 'number' ? 'num' : '';
    if (typeof result === 'number' && !XLSX.SSF.is_date(XLSX.SSF.get_table()[format] || String(format))) nums[r - s.r][c - s.c] = result;
    formulas[r + ',' + c] ||= formula;
  }
  // Whole columns merged go on far past what's there.
  const merges = (ws['!merges'] || []).filter((m) => m.s.r <= lastRow).map((m) => ({ s: m.s, e: { r: Math.min(m.e.r, lastRow), c: Math.min(m.e.c, e.c) } }));
  // looks[row][column]: which of styles, counted from 1, or 0 for a plain cell.
  const looks = [], styles = [], wraps = [];
  if (look) {
    const ends = new Map(merges.map((m) => [m.s.r + ',' + m.s.c, m.e]));
    const seen = new Map([['', 0]]);
    for (let r = s.r; r <= lastRow; r++) {
      looks.push(rows[r - s.r].map((_, n) => {
        const css = look.cssAt(r, s.c + n, ends.size ? ends.get(r + ',' + (s.c + n)) : undefined);
        if (!seen.has(css)) seen.set(css, styles.push(css));
        return seen.get(css);
      }));
      wraps.push(rows[r - s.r].map((_, n) => Boolean(look.lookAt(r, s.c + n).wrap)));
    }
  }
  return {
    firstRow: s.r, firstCol: s.c, lastRow, rows, kinds, nums, formulas, looks, styles, wraps, commas, unclear, hidden,
    font: look?.font || 'Calibri', fonts: look?.fonts || [],
    grid: look?.grid ?? true,
    pinned: headingRows({ firstRow: s.r, firstCol: s.c, rows, kinds }, look),
    letters: Array.from({ length: cols }, (_, c) => XLSX.utils.encode_col(s.c + c)),
    cut: lastRow < e.r || Boolean(ws['!fullref'] && ws['!fullref'] !== ws['!ref']),
    merges,
    // Files give widths in pixels, characters, or Excel's own units (about 7px each).
    widths: Array.from({ length: cols }, (_, c) => {
      const info = ws['!cols']?.[s.c + c];
      return info?.wpx || (info?.wch && info.wch * 7 + 10) || (info?.width && info.width * 7 + 5) || 80;
    }),
  };
}

// One at a time, in the order asked.
let last = Promise.resolve();
self.onmessage = ({ data }) => {
  last = last.then(async () => {
    try {
      if ('source' in data) {
        ({ source, ext } = data);
        parts = null;
        book = await read(0);
        postMessage({ id: data.id, value: { names: book.SheetNames, hidden: book.SheetNames.map((_, i) => Boolean(book.Workbook?.Sheets?.[i]?.Hidden)) } });
      } else if ('rows' in data) {
        postMessage({ id: data.id, value: await allRows(data.rows) });
      } else {
        postMessage({ id: data.id, value: await sheet(data.sheet) });
      }
    } catch (e) {
      postMessage({ id: data.id, error: String(e?.message || e) });
    }
  });
};
