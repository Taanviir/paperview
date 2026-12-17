// Where an item shown on a PDF page goes in the PDF itself. The page loads this with a
// <script> tag; test/pdf-place.test.mjs checks it against pdf.js on rotated and cropped pages.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PdfPlace = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // item: { x, y, w, h } in CSS pixels on the page as shown. viewport: the pdf.js viewport
  // the page was drawn with. cssPerPoint: its scale. Returns pdf-lib drawImage options;
  // rotation turns the picture with the page, so it stays upright as shown.
  function pdfPlacement(item, viewport, cssPerPoint) {
    const [x, y] = viewport.convertToPdfPoint(item.x, item.y + item.h);  // lower left as shown
    return { x, y, width: item.w / cssPerPoint, height: item.h / cssPerPoint, rotation: viewport.rotation };
  }
  return { pdfPlacement };
});
