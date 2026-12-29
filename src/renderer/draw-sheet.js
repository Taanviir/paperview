// Drawing spreadsheets into the page.

// Asks sheet-worker.js, one worker for each file. Starting one takes a while, and it reads
// faster after its first file, so one is kept ready and used again.
let spareWorker;
const readySheets = () => (spareWorker ||= new Worker('sheet-worker.js', { type: 'module' }));
function sheetReader() {
  const worker = readySheets();
  spareWorker = null;
  const asked = new Map();
  let count = 0, stopped = false;
  const fail = (e) => { asked.forEach(({ reject }) => reject(e)); asked.clear(); };
  worker.onmessage = ({ data: { id, value, error } }) => {
    if (!asked.has(id)) return;
    const { resolve, reject } = asked.get(id);
    asked.delete(id);
    if (error) reject(new Error(error));
    else resolve(value);
  };
  worker.onerror = (e) => fail(new Error(e.message || 'The spreadsheet reader did not start'));
  return {
    ask: (message) => new Promise((resolve, reject) => {
      asked.set(++count, { resolve, reject });
      worker.postMessage({ id: count, ...message });
    }),
    // large: what it took to read stays with the worker, and one that read a lot isn't kept.
    stop: (large = false) => {
      if (stopped) return;
      stopped = true;
      if (asked.size || spareWorker || large) worker.terminate();
      else (spareWorker = worker).postMessage({ source: '' });  // lets go of the file
      fail(new Error('Closed'));
    },
  };
}

// The room a cell needs for the widest of these, as style.css draws it.
let measure;
function textWidth(texts, font) {
  measure ||= document.createElement('canvas').getContext('2d');
  measure.font = `13px "${font}"`;
  return Math.ceil(Math.max(...texts.map((t) => measure.measureText(t).width))) + 14;
}

// The edge of a column's letter: dragged, it sets the column's width; double-clicked, it
// sets null, for the width the column came with.
function columnEdge(cell, width, set) {
  const edge = document.createElement('div');
  edge.className = 'col-edge';
  edge.title = 'Drag to resize. Double-click to reset.';
  edge.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const from = e.clientX, was = width();
    const scale = cell.getBoundingClientRect().width / was;
    edge.setPointerCapture(e.pointerId);
    edge.onpointermove = (ev) => set(Math.max(24, Math.round(was + (ev.clientX - from) / scale)));
    edge.onlostpointercapture = () => (edge.onpointermove = null);
  });
  edge.addEventListener('dblclick', () => set(null));
  return edge;
}

// View only: each sheet as a table, with the column letters and row numbers Excel shows,
// merged cells, column widths, and numbers and cells looking as the file says. Long text
// wraps, and the headings stay in view. The rows go in as
// blocks, each a table of its own, filled as they scroll near: a cell takes over a kilobyte.
const BLOCK_ROWS = 100;
const WIDEST = 320;  // px a column grows to for its text; longer text wraps
const WIDEST_WORD = 160;  // the same for a single word
let sheetCount = 0;
// How long a text is in letters. A Chinese one is as wide as two of ours.
const lettersIn = (text) => text.length + (text.match(/[\u2e80-\uffff]/g)?.length || 0);
// A sheet with only the rows below its headings that have all of these values: [{ c, text, anyCase }].
// numbers: which rows of the file those are.
function narrowed(ws, wanted) {
  const top = ws.pinned[1] - ws.firstRow;
  const keep = ws.rows.flatMap((row, i) => (i <= top || wanted.every(({ c, text, anyCase }) => row[c - ws.firstCol] === text || (anyCase && row[c - ws.firstCol].toLowerCase() === text.toLowerCase())) ? i : []));
  const of = (list) => (list.length ? keep.map((i) => list[i]) : list);
  return {
    ...ws, rows: of(ws.rows), kinds: of(ws.kinds), nums: of(ws.nums), looks: of(ws.looks), wraps: of(ws.wraps),
    hidden: { ...ws.hidden, rows: of(ws.hidden.rows) }, numbers: keep.map((i) => ws.firstRow + i), lastRow: ws.firstRow + keep.length - 1, merges: ws.merges.filter((m) => m.e.r <= ws.pinned[1]),
  };
}

// What to say about rows and columns that Excel wouldn't show, of those that hold something.
function hiddenIn(ws) {
  const rows = ws.hidden.rows.filter((is, r) => is && ws.rows[r].some(Boolean)).length;
  const cols = ws.hidden.cols.filter((is, c) => is && ws.rows.some((row) => row[c])).length;
  const said = [rows && `${rows.toLocaleString()} ${rows === 1 ? 'row' : 'rows'}`, cols && `${cols.toLocaleString()} ${cols === 1 ? 'column' : 'columns'}`].filter(Boolean).join(' and ');
  return said && `${said} ${rows + cols === 1 ? 'is' : 'are'} hidden in this file, and shown here in grey.`;
}

async function renderSheet(bytes, host, path) {
  const ext = extOf(path);
  const reader = sheetReader(), source = { ext, source: ext === 'csv' || ext === 'tsv' ? decodeText(bytes) : bytes };
  let names, hidden, first;
  try {
    [{ names, hidden }, first] = await Promise.all([
      reader.ask(source),
      reader.ask({ sheet: 0 }),
    ]);
  } catch (e) {
    reader.stop();
    throw e;
  }
  // The other sheets are read while the first is on screen.
  const sheets = names.map((_, i) => (i ? null : Promise.resolve(first)));
  const sheet = (i) => (sheets[i] ||= reader.ask({ sheet: i }));

  const view = document.createElement('div');
  view.className = 'pv-sheets';
  const page = document.createElement('div');
  const name = 'sheet-' + ++sheetCount;  // its styles are its own
  page.className = 'pv-page pv-sheet ' + name;
  const rules = document.createElement('style');
  const note = document.createElement('p');
  note.className = 'sheet-note';

  const made = { missing: [] };
  let ready = Promise.resolve();
  let blocks = [], fill = () => {}, drawLit = () => {}, textOf = () => '';  // of the sheet that shows
  const near = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) fill(blocks.find((b) => b.el === e.target));
  }, { root: viewer, rootMargin: '1500px 0px' });
  let turn = 0, shown = 0, boxOf = () => null, refOf = () => null, grid = null, lit = [];
  const only = names.map(() => []);  // for each sheet, the values its rows are narrowed to
  const resized = names.map(() => new Map());  // for each sheet, the columns the user resized
  async function show(i) {
    const mine = ++turn;
    shown = i;
    boxOf = refOf = () => null;
    grid = null;
    lit = [];
    if (sheetBooks().includes(made.sheets)) drawSheetBar();
    const whole = i > 0 ? await sheet(i).catch(() => undefined) : i < 0 ? null : first;  // -1: a sheet only the workbook beside this one has
    if (mine !== turn) return;
    const ws = whole && only[i].length && !compare ? narrowed(whole, only[i]) : whole;
    note.hidden = true;
    near.disconnect();
    blocks = [];
    if (!ws) {
      page.replaceChildren(Object.assign(document.createElement('p'), { className: 'sheet-empty', textContent: i < 0 ? 'This version doesn\'t have this sheet.' : ws === null ? 'This sheet is empty.' : 'This sheet could not be read.' }));
      return;
    }
    for (const m of await useFonts(ws.fonts)) if (!made.missing.some(([name]) => name === m[0])) made.missing.push(m);
    if (mine !== turn) return;
    page.style.setProperty('--sheet-font', `"${ws.font}"`);
    const { firstRow, firstCol, lastRow, letters, merges, pinned } = ws;
    const lastCol = firstCol + letters.length - 1;
    const inFile = (r) => (ws.numbers ? ws.numbers[r - firstRow] : r);  // which row of the file it is
    note.textContent = [ws.cut && `Showing the first ${(whole.lastRow - firstRow + 1).toLocaleString()} rows.`, hiddenIn(whole)].filter(Boolean).join(' ');
    note.hidden = !note.textContent;
    const covered = new Set();
    const spans = new Map();
    for (const m of merges) {
      spans.set(m.s.r + ',' + m.s.c, [m.e.r - m.s.r + 1, m.e.c - m.s.c + 1]);
      for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) covered.add(r + ',' + c);
    }

    const textAt = (r, c) => ws.rows[r - firstRow][c - firstCol];
    const alone = (r, c) => !spans.has(r + ',' + c) && !covered.has(r + ',' + c);
    // Text Excel lets run on over the empty cells beside it, such as a title.
    const runsOn = (r, c) => c < lastCol && !ws.kinds[r - firstRow][c - firstCol] && !ws.wraps[r - firstRow]?.[c - firstCol]
      && !textAt(r, c + 1) && alone(r, c) && !textAt(r, c).includes('\n') && !covered.has(r + ',' + (c + 1));

    const widths = [Math.max(40, textWidth([String(inFile(lastRow) + 1)], ws.font))];
    for (let c = firstCol; c <= lastCol; c++) {
      // Wider if its text needs it, up to a point; a number is never cut or wrapped. The
      // longest few by letters include the widest.
      // Text the file wraps needs no more room than its longest word, or all of it if short.
      const words = ['', '', ''], numbers = ['', '', ''];
      let word = '';
      for (let r = firstRow; r <= lastRow; r++) {
        const text = textAt(r, c);
        if (ws.wraps[r - firstRow]?.[c - firstCol] && alone(r, c)) {
          for (const w of text.length <= 12 ? [text] : text.split(/\s+/)) if (w.length > word.length) word = w;
        }
        const longest = ws.kinds[r - firstRow][c - firstCol] ? numbers : words;
        if (text.length <= longest[2].length || !alone(r, c) || (longest === words && (ws.wraps[r - firstRow]?.[c - firstCol] || runsOn(r, c)))) continue;
        longest[2] = text;
        longest.sort((x, y) => y.length - x.length);
      }
      widths.push(Math.max(40, Math.min(500, ws.widths[c - firstCol]), Math.min(WIDEST, textWidth(words, ws.font)), Math.min(WIDEST_WORD, textWidth([word], ws.font) * 1.1), textWidth(numbers, ws.font)));
    }
    const auto = [...widths];
    for (const [n, w] of resized[i]) widths[n] = w;
    const total = () => widths.reduce((n, w) => n + w, 0);
    const makeTable = (rows) => {
      const table = document.createElement('table');
      table.style.width = total() + 'px';
      const colgroup = document.createElement('colgroup');
      for (const w of widths) colgroup.append(Object.assign(document.createElement('col'), { style: `width: ${w}px` }));
      table.append(colgroup, ...rows);
      return table;
    };
    const th = (text) => Object.assign(document.createElement('th'), { textContent: text });

    const headRow = document.createElement('tr');
    headRow.append(th(''), ...letters.map(th));
    ws.hidden.cols.forEach((is, c) => headRow.children[c + 1].classList.toggle('hid', is));
    const setWidth = (n, w) => {
      if (w === auto[n]) resized[i].delete(n);
      else resized[i].set(n, w);
      widths[n] = w;
      page.style.width = total() + 'px';
      for (const table of page.querySelectorAll('table')) {
        table.style.width = page.style.width;
        table.querySelector('colgroup').children[n].style.width = w + 'px';
      }
      runOn();
      drawLit();
      sizeToScale();
    };
    [...headRow.children].slice(1).forEach((cell, k) => cell.append(columnEdge(cell, () => widths[k + 1], (w) => setWidth(k + 1, w ?? auto[k + 1]))));
    const head = document.createElement('div');
    head.className = 'sheet-head';
    head.append(makeTable([headRow]));

    // Bold, larger and fixed-width text is wider than it measures here.
    const other = new Map();  // another font in the sheet -> how much wider it is than the usual one
    const widerIn = (css) => {
      const name = /font-family: "([^"]+)"/.exec(css)?.[1], SAMPLE = ['Total amount 1,234.56 paid'];
      if (name && !other.has(name)) other.set(name, (textWidth(SAMPLE, name) - 14) / (textWidth(SAMPLE, ws.font) - 14));
      return other.get(name) || 1;
    };
    const scaleOf = (look) => {
      const css = ws.styles[look - 1] || '';
      return ((parseFloat(/font-size: ([\d.]+)/.exec(css)?.[1]) || 13) / 13) * widerIn(css) * 1.15;
    };
    const fillOf = (r, c) => /background: [^;]*/.exec(ws.styles[ws.looks[r - firstRow]?.[c - firstCol] - 1])?.[0];
    // The text that runs on does so only while it fits: over a cell with text it would cover it.
    const running = new Map();  // the cell's element -> where it is, and how wide its text is
    const runOn = (cells = running) => {
      for (const [td, { r, c, wide }] of cells) {
        let room = widths[c - firstCol + 1];
        for (let n = c + 1; n <= lastCol && room < wide && !textAt(r, n) && !covered.has(r + ',' + n); n++) room += widths[n - firstCol + 1];
        td.classList.toggle('runs-on', wide > widths[c - firstCol + 1] && wide <= room);
      }
    };

    // A block never ends inside a merged cell. The headings are one of their own.
    blocks = [];
    for (let from = firstRow; from <= lastRow;) {
      let to = Math.min(from + BLOCK_ROWS - 1, lastRow);
      if (from === pinned?.[0]) to = Math.min(pinned[1], lastRow);
      else if (from < pinned?.[0]) to = Math.min(to, pinned[0] - 1);
      for (let m; (m = merges.find((x) => x.s.r <= to && x.e.r > to));) to = m.e.r;
      const el = document.createElement('div');
      el.className = 'sheet-rows' + (from === pinned?.[0] ? ' pinned' : '');
      blocks.push({ el, from, to });
      from = to + 1;
    }
    textOf = ({ from, to }) => {
      const texts = [];
      for (let r = from; r <= to; r++) for (let c = firstCol; c <= lastCol; c++) if (!covered.has(r + ',' + c) && textAt(r, c)) texts.push(textAt(r, c));
      return texts.join('\n');
    };
    fill = (block) => {
      if (!block || block.filled) return;
      block.filled = true;
      const { el, from, to } = block;
      const rows = [], mayRun = new Map();
      for (let r = from; r <= to; r++) {
        const tr = document.createElement('tr');
        if (ws.hidden.rows[r - firstRow]) tr.className = 'hid';
        tr.append(th(inFile(r) + 1));
        for (let c = firstCol; c <= lastCol; c++) {
          if (covered.has(r + ',' + c)) continue;
          const td = document.createElement('td');
          const text = td.textContent = textAt(r, c);
          const kind = ws.kinds[r - firstRow][c - firstCol];
          const look = ws.looks[r - firstRow]?.[c - firstCol];
          if (kind || look) td.className = kind + (look ? ' s' + look : '');
          if (ws.hidden.cols[c - firstCol]) td.classList.add('hid');
          if (lettersIn(text) * 7 * scaleOf(look) > widths[c - firstCol + 1] && runsOn(r, c)) {
            const wide = textWidth([text], ws.font) * scaleOf(look);
            let room = widths[c - firstCol + 1], to = c;
            while (to < lastCol && !textAt(r, to + 1) && alone(r, to + 1) && fillOf(r, to + 1) === fillOf(r, c)) room += widths[++to - firstCol + 1];
            // Too long even for the empty cells beside it: it takes them all, and wraps there.
            if (wide > room) td.colSpan = to - c + 1;
            else mayRun.set(td, { r, c, wide });
          }
          const span = spans.get(r + ',' + c);
          if (span) [td.rowSpan, td.colSpan] = span;
          tr.append(td);
          if (!span) c += td.colSpan - 1;
        }
        rows.push(tr);
      }
      runOn(mayRun);
      mayRun.forEach((at, td) => running.set(td, at));
      el.replaceChildren(makeTable(rows));
      el.style.height = '';
      near.unobserve(el);
      drawLit(block);
      if (state.view === made) findOnPage(blocks.indexOf(block));
    };
    // Where a cell or range such as B4:D9 is, for comments: { page, rects }, in the block of rows it starts in.
    const colOf = (name) => [...name].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
    boxOf = (ref) => {
      let [, c1, r1, c2 = c1, r2 = r1] = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(ref) || [];
      if (!c1) return null;
      [c1, c2] = [colOf(c1), colOf(c2)].sort((a, b) => a - b);
      [r1, r2] = [r1 - 1, r2 - 1].sort((a, b) => a - b);
      if (ws.numbers) {
        const [a, b] = [ws.numbers.findIndex((n) => n >= r1), ws.numbers.findLastIndex((n) => n <= r2)];
        if (a > b || a < 0 || b < 0) return { page, rects: [] };  // left out for now, not gone
        [r1, r2] = [a + firstRow, b + firstRow];
      }
      const whole = merges.find((m) => c1 >= m.s.c && c1 <= m.e.c && r1 >= m.s.r && r1 <= m.e.r);
      if (whole) [r1, c1, r2, c2] = [whole.s.r, whole.s.c, Math.max(r2, whole.e.r), Math.max(c2, whole.e.c)];
      if (r1 > lastRow || r2 < firstRow || c1 > lastCol || c2 < firstCol) return null;
      [r1, r2, c1, c2] = [Math.max(r1, firstRow), Math.min(r2, lastRow), Math.max(c1, firstCol), Math.min(c2, lastCol)];
      const block = blocks.find((b) => r1 <= b.to);
      fill(block);
      const rows = block.el.querySelectorAll('tr'), first = rows[r1 - block.from], last = rows[Math.min(r2, block.to) - block.from];
      const x = across(c1);
      return { page: block.el, rects: [{ x, y: first.offsetTop, w: across(c2 + 1) - x, h: last.offsetTop + last.offsetHeight - first.offsetTop }] };
    };
    refOf = (node) => {
      const at = grid.cellOf(node);
      return at && at.c !== null ? grid.refAt(at.r, at.c) : null;
    };
    // For picking cells, in sheet-picks.js. Rows count as they show here, which differs from the file while narrowed.
    const across = (c) => widths.slice(0, c - firstCol + 1).reduce((a, b) => a + b, 0);
    grid = {
      ws, whole, firstRow, lastRow, firstCol, lastCol, inFile, textAt, letterOf: (c) => letters[c - firstCol], numAt: (r, c) => ws.nums[r - firstRow][c - firstCol],
      formulaAt: (r, c) => ws.formulas[inFile(r) + ',' + c], refAt: (r, c) => letters[c - firstCol] + (inFile(r) + 1),
      cellOf(node) {
        const td = (node.nodeType === 1 ? node : node.parentElement)?.closest('.sheet-rows td, .sheet-rows th'), block = td && blocks.find((b) => b.el.contains(td));
        if (!block) return null;
        const r = block.from + [...td.closest('table').querySelectorAll('tr')].indexOf(td.parentElement);
        if (td.tagName === 'TH') return { r, c: null };
        let c = firstCol;
        while (c < lastCol && across(c + 1) <= td.offsetLeft + 3) c++;
        return { r, c };
      },
    };
    page.style.width = total() + 'px';
    page.classList.toggle('no-grid', !ws.grid);
    rules.textContent = ws.styles.map((css, n) => `.pv-sheet.${name} .s${n + 1} { ${css} }`).join('\n');
    // The cells picked, and those a formula reads: boxes over the rows, again each time those are drawn.
    drawLit = (only) => {
      for (const block of only ? [only] : blocks) {
        block.el.querySelectorAll('.lit').forEach((el) => el.remove());
        for (const { r0, r1, c0, c1, look } of lit) {
          if (r1 < block.from || r0 > block.to) continue;
          const box = Object.assign(document.createElement('div'), { className: 'lit ' + look }), left = across(c0);
          Object.assign(box.style, { left: left + 'px', width: across(c1 + 1) - left + 'px', top: 0, bottom: 0 });
          if (block.filled) {
            const trs = block.el.querySelectorAll('tr'), a = trs[Math.max(r0, block.from) - block.from], b = trs[Math.min(r1, block.to) - block.from];
            Object.assign(box.style, { top: a.offsetTop + 'px', bottom: '', height: b.offsetTop + b.offsetHeight - a.offsetTop + 'px' });
          }
          block.el.append(box);
        }
      }
    };
    page.replaceChildren(head, ...blocks.map((b) => b.el));
    let drawn = 0;
    for (let rows = 0; drawn < blocks.length && rows < BLOCK_ROWS / 2; drawn++) {
      fill(blocks[drawn]);
      rows += blocks[drawn].to - blocks[drawn].from + 1;
    }
    page.style.setProperty('--head', head.offsetHeight - 1 + 'px');
    // Headings that would take up much of the window scroll away as usual.
    const heading = page.querySelector('.pinned');
    if (heading && heading.offsetHeight > viewer.clientHeight * 0.4) heading.classList.remove('pinned');
    // The others hold their place until they're filled, and again whenever they're out of view.
    // How high is a guess from how many lines their text wraps to.
    for (const { el, from, to } of blocks.slice(drawn)) {
      let lines = 0;
      for (let r = from; r <= to; r++) {
        let most = 1;
        for (let c = firstCol; c <= lastCol; c++) {
          const length = lettersIn(textAt(r, c));
          if (length * 6.5 > widths[c - firstCol + 1] * most && !ws.kinds[r - firstRow][c - firstCol] && alone(r, c) && !runsOn(r, c)) most = Math.ceil((length * 6.5) / (widths[c - firstCol + 1] - 13));
        }
        lines += most;
      }
      const height = lines * 17.5 + (to - from + 1) * 5 + 'px';
      el.style.height = height;
      el.style.containIntrinsicSize = `${total()}px auto ${height}`;
    }
    for (const { el } of blocks.slice(drawn)) near.observe(el);
  }

  view.append(rules, note, page);
  host.append(view);
  // Copied, the rows between that were never in view are there too.
  view.addEventListener('copy', () => {
    const picked = getSelection();
    if (picked.rangeCount) for (const b of blocks) if (picked.getRangeAt(0).intersectsNode(b.el)) fill(b);
  });
  ready = show(0);
  // Once every sheet is read, the reader lets go of the file.
  const later = setTimeout(() => Promise.allSettled(names.map((_, i) => sheet(i))).then(() => reader.stop(bytes.length > 2e6)), 400);
  Object.assign(made, {
    cleanup: () => { turn++; near.disconnect(); clearTimeout(later); reader.stop(); },
    ensureText: async () => {
      await ready;
      let since = performance.now();
      for (const b of blocks) {
        fill(b);
        if (performance.now() - since < 12) continue;
        await new Promise((r) => setTimeout(r));
        since = performance.now();
      }
    },
    texts: () => ready.then(() => blocks.map(textOf)),
    sheets: {
      names, hidden, shown: () => shown, grid: () => grid, page,
      sheet,
      // Read anew, as the reader has let go of the file by now.
      allRows: async (i) => {
        const again = sheetReader();
        try { return (await Promise.all([again.ask(source), again.ask({ rows: i })]))[1]; } finally { again.stop(true); }
      },
      light: (list) => { lit = list; drawLit(); },
      only: () => only[shown] || [],
      narrow: (i, wanted) => { only[i] = wanted; },
      sheetOf: (title) => { const i = names.findIndex((n) => n.toLowerCase() === title.toLowerCase()); return i < 0 ? null : sheet(i); },
      texts: () => Promise.all(names.map((_, i) => sheet(i).then((ws) => JSON.stringify(ws?.rows)))),
      boxOf: (ref) => boxOf(ref), refOf: (node) => refOf(node),
      show: (i) => (ready = show(i)),
      showNamed: (title) => { const i = names.findIndex((n) => n.toLowerCase() === title.toLowerCase()); return i < 0 || i === shown ? ready : (ready = show(i)); },
    },
    mark: () => ({ sheet: names[shown], top: viewer.scrollTop }),
    toMark: ({ sheet: title, top }) => {
      const go = () => { if (state.view === made && names[shown] === title) viewer.scrollTop = top; };
      title === names[shown] ? go() : made.sheets.showNamed(title).then(sheetDrawn).then(go);
    },
    parts: () => blocks.map((b) => b.el),
    layerOf: (i) => blocks[i]?.filled && blocks[i].el,
    layOut: (i) => fill(blocks[i]),
    info: async () => [['Sheets', String(names.length)], ...(await officeProps(bytes))],
  });
  return made;
}
