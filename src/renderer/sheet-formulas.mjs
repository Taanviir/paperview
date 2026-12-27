// Works out formulas a spreadsheet was saved without results for, as files made by a script
// are, and the conditions that colour its cells. It knows the common functions. Anything
// else throws Unknown, so that nothing wrong is ever shown.

export class Unknown extends Error {}
class Fault extends Error {}  // an error Excel would show in the cell, such as #DIV/0!

// ---------- reading a formula ----------

const TOKEN = /\s*(?:("(?:[^"]|"")*")|(#[A-Z/0]+[!?]?)|((?:(?:'(?:[^']|'')+'|[\p{L}\p{M}\p{N}_.]+)!)?\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?(?![\w(.]))|((?:(?:'(?:[^']|'')+'|[\p{L}\p{M}\p{N}_.]+)!)?\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![\w(]))|(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_][\w.]*)|(<>|<=|>=|[-+*/^&=<>%(),]))/yu;
const MOST_ROWS = 1048576;  // in a sheet of Excel's
const LEVELS = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']];

const columnOf = (letters) => [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
function corner(text) {
  const [, colFixed, col, rowFixed, row] = /^(\$?)([A-Za-z]+)(\$?)(\d*)$/.exec(text);
  return { c: columnOf(col), r: row ? row - 1 : null, colFixed: Boolean(colFixed), rowFixed: Boolean(rowFixed) };
}

export function parse(text) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const m = TOKEN.exec(text);
    if (!m) throw new Unknown(text);
    const [, string, fault, ref, columns, number, name, sign] = m;
    if (string) tokens.push({ value: string.slice(1, -1).replace(/""/g, '"') });
    else if (fault) tokens.push({ fault });
    else if (ref || columns) {
      const at = (ref || columns).lastIndexOf('!');
      const [from, to] = (ref || columns).slice(at + 1).split(':').map(corner);
      tokens.push({ from, to, sheet: at < 0 ? null : (ref || columns).slice(0, at).replace(/^'|'$/g, '').replace(/''/g, "'") });
    } else if (number) tokens.push({ value: Number(number) });
    else if (name) tokens.push(/^(true|false)$/i.test(name) ? { value: name.toLowerCase() === 'true' } : { name: name.toUpperCase().replace(/^_XLFN\./, '') });
    else tokens.push({ sign });
  }
  let i = 0;
  const is = (sign) => tokens[i]?.sign === sign && ++i > 0;
  const need = (sign) => { if (!is(sign)) throw new Unknown(text); };
  function single() {
    if (is('-')) return { op: 'negative', args: [single()] };
    if (is('+')) return single();
    let node;
    if (is('(')) { node = level(0); need(')'); }
    else {
      node = tokens[i++];
      if (!node || node.sign) throw new Unknown(text);
      if (node.name) {
        need('(');
        node = { call: node.name, args: [] };
        if (!is(')')) {
          do node.args.push([',', ')'].includes(tokens[i]?.sign) ? { value: null } : level(0)); while (is(','));
          need(')');
        }
      }
    }
    while (is('%')) node = { op: '/', args: [node, { value: 100 }] };
    return node;
  }
  function level(n) {
    if (n === LEVELS.length) return single();
    let left = level(n + 1);
    while (LEVELS[n].includes(tokens[i]?.sign)) left = { op: tokens[i++].sign, args: [left, level(n + 1)] };
    return left;
  }
  const tree = level(0);
  if (i < tokens.length) throw new Unknown(text);
  return tree;
}

// The other sheets a formula reads.
export const sheetsIn = (node) => [...(node.sheet ? [node.sheet] : []), ...(node.args || []).flatMap(sheetsIn)];

// ---------- working it out ----------

const asNumber = (v) => {
  if (v === null || v === '') return v === null ? 0 : fail('#VALUE!');
  const n = Number(v);
  return Number.isNaN(n) ? fail('#VALUE!') : n;
};
const asText = (v) => (v === null ? '' : typeof v === 'number' ? String(Number(v.toPrecision(15))) : typeof v === 'boolean' ? String(v).toUpperCase() : v);
const asTruth = (v) => (typeof v === 'string' ? (/^(true|false)$/i.test(v) ? v.toLowerCase() === 'true' : fail('#VALUE!')) : Boolean(v));
function fail(text) { throw new Fault(text); }

// Numbers come before text, and text before TRUE and FALSE. Capitals make no difference, nor
// what comes after a number's 15th digit.
function compare(a, b) {
  if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
  if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
  const rank = (v) => ['number', 'string', 'boolean'].indexOf(typeof v);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); }
  if (typeof a === 'number') { a = Number(a.toPrecision(15)); b = Number(b.toPrecision(15)); }
  return a < b ? -1 : a > b ? 1 : 0;
}
const holds = (sign, n) => ({ '=': n === 0, '<>': n !== 0, '<': n < 0, '>': n > 0, '<=': n <= 0, '>=': n >= 0 })[sign];

// What COUNTIF and its kind look for: "x", ">5", "<>", "a*".
function matcher(want) {
  if (want === null) want = 0;  // an empty cell asks for 0
  let [, sign = '=', rest] = typeof want === 'string' ? /^(<>|<=|>=|=|<|>)?([^]*)$/.exec(want) : [null, '=', want];
  if (rest === '') {
    if (sign === '=') return (v) => v === null || (v === '' && want !== '=');
    if (sign === '<>') return (v) => v !== null;
    return () => false;
  }
  if (/^(true|false)$/i.test(rest)) rest = asTruth(rest);
  const number = typeof rest !== 'boolean' && String(rest).trim() !== '' && !Number.isNaN(Number(rest)) ? Number(rest) : null;
  if (number !== null) return (v) => (typeof v === 'number' ? holds(sign, v - number) : sign === '<>' || (sign === '=' && typeof v === 'string' && v.trim() !== '' && Number(v) === number));
  if (typeof rest === 'string' && /[*?~]/.test(rest) && (sign === '=' || sign === '<>')) {
    const like = new RegExp('^' + rest.replace(/~([*?~])|([*?])|([^\w\s])/g, (_, kept, any, other) => (any ? (any === '*' ? '[^]*' : '[^]') : '\\' + (kept || other))) + '$', 'i');
    return (v) => (typeof v === 'string' && like.test(v)) === (sign === '=');
  }
  return (v) => (typeof v === typeof rest ? holds(sign, compare(v, rest)) : sign === '<>');
}

// cellAt(sheet, row, column): a number, text, true or false, or null when empty.
// sizeOf(sheet): how many rows and columns it has. budget: how many cells may be read.
export function calculator({ cellAt, sizeOf, budget = 5e6 }) {
  const cell = (sheet, r, c) => {
    if (--budget < 0) throw new Unknown('too much to work out');
    const v = cellAt(sheet, r, c);
    if (v instanceof Error) throw v;
    return v;
  };

  // at: the sheet a formula is on, and how far from the cell it was written for.
  return function work(tree, at) {
    const areaOf = (node) => {
      if (!node?.from) throw new Unknown('not a range');
      const sheet = node.sheet ?? at.sheet;
      const place = (p) => ({ r: p.r === null ? null : p.r + (p.rowFixed ? 0 : at.down || 0), c: p.c + (p.colFixed ? 0 : at.across || 0) });
      const from = place(node.from), to = place(node.to || node.from);
      const size = sizeOf(sheet);
      return { sheet, r: from.r ?? 0, c: from.c, rows: (to.r ?? MOST_ROWS - 1) - (from.r ?? 0) + 1, cols: to.c - from.c + 1, size };
    };
    // Every cell in it that the sheet has: the rest are empty.
    const each = (area, fn) => {
      const rows = Math.min(area.rows, area.size.rows - area.r), cols = Math.min(area.cols, area.size.cols - area.c);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) fn(cell(area.sheet, area.r + r, area.c + c), r, c);
    };
    const value = (node) => {
      if ('value' in node) return node.value;
      if (node.fault) return fail(node.fault);
      if (node.from) {
        if (node.to) throw new Unknown('a range where one value goes');
        const a = areaOf(node);
        return cell(a.sheet, a.r, a.c);
      }
      if (node.call) {
        if (!Object.hasOwn(FUNCTIONS, node.call)) throw new Unknown(node.call);
        return FUNCTIONS[node.call](...node.args);
      }
      const [a, b] = node.args.map(value);
      switch (node.op) {
        case 'negative': return -asNumber(a);
        case '&': return asText(a) + asText(b);
        case '+': return asNumber(a) + asNumber(b);
        case '-': return asNumber(a) - asNumber(b);
        case '*': return asNumber(a) * asNumber(b);
        case '/': return asNumber(b) === 0 ? fail('#DIV/0!') : asNumber(a) / asNumber(b);
        case '^': return asNumber(a) ** asNumber(b);
        default: return holds(node.op, compare(a, b));
      }
    };
    // The values given: text and TRUE in a range don't count as numbers, as in Excel.
    const values = (nodes) => nodes.flatMap((n) => {
      if (!n.from) return [value(n)];
      const found = [];
      each(areaOf(n), (v) => { if (v !== null) found.push(v); });
      return found;
    });
    const numbers = (nodes) => nodes.flatMap((n) => (n.from ? values([n]).filter((v) => typeof v === 'number') : [asNumber(value(n))]));
    const sum = (list) => list.reduce((a, b) => a + b, 0);
    const mean = (list) => (list.length ? sum(list) / list.length : fail('#DIV/0!'));
    // The cells of `from` where every range beside it has what is looked for.
    const where = (from, pairs) => {
      const tests = [];
      for (let i = 0; i < pairs.length; i += 2) tests.push({ area: areaOf(pairs[i]), fits: matcher(value(pairs[i + 1])) });
      const first = tests[0].area;
      if (tests.some(({ area }) => area.rows !== first.rows || area.cols !== first.cols)) fail('#VALUE!');
      const found = [];
      const take = from && areaOf(from);
      // Past the end of the sheet every cell is empty, and an empty one could be a match.
      const rows = Math.min(first.rows, Math.max(...[...tests.map(({ area }) => area), ...(take ? [take] : [])].map((area) => area.size.rows - area.r)));
      if (rows < first.rows && tests.every(({ fits }) => fits(null)) && !take) throw new Unknown('counts empty cells past the end');
      for (let r = 0; r < rows; r++) for (let c = 0; c < first.cols; c++) {
        if (tests.every(({ area, fits }) => fits(cell(area.sheet, area.r + r, area.c + c)))) found.push(take ? cell(take.sheet, take.r + r, take.c + c) : 1);
      }
      return take ? found.filter((v) => typeof v === 'number') : found;
    };
    // Text in a range is no answer, as in Excel.
    const truths = (nodes) => {
      const all = nodes.flatMap((n) => (n.from ? values([n]).filter((v) => typeof v !== 'string') : [value(n)])).map(asTruth);
      return all.length ? all : fail('#VALUE!');
    };
    const is = (test) => (n) => { try { return test(value(n)); } catch (e) { if (e instanceof Fault) return false; throw e; } };
    const whole = (n, least) => { const v = Math.trunc(asNumber(value(n))); return v < least ? fail('#VALUE!') : v; };
    const rounded = (how) => (n, places = { value: 0 }) => {
      const v = asNumber(value(n)), by = 10 ** Math.trunc(asNumber(value(places)));
      return (Math.sign(v) * how(Number((Math.abs(v) * by).toPrecision(15)))) / by;
    };
    const FUNCTIONS = {
      SUM: (...n) => sum(numbers(n)),
      AVERAGE: (...n) => mean(numbers(n)),
      MIN: (...n) => numbers(n).reduce((a, b) => Math.min(a, b), Infinity) % Infinity || 0,
      MAX: (...n) => numbers(n).reduce((a, b) => Math.max(a, b), -Infinity) % Infinity || 0,
      PRODUCT: (...n) => { const list = numbers(n); return list.length ? list.reduce((a, b) => a * b, 1) : 0; },
      COUNT: (...n) => values(n).filter((v) => typeof v === 'number').length,
      COUNTA: (...n) => values(n).length,
      COUNTBLANK: (n) => { const a = areaOf(n); return a.rows * a.cols - values([n]).filter((v) => v !== '').length; },
      COUNTIF: (range, want) => where(null, [range, want]).length,
      COUNTIFS: (...pairs) => where(null, pairs).length,
      SUMIF: (range, want, from) => sum(where(from || range, [range, want])),
      SUMIFS: (from, ...pairs) => sum(where(from, pairs)),
      AVERAGEIF: (range, want, from) => mean(where(from || range, [range, want])),
      AVERAGEIFS: (from, ...pairs) => mean(where(from, pairs)),
      IF: (test, yes = { value: true }, no = { value: false }) => value(asTruth(value(test)) ? yes : no),
      IFERROR: (n, other) => { try { return value(n); } catch (e) { if (e instanceof Fault) return value(other); throw e; } },
      AND: (...n) => truths(n).every(Boolean),
      OR: (...n) => truths(n).some(Boolean),
      NOT: (n) => !asTruth(value(n)),
      ISBLANK: is((v) => v === null),
      ISNUMBER: is((v) => typeof v === 'number'),
      ISTEXT: is((v) => typeof v === 'string'),
      LEN: (n) => asText(value(n)).length,
      TRIM: (n) => asText(value(n)).replace(/ +/g, ' ').replace(/^ | $/g, ''),
      UPPER: (n) => asText(value(n)).toUpperCase(),
      LOWER: (n) => asText(value(n)).toLowerCase(),
      LEFT: (n, count = { value: 1 }) => asText(value(n)).slice(0, whole(count, 0)),
      RIGHT: (n, count = { value: 1 }) => { const t = asText(value(n)); return t.slice(Math.max(0, t.length - whole(count, 0))); },
      MID: (n, from, count) => { const at = whole(from, 1) - 1; return asText(value(n)).slice(at, at + whole(count, 0)); },
      CONCAT: (...n) => values(n).map(asText).join(''),
      CONCATENATE: (...n) => n.map((x) => asText(value(x))).join(''),
      ABS: (n) => Math.abs(asNumber(value(n))),
      INT: (n) => Math.floor(asNumber(value(n))),
      ROUND: rounded(Math.round), ROUNDUP: rounded(Math.ceil), ROUNDDOWN: rounded(Math.floor),
    };
    return value(tree);
  };
}
export const isFault = (e) => e instanceof Fault;
