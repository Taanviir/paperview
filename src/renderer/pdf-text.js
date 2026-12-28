// Takes text out of the pages of a PDF, by where it is. The page loads this with a <script> tag;
// test/pdf-text.test.mjs checks it.
//
// A page is a list of commands. This follows the ones that place text, to know where each letter ends up,
// and leaves a gap of the same width where one goes, so that the rest of its line stays in place.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PdfText = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SPACE = new Set([0, 9, 10, 12, 13, 32]), ENDS = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
  const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  // The commands of a page, one at a time: { op, args, from, to }, with where in the bytes it is. Strings come
  // as { bytes }, names as { name }, dictionaries as { dict: [name, value, …] }.
  function* commands(b) {
    let i = 0, args = [], from = -1;
    const latin = (a, z) => { let s = ''; for (; a < z; a++) s += String.fromCharCode(b[a]); return s; };
    const word = () => { const a = i; while (i < b.length && !SPACE.has(b[i]) && !ENDS.has(b[i])) i++; return latin(a, i); };
    function skip() {
      for (; i < b.length; i++) {
        if (b[i] === 37) while (i < b.length && b[i] !== 10 && b[i] !== 13) i++;
        else if (!SPACE.has(b[i])) return;
      }
    }
    function text() {
      const out = [];
      let deep = 1;
      for (i++; i < b.length; i++) {
        const c = b[i];
        if (c === 92) {
          const e = b[++i], known = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[e];
          if (known) out.push(known);
          else if (e >= 48 && e <= 55) {
            let n = 0, k = 0;
            for (; k < 3 && b[i] >= 48 && b[i] <= 55; k++) n = n * 8 + b[i++] - 48;
            i--;
            out.push(n & 255);
          } else if (e === 13) { if (b[i + 1] === 10) i++; } else if (e !== 10) out.push(e);
        } else if (c === 41 && !--deep) { i++; break; } else { if (c === 40) deep++; out.push(c); }
      }
      return { bytes: out };
    }
    function hex() {
      let s = '';
      for (i++; i < b.length && b[i] !== 62; i++) if (!SPACE.has(b[i])) s += String.fromCharCode(b[i]);
      i++;
      if (s.length % 2) s += '0';
      return { bytes: (s.match(/../g) || []).map((h) => parseInt(h, 16) || 0) };
    }
    function value() {
      const c = b[i];
      if (c === 40) return text();
      if (c === 47) { i++; return { name: word().replace(/#([0-9a-f]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))) }; }
      if (c === 60 && b[i + 1] === 60) { i += 2; return { dict: list(() => b[i] === 62 && (i += 2)) }; }
      if (c === 60) return hex();
      if (c === 91) { i++; return list(() => b[i] === 93 && (i += 1)); }
      if (ENDS.has(c)) { i++; return null; }  // out of place
      const w = word();
      return /^[-+.\d]/.test(w) ? parseFloat(w.replace(/^([-+])[-+]+/, '$1')) || 0 : { op: w };
    }
    function list(ends) {
      const out = [];
      for (skip(); i < b.length && !ends(); skip()) out.push(value());
      return out;
    }
    for (skip(); i < b.length; skip()) {
      if (from < 0) from = i;
      const v = value();
      if (!v?.op) { args.push(v); continue; }
      if (v.op === 'true' || v.op === 'false' || v.op === 'null') { args.push(v); continue; }
      if (v.op === 'BI') {
        // A picture among the commands: after ID come its bytes, up to an EI that stands by itself.
        while (i < b.length && !(b[i] === 73 && b[i + 1] === 68 && SPACE.has(b[i + 2]) && SPACE.has(b[i - 1]))) i++;
        for (i += 3; i < b.length && !(b[i] === 69 && b[i + 1] === 73 && SPACE.has(b[i - 1]) && (i + 2 >= b.length || SPACE.has(b[i + 2]))); i++);
        i += 2;
      }
      yield { op: v.op, args, from, to: i };
      args = [];
      from = -1;
    }
  }

  const inside = (p, quad) => {
    let side = 0;
    for (let i = 0; i < quad.length; i++) {
      const [ax, ay] = quad[i], [bx, by] = quad[(i + 1) % quad.length];
      const z = (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
      if (!z) continue;
      if (side && Math.sign(z) !== side) return false;
      side = Math.sign(z);
    }
    return true;
  };

  // Whether two areas with four corners have a place in common: no side of either has all of the other beyond it.
  const meets = (a, b) => [[a, b], [b, a]].every(([q, other]) => q.every(([x, y], i) => {
    const [x2, y2] = q[(i + 1) % 4], side = (p) => (x2 - x) * (p[1] - y) - (y2 - y) * (p[0] - x);
    const own = q.map(side).reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0);
    return other.some((p) => side(p) * own > 0);
  }));

  // Takes the letters whose middle is in one of spots out of a page. doc: a pdf-lib PDFDocument. index: the page,
  // from 0. spots: each the four corners of an area, [[x, y], …], in the PDF's points. Returns how many went.
  // cover: where a white box comes, the pictures under it go too. cover.partly is set if one is only partly under it.
  function eraseText(lib, doc, index, spots, cover = null) {
    const { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, StandardFontEmbedder } = lib;
    const { context } = doc, N = PDFName.of;
    const look = (o) => (o instanceof PDFRef ? context.lookup(o) : o);
    const dictOf = (o) => { o = look(o); return o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null; };
    const num = (o) => { o = look(o); return o instanceof PDFNumber ? o.asNumber() : undefined; };
    const nums = (o) => { o = look(o); return o instanceof PDFArray ? o.asArray().map((v) => num(v) ?? 0) : null; };
    const bytesOf = (s) => (s = look(s), s instanceof PDFRawStream ? lib.decodePDFRawStream(s).decode() : s?.getUnencodedContents?.() || new Uint8Array());
    const erased = new Set();  // the numbers of the marked parts that letters went from
    let gone = 0;

    const fonts = new Map();
    function fontOf(dict) {
      if (!dict) return { size: 1, width: () => 500 };
      if (!fonts.has(dict)) fonts.set(dict, readFont(dict));
      return fonts.get(dict);
    }
    // How many bytes a letter of a font takes, and how wide each is, in thousandths of its size.
    function readFont(dict) {
      const kind = look(dict.get(N('Subtype')));
      if (kind !== N('Type0')) {
        const first = num(dict.get(N('FirstChar'))) || 0, widths = nums(dict.get(N('Widths')));
        const k = kind === N('Type3') ? (nums(dict.get(N('FontMatrix'))) || [0.001])[0] * 1000 : 1;
        const missing = num(dictOf(dict.get(N('FontDescriptor')))?.get(N('MissingWidth')));
        const own = widths ? null : standardWidths(dict);
        return { size: 1, space: true, width: (c) => (widths ? (widths[c - first] ?? missing ?? 0) * k : own?.(c) ?? missing ?? 500) };
      }
      const under = dictOf(look(dict.get(N('DescendantFonts')))?.get(0)), encoding = look(dict.get(N('Encoding')));
      const wide = new Map(), w = look(under?.get(N('W'))), usual = num(under?.get(N('DW'))) ?? 1000;
      for (let i = 0; w instanceof PDFArray && i < w.size();) {
        const a = num(w.get(i)), b = look(w.get(i + 1));
        if (b instanceof PDFArray) { nums(b).forEach((v, n) => wide.set(a + n, v)); i += 2; } else {
          const last = num(b), v = num(w.get(i + 2));
          for (let c = a; c <= last && c - a < 65536; c++) wide.set(c, v);
          i += 3;
        }
      }
      // A table of the PDF's own says how long its codes are, and which letter each is for.
      const map = encoding instanceof PDFStream ? readMap(bytesOf(encoding)) : null;
      const down = map ? map.down : /-V$/.test(encoding?.asString?.() || '') || num(encoding?.dict?.get(N('WMode'))) === 1;
      return { size: map?.size || 2, down, width: (c) => (down ? -1000 : wide.get(map?.cid(c) ?? c) ?? usual) };
    }
    function readMap(bytes) {
      const s = String.fromCharCode(...bytes.slice(0, 200000).filter((c) => c < 128)), hex = (h) => parseInt(h, 16);
      const size = Math.max(1, (/begincodespacerange\s*<([0-9a-f]+)>/i.exec(s)?.[1].length || 4) / 2);
      const ranges = [];
      for (const [, body] of s.matchAll(/begincidrange([\s\S]*?)endcidrange/g)) for (const [, a, b, c] of body.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(\d+)/gi)) ranges.push([hex(a), hex(b), Number(c)]);
      for (const [, body] of s.matchAll(/begincidchar([\s\S]*?)endcidchar/g)) for (const [, a, c] of body.matchAll(/<([0-9a-f]+)>\s*(\d+)/gi)) ranges.push([hex(a), hex(a), Number(c)]);
      return { size, down: /\/WMode\s+1/.test(s), cid: (c) => { const r = ranges.find(([a, b]) => c >= a && c <= b); return r ? r[2] + c - r[0] : undefined; } };
    }
    // The fonts every reader has can come without their widths.
    function standardWidths(dict) {
      const name = look(dict.get(N('BaseFont')))?.asString?.().slice(1) || '';
      const face = /cour/i.test(name) ? 'Courier' : /times|serif|roman/i.test(name) ? 'Times' : /symbol/i.test(name) ? 'Symbol' : /zapf/i.test(name) ? 'ZapfDingbats' : 'Helvetica';
      const bold = /bold/i.test(name), slant = /ital|obli/i.test(name);
      const style = face === 'Times' ? (bold ? (slant ? '-BoldItalic' : '-Bold') : slant ? '-Italic' : '-Roman') : /Symbol|Zapf/.test(face) ? '' : (bold || slant ? '-' : '') + (bold ? 'Bold' : '') + (slant ? 'Oblique' : '');
      const { font, encoding } = StandardFontEmbedder.for(face + style);
      const byName = new Map(font.CharMetrics.map((m) => [m.N, m.WX]));
      const names = new Map(encoding.supportedCodePoints.map((u) => encoding.encodeUnicodeCodePoint(u)).map(({ code, name }) => [code, name]));
      const changes = new Map(), list = look(dictOf(dict.get(N('Encoding')))?.get(N('Differences')));
      let code = 0;
      for (const v of list instanceof PDFArray ? list.asArray() : []) { const n = num(v); n !== undefined ? (code = n) : changes.set(code++, look(v)?.asString?.().slice(1)); }
      return (c) => byName.get(changes.get(c) ?? names.get(c));
    }

    // What the commands in bytes come to without the letters: new bytes, or null if none go. resources: what
    // their names stand for; base: where they are on the page. put(name, ref) is told of a changed drawing.
    function without(bytes, resources, base, put, deep) {
      const part = (kind, name) => dictOf(resources?.get(N(kind)))?.get(N(name));
      const edits = [], marked = [], stack = [];
      let g = { ctm: base, tc: 0, tw: 0, th: 1, tl: 0, ts: 0, size: 0, font: fontOf(null) }, tm = [1, 0, 0, 1, 0, 0], line = tm;
      const next = (x, y) => (tm = line = mul([1, 0, 0, 1, x, y], line));

      function show(c, list) {
        const { font, size, th } = g, out = [], before = gone;
        let gap = 0, run = [];
        const flush = () => { if (run.length) out.push('<' + run.map((v) => v.toString(16).padStart(2, '0')).join('') + '>'); run = []; };
        const space = (n) => { if (n) { flush(); out.push(String(Math.round(n * 1000) / 1000)); } };
        const move = (d) => (tm = mul(font.down ? [1, 0, 0, 1, 0, d] : [1, 0, 0, 1, d * th, 0], tm));
        for (const v of list) {
          if (typeof v === 'number') { gap += v; move((-v / 1000) * size); continue; }
          for (let i = 0; i + font.size <= (v?.bytes?.length || 0); i += font.size) {
            const own = v.bytes.slice(i, i + font.size), code = own.reduce((n, b) => n * 256 + b, 0);
            const w = font.width(code), more = g.tc + (font.size === 1 && code === 32 ? g.tw : 0);
            const [x, y] = font.down ? [0, (w / 2000) * size] : [(w / 2000) * size * th, 0.25 * size + g.ts];
            const middle = at(mul(tm, g.ctm), x, y);
            if (spots.some((s) => inside(middle, s))) {
              gap -= w + (size ? (more / size) * 1000 : 0);
              gone++;
            } else {
              space(gap);
              gap = 0;
              run.push(...own);
            }
            move((w / 1000) * size + more);
          }
        }
        if (gone === before) return;
        space(gap);
        flush();
        let start = '';
        if (c.op === "'") start = 'T* ';
        if (c.op === '"') start = `${c.args[0]} Tw ${c.args[1]} Tc T* `;
        edits.push([c.from, c.to, `${start}[${out.join(' ')}] TJ`]);
        // What a reader is told the text says, for all of it at once, would still say it.
        for (const m of marked) if (m) m.told = true;
      }

      for (const c of commands(bytes)) {
        const [a, b2] = c.args, n = c.args;
        switch (c.op) {
          case 'q': stack.push({ ...g }); break;
          case 'Q': if (stack.length) g = stack.pop(); break;
          case 'cm': g.ctm = mul(n, g.ctm); break;
          case 'BT': tm = line = [1, 0, 0, 1, 0, 0]; break;
          case 'Tc': g.tc = a; break;
          case 'Tw': g.tw = a; break;
          case 'Tz': g.th = a / 100; break;
          case 'TL': g.tl = a; break;
          case 'Ts': g.ts = a; break;
          case 'Tf': g.font = fontOf(dictOf(part('Font', a?.name))); g.size = b2; break;
          case 'Td': next(a, b2); break;
          case 'TD': g.tl = -b2; next(a, b2); break;
          case 'Tm': tm = line = n.slice(0, 6); break;
          case 'T*': next(0, -g.tl); break;
          case 'Tj': show(c, [a]); break;
          case 'TJ': show(c, a || []); break;
          case "'": next(0, -g.tl); show(c, [a]); break;
          case '"': g.tw = a; g.tc = b2; next(0, -g.tl); show(c, [n[2]]); break;
          case 'gs': {
            const set = look(dictOf(part('ExtGState', a?.name))?.get(N('Font')));
            if (set instanceof PDFArray) { g.font = fontOf(dictOf(set.get(0))); g.size = num(set.get(1)); }
            break;
          }
          case 'BMC': case 'BDC': marked.push(c.op === 'BDC' ? c : null); break;
          case 'EMC': { const m = marked.pop(); if (m?.told) untell(m); break; }
          case 'Do': drawing(a?.name); break;
          case 'BI': if (under()) edits.push([c.from, c.to, '']); break;
        }
      }

      function untell(m) {
        const [tag, props] = m.args, own = props?.dict ? null : dictOf(part('Properties', props?.name));
        const id = props?.dict ? props.dict[props.dict.findIndex((v) => v?.name === 'MCID') + 1] : num(own?.get(N('MCID')));
        if (typeof id === 'number') erased.add(id);
        const says = props?.dict ? props.dict.some((v) => v?.name === 'ActualText') : own?.has(N('ActualText'));
        own?.delete(N('ActualText'));
        if (says) edits.push([m.from, m.to, `/${tag.name} ${typeof id === 'number' ? `<</MCID ${id}>> BDC` : 'BMC'}`]);
      }

      // Whether the picture drawn now is all under the cover.
      function under() {
        const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => at(g.ctm, x, y));
        if (!cover || !spots.some((s) => meets(corners, s))) return false;
        if (spots.some((s) => corners.every((p) => inside(p, s)))) return true;
        cover.partly = true;
        return false;
      }
      function uses(name) { return [...commands(bytes)].filter((c) => c.op === 'Do' && c.args[0]?.name === name).length; }

      // A drawing used on a page, perhaps on others too, so it's changed in a copy.
      function drawing(name) {
        const ref = part('XObject', name), form = look(ref);
        if (form instanceof PDFStream && look(form.dict.get(N('Subtype'))) === N('Image')) {
          if (!under()) return;
          // Shown elsewhere on the page too, it would be missing there.
          if (uses(name) > 1) cover.partly = true;
          else put(name, context.register(context.flateStream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 0, 0] })));
          return;
        }
        if (deep > 12 || !(form instanceof PDFStream) || look(form.dict.get(N('Subtype'))) !== N('Form')) return;
        const own = dictOf(form.dict.get(N('Resources'))), changed = new Map();
        const matrix = nums(form.dict.get(N('Matrix'))) || [1, 0, 0, 1, 0, 0];
        const left = without(bytesOf(form), own || resources, mul(matrix, g.ctm), (key, to) => changed.set(key, to), deep + 1);
        if (!left && !changed.size) return;
        const extra = {};
        for (const [key, value] of form.dict.entries()) if (!['Length', 'Filter', 'DecodeParms'].includes(key.asString().slice(1))) extra[key.asString().slice(1)] = value;
        if (changed.size) extra.Resources = withDrawings(own || resources, changed);
        put(name, context.register(context.flateStream(left || bytesOf(form), extra)));
      }

      if (!edits.length) return null;
      edits.sort((x, y) => x[0] - y[0]);
      const parts = [], enc = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
      let done = 0;
      for (const [from, to, text] of edits) { parts.push(bytes.subarray(done, from), enc(text)); done = to; }
      parts.push(bytes.subarray(done));
      const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
      let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return out;
    }
    function withDrawings(resources, changed) {
      const copy = resources.clone(context), forms = dictOf(resources.get(N('XObject'))).clone(context);
      for (const [name, ref] of changed) forms.set(N(name), ref);
      copy.set(N('XObject'), forms);
      return copy;
    }

    // Tags, for screen readers, can say the same words again: the one for a part, and those it's in.
    function untag(tag, page, seen) {
      if (seen.has(tag)) return false;
      seen.add(tag);
      const on = tag.get(N('Pg')) || page, k = look(tag.get(N('K')));
      let hit = false;
      for (const kid of k instanceof PDFArray ? k.asArray() : [k]) {
        const part = dictOf(kid), id = num(part ? part.get(N('MCID')) : kid);
        if (id !== undefined ? erased.has(id) && (part?.get(N('Pg')) || on) === ref : part && untag(part, on, seen)) hit = true;
      }
      if (hit) for (const key of ['ActualText', 'Alt', 'E', 'T']) tag.delete(N(key));
      return hit;
    }

    const { node, ref } = doc.getPage(index), contents = look(node.get(N('Contents')));
    const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    const all = streams.map(bytesOf), joined = new Uint8Array(all.reduce((s, p) => s + p.length + 1, 0));
    let o = 0;
    for (const p of all) { joined.set(p, o); joined[(o += p.length)] = 10; o++; }
    const resources = dictOf(node.getInheritableAttribute(N('Resources'))), changed = new Map();
    const left = without(joined, resources, [1, 0, 0, 1, 0, 0], (name, ref) => changed.set(name, ref), 0);
    // In a list, which pdf-lib adds to for what's written after.
    if (left) node.set(N('Contents'), context.obj([context.register(context.flateStream(left))]));
    if (changed.size) node.set(N('Resources'), withDrawings(resources, changed));
    if (gone || cover) for (const key of ['Thumb', 'PieceInfo']) node.delete(N(key));  // the page once more, small or for the program that made it
    const tags = dictOf(doc.catalog.get(N('StructTreeRoot')));
    if (tags && erased.size) untag(tags, null, new Set());
    return gone;
  }

  return { eraseText, commands };
});
