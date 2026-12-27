// How an .xlsx says its cells look: colours, bold, borders, alignment, and which rows stay in
// view. SheetJS reads only the fill colours, so this reads the file's own parts.

// ---------- reading XML, which a worker has no parser for ----------

const plain = (xml) => xml.replace(/<(\/?)\w+:/g, '<$1');  // without namespace prefixes
const attrsOf = (tag = '') => Object.fromEntries([...tag.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1].replace(/^.*:/, ''), m[2]]));
// The elements with this name, which can't hold others of the same name.
const all = (xml, name) => [...xml.matchAll(new RegExp(`<${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${name}>)`, 'g'))].map((m) => ({ ...attrsOf(m[1]), xml: m[2] || '' }));
const one = (xml, name) => all(xml, name)[0];
// Text as the file means it.
const unescaped = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, hex, dec, name) => (name ? { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name] : String.fromCodePoint(hex ? parseInt(hex, 16) : dec)));
const isOn = (el) => Boolean(el) && !['0', 'false', 'none'].includes(el.val);

// ---------- colours ----------

const INDEXED = ('000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF '
  + '800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF '
  + '000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 '
  + '3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333').split(' ');
// Without a theme of its own a file gets Office's.
const OFFICE = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '0563C1', '954F72'];

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (parts) => parts.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
// Above 0 towards white, below 0 towards black.
const tinted = (hex, t) => hexOf(rgb(hex).map((n) => (t < 0 ? n * (1 + t) : n + (255 - n) * t)));
const lightness = (hex) => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

function themeColours(xml) {
  const scheme = xml && one(plain(xml), 'clrScheme')?.xml;
  if (!scheme) return OFFICE;
  // The file counts them light first; the theme lists them dark first.
  return ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'].map((name, i) => {
    const el = one(scheme, name)?.xml || '';
    const hex = one(el, 'srgbClr')?.val || one(el, 'sysClr')?.lastClr;
    return /^[\da-f]{6}$/i.test(hex) ? hex.toUpperCase() : OFFICE[i];
  });
}

// ---------- styles ----------

const LINES = { hair: '1px dotted', thin: '1px solid', dotted: '1px dotted', dashed: '1px dashed', dashDot: '1px dashed', dashDotDot: '1px dashed', medium: '2px solid', mediumDashed: '2px dashed', mediumDashDot: '2px dashed', mediumDashDotDot: '2px dashed', slantDashDot: '2px dashed', thick: '3px solid', double: '3px double' };

// Files write colours for white paper. In the dark theme text gets lighter, and lines and
// pale cells get darker, keeping their hue.
function lineCss(line, hex) {
  if (!LINES[line]) return '';
  const colour = !hex || lightness(hex) < 0.3 ? `light-dark(#${hex || '000000'}, #8a8a94)` : `light-dark(#${hex}, color-mix(in oklab, #${hex} 45%, #232328))`;
  return `${LINES[line]} ${colour}`;
}

const readable = (fill) => (lightness(fill) > 0.55 ? '1F1F23' : 'FFFFFF');

function textCss({ fill, colour, bold, italic, underline, strike, family, size, across, down, indent }) {
  const css = [];
  const light = `oklch(from #${colour || 'FFFFFF'} 0.86 min(c, 0.1) h)`;
  if (fill && lightness(fill) > 0.7) css.push(`background: light-dark(#${fill}, oklch(from #${fill} 0.36 min(c * 1.2, 0.09) h))`, `color: light-dark(#${colour || readable(fill)}, ${light})`);
  else if (fill) css.push(`background: #${fill}`, `color: #${colour || readable(fill)}`);
  else if (colour && lightness(colour) > 0.12) css.push(`color: light-dark(#${colour}, ${light})`);
  if (bold) css.push('font-weight: 600');
  if (italic) css.push('font-style: italic');
  if (underline || strike) css.push(`text-decoration: ${[underline && 'underline', strike && 'line-through'].filter(Boolean).join(' ')}`);
  if (family) css.push(`font-family: "${family}"`);
  if (size) css.push(`font-size: ${size}px`);
  if (across) css.push(`text-align: ${across}`);
  if (down) css.push(`vertical-align: ${down}`);
  if (indent) css.push(`padding-${across === 'right' ? 'right' : 'left'}: ${6 + indent * 9}px`);
  return css.join('; ');
}

const BASE = 13;  // px, for the size most of the sheet's text has

function readStyles(xml, themeXml) {
  xml = plain(xml || '');
  const theme = themeColours(themeXml);
  const colourOf = (el) => {
    if (!el || el.auto) return null;
    const hex = el.rgb ? el.rgb.slice(-6).toUpperCase() : el.theme !== undefined ? theme[el.theme] : INDEXED[el.indexed];
    return /^[\dA-F]{6}$/.test(hex) ? tinted(hex, Number(el.tint) || 0) : null;
  };
  const inside = (name) => one(xml, name)?.xml || '';
  const fontOf = ({ xml: f }) => ({
    colour: colourOf(one(f, 'color')), bold: isOn(one(f, 'b')), italic: isOn(one(f, 'i')), underline: isOn(one(f, 'u')), strike: isOn(one(f, 'strike')),
    points: Number(one(f, 'sz')?.val) || 11, name: unescaped(one(f, 'name')?.val || '').replace(/["'\\;{}<>\n]/g, '').trim(),
  });
  const fonts = all(inside('fonts'), 'font').map(fontOf);
  const fills = all(inside('fills'), 'fill').map(({ xml: f }) => {
    const pattern = one(f, 'patternFill');
    if (!pattern) return colourOf(one(f, 'color'));  // a gradient: its first colour
    if (!pattern.patternType || pattern.patternType === 'none') return null;
    return colourOf(one(pattern.xml, pattern.patternType === 'solid' ? 'fgColor' : 'bgColor'));
  });
  const borders = all(inside('borders'), 'border').map(({ xml: b }) => Object.fromEntries(['left', 'right', 'top', 'bottom'].map((side) => {
    const el = one(b, side);
    return [side, el?.style ? lineCss(el.style, colourOf(one(el.xml, 'color'))) : ''];
  })));
  const formats = Object.fromEntries(all(inside('numFmts'), 'numFmt').map((f) => [f.numFmtId, unescaped(f.formatCode || '')]));
  const looks = all(inside('cellXfs'), 'xf').map((xf) => {
    const font = fonts[xf.fontId] || {};
    const at = one(xf.xml, 'alignment') || {};
    const fill = fills[xf.fillId];
    return {
      ...font,
      fill: fill === 'FFFFFF' ? null : fill,  // white paper is how it looks anyway
      across: { left: 'left', center: 'center', centerContinuous: 'center', right: 'right', justify: 'justify' }[at.horizontal],
      down: { top: 'top', center: 'middle', bottom: 'bottom' }[at.vertical],
      indent: Number(at.indent) || 0,
      wrap: ['1', 'true'].includes(at.wrapText),
      border: borders[xf.borderId] || {},
      format: formats[xf.numFmtId] ?? (Number(xf.numFmtId) || 0),
    };
  });
  // What a condition changes about a cell: only what it names.
  const changes = all(inside('dxfs'), 'dxf').map(({ xml: d }) => {
    const pattern = one(one(d, 'fill')?.xml || '', 'patternFill');
    const font = fontOf(one(d, 'font') || { xml: '' });
    const fill = pattern && (colourOf(one(pattern.xml, 'bgColor')) || colourOf(one(pattern.xml, 'fgColor')));
    return Object.fromEntries(Object.entries({ fill, colour: font.colour, bold: font.bold, italic: font.italic, underline: font.underline, strike: font.strike }).filter(([, v]) => v));
  });
  return { looks, theme, changes };
}

// ---------- one sheet ----------

const columnOf = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const cellAt = (ref) => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return m && { c: columnOf(m[1]), r: m[2] - 1 }; };

// Excel's "Format as table": its colours come from the table style's name. The dark styles
// and those past the 14th are drawn like the first ones.
function tableLook(table, theme) {
  const [from, to] = (table.ref || '').split(':').map(cellAt);
  const info = one(table.xml, 'tableStyleInfo');
  const m = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(info?.name || '');
  if (!from || !to || !m) return null;
  const accent = theme[[1, 4, 5, 6, 7, 8, 9][(m[2] - 1) % 7]];
  const head = m[1] === 'Light' ? { bold: true, border: { bottom: lineCss('thin', accent) } } : { bold: true, fill: accent, colour: readable(accent) };
  const hasHead = table.headerRowCount !== '0';
  return { from, to, hasHead, head, band: info.showRowStripes === '1' ? { fill: tinted(accent, 0.8) } : null };
}

// parts: name -> the file's part as text, or undefined. i: which sheet, counted from 0.
export function readLook(parts, i) {
  const rels = (of) => Object.fromEntries(all(plain(parts(of) || ''), 'Relationship').map((r) => [r.Id, r.Target]));
  const full = (target, folder) => new URL(target, `http://file/${folder}/`).pathname.slice(1);
  const book = plain(parts('xl/workbook.xml') || '');
  const file = full(rels('xl/_rels/workbook.xml.rels')[all(one(book, 'sheets')?.xml || '', 'sheet')[i]?.id] || '', 'xl');
  const xml = parts(file);
  if (!xml) return null;
  const { looks, theme, changes } = readStyles(parts('xl/styles.xml'), parts('xl/theme/theme1.xml'));

  const cells = [];  // cells[row][column]: which of looks
  const used = [];  // how many cells have each of looks
  // Read by hand: a big sheet has hundreds of thousands of these.
  const open = `<${/<(\w+:)?sheetData/.exec(xml)?.[1] || ''}c `;
  for (let from = xml.indexOf(open); from >= 0; from = xml.indexOf(open, from + 1)) {
    const end = xml.indexOf('>', from);
    const tag = xml.slice(from + open.length - 1, end);
    let at = tag.indexOf(' r="') + 4;
    if (at < 4) continue;
    let c = 0, r = 0, code;
    while ((code = tag.charCodeAt(at)) > 64) { c = c * 26 + code - 64; at++; }
    while ((code = tag.charCodeAt(at)) > 47) { r = r * 10 + code - 48; at++; }
    const s = tag.indexOf(' s="');
    const n = s < 0 ? 0 : parseInt(tag.slice(s + 4, s + 12), 10) || 0;
    (cells[r - 1] ||= [])[c - 1] = n;
    if (!tag.endsWith('/')) used[n] = (used[n] || 0) + 1;
  }
  // What most cells have.
  const mostly = (key) => {
    const counts = new Map();
    used.forEach((count, n) => { if (looks[n]?.[key]) counts.set(looks[n][key], (counts.get(looks[n][key]) || 0) + count); });
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const usual = mostly('points') || 11, font = mostly('name') || looks[0]?.name || 'Calibri';
  for (const look of looks) if (look.name && look.name !== font) look.family = look.name;
  for (const look of looks) look.size = !look.points || look.points === usual ? 0 : Math.round(Math.min(30, Math.max(9, (BASE * look.points) / usual)) * 10) / 10;
  const start = plain(xml.slice(0, xml.search(/<(?:\w+:)?sheetData/)));
  const view = one(start, 'sheetView');
  const pane = one(view?.xml || '', 'pane');
  const sheetRels = file.replace(/([^/]+)$/, '_rels/$1.rels');
  const tables = Object.values(rels(sheetRels)).filter((t) => /tables\/[^/]+$/.test(t))
    .map((t) => one(plain(parts(full(t, 'xl/worksheets')) || ''), 'table')).filter(Boolean).map((t) => tableLook(t, theme)).filter(Boolean);

  const end = xml.slice(xml.search(/<(?:\w+:)?conditionalFormatting/));
  const rules = all(plain(end), 'conditionalFormatting').flatMap(({ sqref = '', xml: group }) => {
    const areas = sqref.split(/\s+/).map((a) => a.split(':').map(cellAt)).filter(([from]) => from).map(([from, to = from]) => ({ from, to }));
    return all(group, 'cfRule').map((rule) => ({
      areas, type: rule.type, operator: rule.operator, priority: Number(rule.priority) || 0, last: rule.stopIfTrue === '1',
      formulas: all(rule.xml, 'formula').map((f) => unescaped(f.xml)), change: changes[rule.dxfId],
    }));
  }).filter((rule) => rule.change && rule.areas.length).sort((a, b) => a.priority - b.priority);
  // Formulas saved without a result. One marked as text has an empty one. Cells can share one, written
  // at the first of them: down and across say how far from that a cell is.
  const unsolved = [], shared = new Map();
  if (/<(\w+:)?f[ >]/.test(xml)) {
    for (const m of xml.matchAll(/<(?:\w+:)?c ([^>]*[^>/])>\s*<(?:\w+:)?f(?: ([^>]*?))?\s*(?:\/>|>([^<]*)<\/(?:\w+:)?f>)(\s*(?:<(?:\w+:)?v\s*\/>|<(?:\w+:)?v><\/(?:\w+:)?v>)?\s*<\/(?:\w+:)?c>)?/g)) {
      if (!m[2] && !m[4]) continue;  // its own, and with a result
      const { r = '', t } = attrsOf(m[1]);
      const at = cellAt(r), { t: kind, si } = attrsOf(m[2] || '');
      if (!at) continue;
      if (kind === 'shared' && m[3]) shared.set(si, { ...at, formula: unescaped(m[3]) });
      const from = kind === 'shared' ? shared.get(si) : m[3] && { ...at, formula: unescaped(m[3]) };
      if (from && m[4] && t !== 'str') unsolved.push({ ...at, formula: from.formula, down: at.r - from.r, across: at.c - from.c });
    }
  }

  const changed = new Map();  // "row,column" -> what a condition changes there
  const NONE = { border: {} };
  const lookAt = (r, c) => {
    const change = changed.size && changed.get(r + ',' + c);
    return change ? { ...ownLook(r, c), ...change } : ownLook(r, c);
  };
  const ownLook = (r, c) => {
    const own = looks[cells[r]?.[c]] || NONE;
    const table = tables.find((t) => r >= t.from.r && r <= t.to.r && c >= t.from.c && c <= t.to.c);
    if (!table) return own;
    const under = table.hasHead && r === table.from.r ? table.head : table.band && (r - table.from.r - table.hasHead) % 2 === 0 ? table.band : NONE;
    return { ...own, fill: own.fill || under.fill, colour: own.fill ? own.colour : under.colour || own.colour, bold: own.bold || under.bold, border: { ...under.border, ...Object.fromEntries(Object.entries(own.border).filter(([, v]) => v)) } };
  };
  const known = new Map();  // the same few looks side by side, again and again
  return {
    lookAt, rules, unsolved, font,
    fonts: [...new Set([font, ...used.flatMap((count, n) => (count && looks[n]?.name) || [])])],
    change: (r, c, what) => changed.set(r + ',' + c, what),
    // A line between two cells can belong to either, and the browser would give it to the
    // left or upper one, line or not. So that one gets it. to: where a merged cell ends.
    cssAt: (r, c, to = { r, c }) => {
      const row = cells[r], last = cells[to.r];
      const key = tables.length || (changed.size && changed.has(r + ',' + c)) ? null : `${row?.[c]},${row?.[to.c]},${row?.[to.c + 1]},${last?.[c]},${cells[to.r + 1]?.[c]}`;
      if (known.has(key)) return known.get(key);
      const look = lookAt(r, c);
      const lines = {
        left: look.border.left, top: look.border.top,
        right: lookAt(r, to.c).border.right || lookAt(r, to.c + 1).border.left,
        bottom: lookAt(to.r, c).border.bottom || lookAt(to.r + 1, c).border.top,
      };
      const css = [textCss(look), ...Object.entries(lines).filter(([, v]) => v).map(([side, v]) => `border-${side}: ${v}`)].filter(Boolean).join('; ');
      if (key) known.set(key, css);
      return css;
    },
    grid: view?.showGridLines !== '0',
    frozenRows: pane && /^frozen/.test(pane.state || '') ? Number(pane.ySplit) || 0 : 0,
    tableHeads: tables.filter((t) => t.hasHead).map((t) => t.from.r),
  };
}
