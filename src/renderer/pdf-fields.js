// Form fields whose text the PDF's own fonts can't show, such as Arabic in Helvetica. The text itself
// is in the field, but other programs show the field empty, so it gets a picture of the text to show.
// The page loads this with a <script> tag; test/pdf-fields.test.mjs checks it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PdfFields = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // lib: pdf-lib. doc: a PDFDocument. id: a field's box as PDF.js names it, "12R" or "12R3".
  function boxOf({ PDFDict, PDFRef }, doc, id) {
    const [, n, gen] = /^(\d+)R(\d*)$/.exec(id) || [];
    const box = n && doc.context.lookup(PDFRef.of(Number(n), Number(gen || 0)));
    return box instanceof PDFDict ? box : null;
  }

  // Of these boxes, the ones with nothing to show.
  function blankFields(lib, doc, ids) {
    const { PDFDict, PDFName } = lib;
    return ids.filter((id) => {
      const look = boxOf(lib, doc, id)?.lookup(PDFName.of('AP'));
      return !(look instanceof PDFDict && look.has(PDFName.of('N')));
    });
  }

  const matrixOf = (turn, w, h) => ({ 90: [0, 1, -1, 0, w, 0], 180: [-1, 0, 0, -1, w, h], 270: [0, -1, 1, 0, 0, h] })[turn] || [1, 0, 0, 1, 0, 0];

  // png: the text on nothing, as large as the box is once turned back. turn: how far the box's
  // content is turned, in degrees. fill and line: colours, as three numbers up to 255, or null.
  async function setPicture(lib, doc, id, { png, turn = 0, fill, line, lineWidth = 0 }) {
    const { PDFArray, PDFName } = lib;
    const box = boxOf(lib, doc, id), rect = box.lookup(PDFName.of('Rect'), PDFArray).asRectangle();
    const [w, h] = turn % 180 ? [rect.height, rect.width] : [rect.width, rect.height];
    const image = await doc.embedPng(png);
    const rgb = (c) => [...c].map((v) => +(v / 255).toFixed(3)).join(' ');
    const draw = [
      fill && `q ${rgb(fill)} rg 0 0 ${w} ${h} re f Q`,
      line && lineWidth && `q ${rgb(line)} RG ${lineWidth} w ${lineWidth / 2} ${lineWidth / 2} ${w - lineWidth} ${h - lineWidth} re S Q`,
      `/Tx BMC q ${w} 0 0 ${h} 0 0 cm /Text Do Q EMC`,
    ].filter(Boolean).join('\n');
    const look = doc.context.stream(draw, {
      Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h], Matrix: matrixOf(turn, rect.width, rect.height), Resources: { XObject: { Text: image.ref } },
    });
    box.set(PDFName.of('AP'), doc.context.obj({ N: doc.context.register(look) }));
  }

  const formOf = ({ PDFDict, PDFName }, doc) => {
    const form = doc.catalog.lookup(PDFName.of('AcroForm'));
    return form instanceof PDFDict ? form : null;
  };
  // Whether other programs are told to draw the fields themselves, which they'd do without the pictures.
  const drawnByOthers = (lib, doc) => String(formOf(lib, doc)?.lookup(lib.PDFName.of('NeedAppearances'))) === 'true';
  const keepPictures = (lib, doc) => formOf(lib, doc)?.delete(lib.PDFName.of('NeedAppearances'));

  return { blankFields, setPicture, drawnByOthers, keepPictures };
});
