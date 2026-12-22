// Reads spreadsheets away from the page, which would freeze while it's done. One worker per
// open file. It gets the file, answers with the sheets' names, and then, asked for a
// sheet, answers with its text.

import * as XLSX from '../../node_modules/xlsx/xlsx.mjs';

// A sheet this big is shown in part: a table of a million cells would freeze the window.
const MAX_CELLS = 250000;
const MAX_ROWS = 5000;

let source, ext, book;

async function read(sheets) {
  // cellStyles is what makes SheetJS read column widths.
  const opts = { sheetRows: MAX_ROWS + 1, cellDates: true, cellStyles: true, cellHTML: false, cellFormula: false, dense: true, sheets };
  if (typeof source === 'string') return XLSX.read(source, { ...opts, type: 'string', FS: ext === 'tsv' ? '\t' : undefined });
  // Only the old formats need the code pages, which are large.
  if (source[0] !== 0x50) XLSX.set_cptable(await import('../../node_modules/xlsx/dist/cpexcel.full.mjs'));
  return XLSX.read(source, { ...opts, type: 'array' });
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
  return {
    firstRow: s.r, firstCol: s.c, lastRow, rows, kinds,
    letters: Array.from({ length: cols }, (_, c) => XLSX.utils.encode_col(s.c + c)),
    cut: lastRow < e.r || Boolean(ws['!fullref'] && ws['!fullref'] !== ws['!ref']),
    merges: (ws['!merges'] || []).filter((m) => m.s.r <= lastRow),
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
