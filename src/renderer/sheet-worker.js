// Reads spreadsheets away from the page, which would freeze while it's done. One worker per
// open file. It gets the file, answers with the sheets' names, and then, asked for a
// sheet, answers with its text.

import * as XLSX from '../../node_modules/xlsx/xlsx.mjs';
import { readLook } from './sheet-look.mjs';

// A sheet this big is shown in part: a table of a million cells would freeze the window.
const MAX_CELLS = 250000;
const MAX_ROWS = 5000;

let source, ext, book;

async function read(sheets) {
  // cellStyles is what makes SheetJS read column widths.
  const opts = { sheetRows: MAX_ROWS + 1, cellDates: true, cellStyles: true, cellHTML: false, cellFormula: false, dense: true, bookFiles: true, sheets };
  if (typeof source === 'string') return XLSX.read(source, { ...opts, type: 'string', FS: ext === 'tsv' ? '\t' : undefined });
  // Only the old formats need the code pages, which are large.
  if (source[0] !== 0x50) XLSX.set_cptable(await import('../../node_modules/xlsx/dist/cpexcel.full.mjs'));
  return XLSX.read(source, { ...opts, type: 'array' });
}

// A part of an .xlsx as text.
function part(name) {
  const file = book.files?.[book.keys?.find((k) => k.replace(/^.*?(?=xl\/)/, '') === name)] || book.files?.[name];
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

async function sheet(i) {
  const name = book.SheetNames[i];
  book.Sheets[name] ||= (await read(i)).Sheets[name];
  const ws = book.Sheets[name];
  if (!ws?.['!ref']) return null;
  const { s, e } = XLSX.utils.decode_range(ws['!ref']);
  const cols = e.c - s.c + 1;
  const lastRow = Math.min(e.r, s.r + Math.floor(MAX_CELLS / cols) - 1, s.r + MAX_ROWS - 1);
  const rows = [], kinds = [];
  for (let r = s.r; r <= lastRow; r++) {
    const text = [], kind = [];
    for (let c = s.c; c <= e.c; c++) {
      const cell = ws['!data'][r]?.[c];
      text.push(cell ? XLSX.utils.format_cell(cell) : '');
      kind.push(cell?.t === 'n' || cell?.t === 'd' ? 'num' : cell?.t === 'e' ? 'err' : '');
    }
    rows.push(text);
    kinds.push(kind);
  }
  const merges = (ws['!merges'] || []).filter((m) => m.s.r <= lastRow);
  let look = null;
  try { look = readLook(part, i); } catch (e) { console.warn('Drawn plain:', e); }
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
    firstRow: s.r, firstCol: s.c, lastRow, rows, kinds, looks, styles, wraps,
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
        book = await read(0);
        postMessage({ id: data.id, value: book.SheetNames });
      } else {
        postMessage({ id: data.id, value: await sheet(data.sheet) });
      }
    } catch (e) {
      postMessage({ id: data.id, error: String(e?.message || e) });
    }
  });
};
