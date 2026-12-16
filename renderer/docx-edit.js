// Embeds stamps (signature or text, both as PNG) into a .docx as floating images.
// Each stamp is anchored to a body paragraph; paragraph indexes follow the same walk
// docx-preview uses when it parses the body (p, tbl > tr > tc, sdt > sdtContent).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DocxEdit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NS = {
    w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
    pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
    r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
    ct: 'http://schemas.openxmlformats.org/package/2006/content-types',
  };
  const IMAGE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
  const EMU_PER_PX = 9525;

  function elements(node, localName) {
    const out = [];
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && (!localName || c.localName === localName)) out.push(c);
    }
    return out;
  }

  // Inside a table cell only <w:p> and <w:tbl> count, matching docx-preview.
  function bodyParagraphs(container) {
    const out = [];
    (function walk(node, inCell) {
      for (const el of elements(node)) {
        if (el.namespaceURI !== NS.w) continue;
        if (el.localName === 'p') out.push(el);
        else if (el.localName === 'tbl') {
          for (const tr of elements(el, 'tr')) for (const tc of elements(tr, 'tc')) walk(tc, true);
        } else if (el.localName === 'sdt' && !inCell) {
          const content = elements(el, 'sdtContent')[0];
          if (content) walk(content, false);
        }
      }
    })(container, false);
    return out;
  }

  function base64ToBytes(dataUrl) {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function anchorRun({ relId, docPrId, name, x, y, w, h }) {
    const emu = (px) => Math.round(px * EMU_PER_PX);
    return `<w:r xmlns:w="${NS.w}" xmlns:wp="${NS.wp}" xmlns:a="${NS.a}" xmlns:pic="${NS.pic}" xmlns:r="${NS.r}"><w:drawing>` +
      `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251660000 + docPrId}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="column"><wp:posOffset>${emu(x)}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="paragraph"><wp:posOffset>${emu(y)}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${emu(w)}" cy="${emu(h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>` +
      `<wp:docPr id="${docPrId}" name="${name}"/>` +
      `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
      `<a:graphic><a:graphicData uri="${NS.pic}"><pic:pic>` +
      `<pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${name}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
  }

  /**
   * stamps: [{ paraIndex, x, y, w, h, png }]
   *   x: px from the left edge of the text column; y: px from the top of the paragraph;
   *   w/h: size in px (96 dpi); png: data URL.
   */
  async function applyStamps(data, stamps, { JSZip, DOMParser, XMLSerializer }) {
    const zip = await JSZip.loadAsync(data);
    const parser = new DOMParser();
    const serializer = new XMLSerializer();
    const read = async (p) => parser.parseFromString(await zip.file(p).async('string'), 'application/xml');

    // The main part is usually word/document.xml, but the package's root rels decide.
    const rootRels = await read('_rels/.rels');
    const main = Array.from(rootRels.documentElement.getElementsByTagNameNS(NS.rel, 'Relationship'))
      .find((r) => /\/officeDocument$/.test(r.getAttribute('Type')));
    if (!main) throw new Error('This file has no main document part.');
    const docPath = main.getAttribute('Target').replace(/^\//, '');
    const docDir = docPath.slice(0, docPath.lastIndexOf('/') + 1);
    const relsPath = docDir + '_rels/' + docPath.slice(docDir.length) + '.rels';
    const doc = await read(docPath);
    const rels = zip.file(relsPath)
      ? await read(relsPath)
      : parser.parseFromString(`<Relationships xmlns="${NS.rel}"/>`, 'application/xml');
    const types = await read('[Content_Types].xml');

    const body = doc.getElementsByTagNameNS(NS.w, 'body')[0];
    const paragraphs = bodyParagraphs(body);
    if (!paragraphs.length) throw new Error('This document has no paragraphs to attach to.');

    const relIds = new Set(Array.from(rels.documentElement.getElementsByTagNameNS(NS.rel, 'Relationship')).map((r) => r.getAttribute('Id')));
    let relN = relIds.size + 1;
    const nextRelId = () => { while (relIds.has('rIdStamp' + relN)) relN++; relIds.add('rIdStamp' + relN); return 'rIdStamp' + relN; };

    let docPrId = 0;
    for (const el of Array.from(doc.getElementsByTagNameNS(NS.wp, 'docPr'))) {
      docPrId = Math.max(docPrId, parseInt(el.getAttribute('id'), 10) || 0);
    }

    let mediaN = 1;
    const mediaName = () => { while (zip.file(`${docDir}media/stamp${mediaN}.png`)) mediaN++; return `stamp${mediaN}.png`; };

    for (const s of stamps) {
      const p = paragraphs[Math.min(Math.max(s.paraIndex, 0), paragraphs.length - 1)];
      const file = mediaName();
      zip.file(docDir + 'media/' + file, base64ToBytes(s.png));

      const relId = nextRelId();
      const rel = rels.createElementNS(NS.rel, 'Relationship');
      rel.setAttribute('Id', relId);
      rel.setAttribute('Type', IMAGE_REL);
      rel.setAttribute('Target', 'media/' + file);
      rels.documentElement.appendChild(rel);

      docPrId++;
      const frag = parser.parseFromString(anchorRun({ relId, docPrId, name: 'Stamp ' + docPrId, ...s }), 'application/xml');
      const run = doc.importNode(frag.documentElement, true);
      const pPr = elements(p, 'pPr')[0];
      p.insertBefore(run, pPr ? pPr.nextSibling : p.firstChild);
    }

    const hasPng = Array.from(types.documentElement.getElementsByTagNameNS(NS.ct, 'Default'))
      .some((d) => (d.getAttribute('Extension') || '').toLowerCase() === 'png');
    if (!hasPng) {
      const d = types.createElementNS(NS.ct, 'Default');
      d.setAttribute('Extension', 'png');
      d.setAttribute('ContentType', 'image/png');
      types.documentElement.insertBefore(d, types.documentElement.firstChild);
    }

    zip.file(docPath, serializer.serializeToString(doc));
    zip.file(relsPath, serializer.serializeToString(rels));
    zip.file('[Content_Types].xml', serializer.serializeToString(types));
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  // Gives each body paragraph in docx-preview's parse tree the classes "pv-para pv-para-<index>",
  // numbered in the same order as bodyParagraphs walks the XML, so the viewer can tell
  // applyStamps which paragraph a stamp sits next to.
  function tagParagraphs(parsed) {
    let i = 0;
    (function walk(children) {
      for (const el of children || []) {
        if (el.type === 'paragraph') el.className = [el.className, 'pv-para', 'pv-para-' + i++].filter(Boolean).join(' ');
        else if (el.type === 'table' || el.type === 'row' || el.type === 'cell') walk(el.children);
      }
    })(parsed.documentPart.body.children);
  }

  return { applyStamps, bodyParagraphs, tagParagraphs };
});
