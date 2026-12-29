// The text of a PDF page in the pieces that are changed as one: a paragraph whose lines are all alike, else
// what's alike on one line, so that a bold word in the middle stays bold.

const blocksOn = (v) => (v.blocks ||= findBlocks(v));

// { x, w, rtl, font, size, lines: [{ x, w, base, text }], text, wraps }, in the page's pixels.
async function findBlocks(v) {
  const { pdfjs } = state.view, { items, styles } = await v.page.getTextContent();
  const runs = [];
  let run = null, space = false;
  for (const item of items) {
    const m = pdfjs.Util.transform(v.viewport.transform, item.transform), size = Math.hypot(m[2], m[3]);
    const upright = Math.abs(m[1]) < 0.01 * Math.abs(m[0]) && m[0] > 0 && !styles[item.fontName]?.vertical;
    if (!item.str.trim()) {
      space ||= item.str.length > 0;
      if (item.hasEOL) run = null;
      continue;
    }
    const it = { x: m[4], base: m[5], w: item.width * PT, size, font: item.fontName, text: item.str, rtl: item.dir === 'rtl' };
    const gap = run && (it.x >= run.x ? it.x - run.x - run.w : run.x - it.x - it.w);
    if (run && upright && it.font === run.font && Math.abs(it.base - run.base) < size * 0.1 && Math.abs(size - run.size) < size * 0.02 && gap > -size * 0.3 && gap < size * 0.9) {
      const right = Math.max(run.x + run.w, it.x + it.w);
      run.text += (!/\s$/.test(run.text) && !/^\s/.test(it.text) && (space || gap > size * 0.15) ? ' ' : '') + it.text;
      run.x = Math.min(run.x, it.x);
      run.w = right - run.x;
    } else if (upright && size) runs.push((run = it));
    else run = null;
    space = false;
    if (item.hasEOL) run = null;
  }
  return joinLines(runs);
}

const LEADERS = /(\. ?){4}|_{4}/;  // dots to a page number, or a line to write on

// Lines that go on in the next one become a paragraph.
function joinLines(runs) {
  const alone = (r) => !runs.some((o) => o !== r && Math.abs(o.base - r.base) < r.size * 0.5 && o.x < r.x + r.w + r.size * 2 && o.x + o.w > r.x - r.size * 2);
  const blocks = [], ruler = document.createElement('canvas').getContext('2d');
  for (const r of [...runs].sort((a, b) => a.base - b.base || a.x - b.x)) {
    r.alone = alone(r);
    const edge = (o) => (r.rtl ? o.x + o.w : o.x), first = r.text.trim().split(/\s+/)[0];
    ruler.font = `${r.size}px "${r.font}", sans-serif`;
    const above = r.alone && !LEADERS.test(r.text) && blocks.findLast((b) => {
      const last = b.lines.at(-1), down = r.base - last.base;
      if (!last.alone || LEADERS.test(last.text) || last.font !== r.font || last.rtl !== r.rtl || Math.abs(last.size - r.size) > r.size * 0.02 || Math.abs(edge(last) - edge(r)) > r.size * 0.3) return false;
      if (down < r.size * 0.9 || down > r.size * 1.9 || (b.down && Math.abs(b.down - down) > r.size * 0.12)) return false;
      const wide = Math.max(r.w, ...b.lines.map((l) => l.w));
      return wide > r.size * 14 && last.w + ruler.measureText(' ' + first).width > wide - r.size * 0.5;
    });
    if (!above) blocks.push({ font: r.font, size: r.size, rtl: r.rtl, down: 0, lines: [r] });
    else {
      above.down ||= r.base - above.lines.at(-1).base;
      above.lines.push(r);
    }
  }
  // One that goes on in a line that isn't like it, with a word in italics, can't grow without covering that.
  const whole = (b) => {
    if (b.lines.length < 2) return true;
    const last = b.lines.at(-1), wide = Math.max(...b.lines.map((l) => l.w)), from = Math.min(...b.lines.map((l) => l.x));
    return last.w < wide * 0.85 || !runs.some((r) => r.base > last.base + b.size * 0.5 && r.base < last.base + b.down * 1.15 && r.x < from + wide && r.x + r.w > from);
  };
  const parts = blocks.flatMap((b) => (whole(b) ? [b] : b.lines.map((l) => ({ ...b, lines: [l] }))));
  for (const b of parts) {
    b.x = Math.min(...b.lines.map((l) => l.x));
    b.w = Math.max(...b.lines.map((l) => l.x + l.w)) - b.x;
    // A word broken over two lines is one again.
    b.text = b.lines.map((l) => l.text.trim()).reduce((all, l) => (/\p{L}[-\u00ad]$/u.test(all) && /^\p{Ll}/u.test(l) ? all.slice(0, -1) + l : all + ' ' + l));
  }
  return parts;
}

// The areas its letters are in, a little inside of each line, so that those above and below aren't touched.
const rectsOf = (b) => b.lines.map((l) => ({ x: l.x - l.size * 0.03, y: l.base - l.size * 0.62, w: l.w + l.size * 0.02, h: l.size * 0.66 }));

let letterRuler;
// Whether a font has all the letters of a text. One that hasn't is as wide as the font that stands in for it.
function fontHas(family, text) {
  letterRuler ||= document.createElement('canvas').getContext('2d');
  const wide = (ch, other) => { letterRuler.font = `100px "${family}", ${other}`; return letterRuler.measureText(ch).width; };
  return [...new Set(text)].every((ch) => !ch.trim() || (wide(ch, 'monospace') === wide(ch, 'serif') && !(/\p{L}/u.test(ch) && !wide(ch, 'serif'))));
}

// 'ABCDEF+TimesNewRomanPS-BoldMT' is Times New Roman, in bold.
function fontCalled(name = '') {
  const plain = name.replace(/^[A-Z]{6}\+/, ''), [first, style = ''] = plain.split(/[-,]/);
  return {
    family: first.replace(/(PS|MT|LT|Std|Pro|OT)+$/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim(),
    bold: /bold|black|heavy|demi/i.test(plain) || /(Bd|Blk|Hv|Dm)/.test(style), italic: /ital|obli/i.test(plain) || /(It|Obl)/.test(style),
  };
}

// The item that takes the place of a block.
async function itemFor(v, b) {
  const [fonts, letters] = await Promise.all([state.view.fontsOn(v), state.view.lettersOn(v)]);
  const font = fonts.get(b.font) || {}, called = fontCalled(font.name), rects = rectsOf(b);
  const colors = new Map();
  for (const l of letters) if (rects.some((r) => l.x >= r.x && l.x < r.x + r.w && l.y >= r.y && l.y < r.y + r.h)) colors.set(l.color, (colors.get(l.color) || 0) + 1);
  const like = await fontLike(called.family);
  const own = {
    family: font.data ? b.font : null, data: font.data, like, bold: Boolean(font.bold || called.bold), italic: Boolean(font.italic || called.italic),
    has: (text) => fontHas(b.font, text), name: called.family, font: font.name,
  };
  const s = {
    kind: 'text', text: b.text, fontSize: Math.round((b.size / PT) * 100) / 100, color: plainColor([...colors].sort((x, y) => y[1] - x[1])[0]?.[0]) || inkOf(v, rects[0]),
    font: '', align: '', own, replaces: { page: v.el, rects },
  };
  if (b.lines.length > 1) Object.assign(s, { line: (b.lines.at(-1).base - b.lines[0].base) / (b.lines.length - 1), wrap: Math.ceil(b.w) + 1 });
  else s.space = await spaceIn(s, b);
  s.x = b.x - TEXT_PAD.x;
  s.y = b.lines[0].base - baseOf(s) - TEXT_PAD.y;
  return s;
}
// The font of such an item once the PDF was opened again, when PDF.js calls it something else. The page has to be drawn
// once for the browser to have it.
async function ownAgain(v, own) {
  const [fonts] = await Promise.all([state.view.fontsOn(v), state.view.lettersOn(v)]);
  const [id, font] = [...fonts].find(([, f]) => f.name === own.font) || [];
  return { ...own, family: font?.data ? id : null, data: font?.data, has: (text) => fontHas(id, text) };
}
// What to add to its spaces for a line to be as wide as it was: justified ones have wider ones.
async function spaceIn(s, b) {
  const spaces = s.text.split(' ').length - 1;
  if (!spaces || !usesOwn(s)) return 0;
  letterRuler.font = `${sizeOf(s)}px ${cssFonts(fontsOf(s))}`;
  const more = (b.w - letterRuler.measureText(s.text).width) / spaces;
  return Math.abs(more) < b.size * 0.6 ? more : 0;
}
const plainColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : null);
function inkOf(v, r) {
  const { shown: canvas } = v;
  if (!canvas.getContext || !canvas.width) return '#111111';
  const k = canvas.width / v.viewport.width;
  return colorsIn(canvas.getContext('2d'), Math.round(r.x * k), Math.round(r.y * k), Math.round(r.w * k), Math.round(r.h * k))[1];
}
// The font of that name if it's here, else the nearest that is.
async function fontLike(name) {
  if (!name) return 'Arial';
  await useFonts([name]);
  return fontsKnown.get(fontName(name)) || fontName(name);
}
