// Puts text, drawings, pictures, links and form fields onto the pages of a PDF. The page loads this with a
// <script> tag; test/pdf-write.test.mjs checks it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PdfWrite = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const n = (v) => String(Math.round(v * 1e4) / 1e4);
  const rgb = (hex) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
  const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

  // What turns an item's own CSS pixels, counted from its lower left up, into places on the PDF page.
  // viewport: the pdf.js one the page is shown with, which knows how it's turned, cropped and scaled.
  function frame({ x, y, h }, viewport) {
    const pt = (a, b) => viewport.convertToPdfPoint(a, b);
    const [ox, oy] = pt(x, y + h), [rx, ry] = pt(x + 1, y + h), [ux, uy] = pt(x, y + h - 1);
    return [rx - ox, ry - oy, ux - ox, uy - oy, ox, oy];
  }
  // An area of the page as its four corners in the PDF.
  const corners = ({ x, y, w, h }, viewport) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => viewport.convertToPdfPoint(a, b));
  function rectOf(quad) {
    const xs = quad.map((p) => p[0]), ys = quad.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  // The commands that draw an item, in its own pixels.
  function drawing(s) {
    const { h } = s, line = s.outline === false ? 0 : s.lineWidth || 0, out = [];
    if (s.line && line) out.push(`${rgb(s.line)} RG ${n(line)} w`);
    if (s.fill) out.push(`${rgb(s.fill)} rg`);
    const paint = s.fill ? (s.line && line ? 'B' : 'f') : 'S';
    const up = ([x, y]) => `${n(x)} ${n(h - y)}`;
    if (s.kind === 'box') {
      const d = line / 2, w = s.w - line, t = s.h - line;
      if (s.shape !== 'ellipse') return [...out, `${n(d)} ${n(d)} ${n(w)} ${n(t)} re ${paint}`].join('\n');
      const rx = w / 2, ry = t / 2, cx = s.w / 2, cy = s.h / 2, k = 0.5523;
      const curve = (...p) => p.map(n).join(' ') + ' c';
      return [...out, `${n(cx + rx)} ${n(cy)} m`, curve(cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry), curve(cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy),
        curve(cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry), curve(cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy), `h ${paint}`].join('\n');
    }
    out.push('1 J 1 j');
    if (s.kind === 'pen') {
      for (const points of s.strokes) out.push(points.map((p, i) => `${up(p)} ${i ? 'l' : 'm'}`).join(' ') + (points.length === 1 ? ` ${up(points[0])} l` : '') + ' S');
      return out.join('\n');
    }
    const [a, b] = s.ends;
    out.push(`${up(a)} m ${up(b)} l S`);
    if (s.arrow) for (const p of barbs(a, b, line)) out.push(`${up(p)} m ${up(b)} l S`);
    return out.join('\n');
  }
  // Where the two strokes of an arrow's head start.
  function barbs(a, b, line) {
    const way = Math.atan2(b[1] - a[1], b[0] - a[0]), long = Math.min(8 + line * 3, Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    return [-0.5, 0.5].map((t) => [b[0] - long * Math.cos(way + t), b[1] - long * Math.sin(way + t)]);
  }

  // Text that others can read as it's drawn. In joined Arabic letters, or those made of several parts, they can't:
  // there what's drawn says nothing, and an unseen copy on top says it, each letter where it is.
  const PLAIN = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\s]*$/u, COMBINED = /\p{M}|\p{Extended_Pictographic}/u;
  const isPlain = (text) => PLAIN.test(text) && !COMBINED.test(text) && !/[\u0660-\u0669\u06f0-\u06f9]/.test(text);

  function writer(lib, doc) {
    const { PDFDict, PDFName, PDFRef, PDFString } = lib;
    const { context } = doc, N = PDFName.of;
    const streamBytes = (s) => lib.decodePDFRawStream(s).decode();

    // Runs commands on a page, with q and cm around them, so that nothing after them changes. pdf-lib does the
    // same for what's on the page already.
    function run(page, matrix, commands) {
      page.node.addContentStream(context.register(context.flateStream(enc(`q ${matrix.map((v) => String(Math.round(v * 1e6) / 1e6)).join(' ')} cm\n${commands}\nQ\n`))));
    }

    // Text that was typeset on a page of its own, embedded at once with the others of its kind (isPlain), as they share
    // their fonts. lines: what they say, with each letter's place:
    // [{ base, chars: [{ ch, x, w }] }] in pixels, left to right as seen.
    async function text(page, viewport, s, form) {
      const m = frame(s, viewport), { height } = form, k = 4 / 3, { margin = 0 } = s;  // 96 pixels to 72 points
      const plain = isPlain(s.text);
      await form.embed();
      if (!plain) hush(form.ref);
      const name = page.node.newXObject('PvText', form.ref);
      run(page, m, `${plain ? '' : '/Span <</ActualText ()>> BDC '}q ${n(k)} 0 0 ${n(k)} ${n(-margin)} ${n(s.h + margin - height * k)} cm ${name} Do Q${plain ? '' : ' EMC'}${plain ? '' : '\n' + unseen(page, s)}`);
    }

    const hushed = new Set();
    function hush(ref) {
      const form = context.lookup(ref);
      let said = '';
      for (const b of streamBytes(form)) said += String.fromCharCode(b);
      const extra = {};
      for (const [key, value] of form.dict.entries()) if (!['Length', 'Filter', 'DecodeParms'].includes(key.asString().slice(1))) extra[key.asString().slice(1)] = value;
      context.assign(ref, context.flateStream(enc(said.replace(/\/Span\s*<<\s*\/ActualText\s*<[^>]*>\s*>>\s*BDC/g, '/Span BMC')), extra));
      const fonts = context.lookup(context.lookup(form.dict.get(N('Resources')))?.get(N('Font')));
      for (const [, to] of fonts instanceof PDFDict ? fonts.entries() : []) {
        const font = context.lookup(to);
        let map = font.get(N('ToUnicode'));
        if (!(map instanceof PDFRef)) font.set(N('ToUnicode'), map = context.nextRef());
        if (hushed.has(map)) continue;
        hushed.add(map);
        // Readers leave out a letter that takes no room and shows nothing.
        const wide = context.lookup(font.get(N('Subtype'))) === N('Type0');
        const ranges = wide ? Array.from({ length: 256 }, (_v, i) => i.toString(16).padStart(2, '0')).map((h) => `<${h}00> <${h}FF> [${'<200B> '.repeat(256)}]`) : [`<00> <FF> [${'<200B> '.repeat(256)}]`];
        const parts = [];
        for (let i = 0; i < ranges.length; i += 100) parts.push(`${Math.min(100, ranges.length - i)} beginbfrange\n${ranges.slice(i, i + 100).join('\n')}\nendbfrange`);
        context.assign(map, context.flateStream(enc(cmap(wide ? '<0000> <FFFF>' : '<00> <FF>', parts.join('\n')))));
      }
    }
    const cmap = (space, body) => `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n${space}\nendcodespacerange\n${body}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;

    // The same text in letters that draw nothing, each as wide as the one it stands for.
    function unseen(page, s) {
      const out = ['BT 3 Tr'], fonts = [];
      const codeOf = (ch, w) => {
        const key = ch + w;
        let at = fonts.findIndex((f) => f.codes.has(key) || f.codes.size < 255);
        if (at < 0) at = fonts.push({ codes: new Map() }) - 1;
        const { codes } = fonts[at];
        if (!codes.has(key)) codes.set(key, { code: codes.size + 1, ch, w });
        return [at, codes.get(key).code];
      };
      const drawn = [];
      for (const line of s.lines) {
        let use = -1, run = '';
        const flush = () => { if (run) drawn.push(`<${run}> Tj`); run = ''; };
        if (!line.chars.length) continue;
        drawn.push(`1 0 0 1 ${n(line.chars[0].x)} ${n(s.h - line.base)} Tm`);
        for (const { ch, w } of line.chars) {
          const [at, code] = codeOf(ch, Math.max(1, Math.round((w / s.size) * 1000)));
          if (at !== use) { flush(); drawn.push([at]); use = at; }
          run += code.toString(16).padStart(2, '0');
        }
        flush();
      }
      const nothing = context.register(context.stream('0 0 d0'));
      const names = fonts.map(({ codes }) => {
        const all = [...codes.values()], u = (ch) => Array.from({ length: ch.length }, (_v, i) => ch.charCodeAt(i).toString(16).padStart(4, '0')).join('');
        const hex = (c) => c.toString(16).padStart(2, '0');
        const parts = [];
        for (let i = 0; i < all.length; i += 100) parts.push(`${Math.min(100, all.length - i)} beginbfchar\n${all.slice(i, i + 100).map((c) => `<${hex(c.code)}> <${u(c.ch)}>`).join('\n')}\nendbfchar`);
        const font = context.register(context.obj({
          Type: 'Font', Subtype: 'Type3', FontBBox: [0, -220, 1000, 900], FontMatrix: [0.001, 0, 0, 0.001, 0, 0], Resources: {},
          FirstChar: 1, LastChar: all.length, Widths: all.map((c) => c.w), CharProcs: { none: nothing },
          Encoding: { Type: 'Encoding', Differences: [1, ...all.map(() => 'none')] },
          ToUnicode: context.register(context.flateStream(enc(cmap('<00> <FF>', parts.join('\n'))))),
        }));
        return page.node.newFontDictionary('PvUnseen', font);
      });
      for (const d of drawn) out.push(Array.isArray(d) ? `${names[d[0]]} ${n(s.size)} Tf` : d);
      return [...out, 'ET'].join('\n');
    }

    // A box, an ellipse, a line, an arrow or strokes of a pen.
    const shape = (page, viewport, s) => run(page, frame(s, viewport), drawing(s));

    async function picture(page, viewport, s) {
      const image = await (s.bytes[0] === 0xff ? doc.embedJpg(s.bytes) : doc.embedPng(s.bytes));
      await image.embed();
      run(page, frame(s, viewport), `${n(s.w)} 0 0 ${n(s.h)} 0 0 cm ${page.node.newXObject('PvImage', image.ref)} Do`);
    }

    // A link to an address, or to a page, counted from 1.
    function link(page, viewport, s) {
      const Rect = rectOf(corners(s, viewport));
      const to = s.toPage ? { Dest: [doc.getPage(s.toPage - 1).ref, 'Fit'] } : { A: { S: 'URI', URI: PDFString.of(new URL(s.url).href.replace(/[()\\]/g, (c) => '%' + c.charCodeAt(0).toString(16))) } };
      page.node.addAnnot(context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect, Border: [0, 0, 0], F: 4, ...to })));
    }

    // A new field to fill in. s: { field: 'text', 'lines', 'tick' or 'list', name, options, needed }.
    function field(page, viewport, s) {
      const form = doc.getForm(), [x1, y1, x2, y2] = rectOf(corners(s, viewport)), turn = viewport.rotation % 360;
      const taken = new Set(form.getFields().map((f) => f.getName()));
      const wanted = (s.name || 'Field').replaceAll('.', ' ').trim() || 'Field';
      let name = wanted;
      for (let i = 2; taken.has(name) || [...taken].some((t) => t.startsWith(name + '.')); i++) name = `${wanted} (${i})`;
      const made = s.field === 'tick' ? form.createCheckBox(name) : s.field === 'list' ? form.createDropdown(name) : form.createTextField(name);
      if (s.field === 'lines') made.enableMultiline();
      if (s.field === 'list') made.addOptions(s.options);
      if (s.needed) made.enableRequired();
      const sideways = turn % 180 !== 0, w = x2 - x1, h = y2 - y1, border = 1;
      made.addToPage(page, {
        ...placed(turn, x1, y1, x2, y2), width: sideways ? h : w, height: sideways ? w : h, rotate: lib.degrees(turn),
        borderWidth: border, borderColor: lib.rgb(0.55, 0.6, 0.66), backgroundColor: lib.rgb(1, 1, 1),
      });
      if (s.field === 'text' || s.field === 'list') made.setFontSize(Math.max(6, Math.min(12, (sideways ? w : h) * 0.6)));
      if (s.field === 'lines') made.setFontSize(12);
      if (s.field !== 'tick') made.updateAppearances(form.getDefaultFont());
    }
    // pdf-lib turns a box about its corner.
    const placed = (turn, x1, y1, x2, y2) => (turn === 90 ? { x: x2, y: y1 } : turn === 180 ? { x: x2, y: y2 } : turn === 270 ? { x: x1, y: y2 } : { x: x1, y: y1 });

    return { text, shape, picture, link, field };
  }

  return { writer, isPlain, frame, corners, rectOf, barbs };
});
