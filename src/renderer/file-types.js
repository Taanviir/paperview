// The file types Paperview opens. src/main.js requires this file, the page loads it with a
// <script> tag, and build/installer-nsh.js registers each type with Windows.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FileTypes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const KINDS = {
    docx: { label: 'Word documents', exts: ['docx'] },
    pdf: { label: 'PDF documents', exts: ['pdf'] },
    pptx: { label: 'PowerPoint presentations', exts: ['pptx'] },
    sheet: { label: 'Spreadsheets', exts: ['xlsx', 'xlsm', 'xls', 'ods', 'csv', 'tsv'] },
    image: { label: 'Images', exts: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg', 'ico'] },
    text: { label: 'Text and Markdown', exts: ['txt', 'md', 'markdown'] },
    html: { label: 'Web pages', exts: ['html', 'htm'] },
  };
  const ALL_EXTS = Object.values(KINDS).flatMap((k) => k.exts);
  const extOf = (name) => (name.match(/\.([^.\\/]+)$/) || ['', ''])[1].toLowerCase();
  // A key of KINDS, or null for anything else
  const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].exts.includes(extOf(name))) || null;
  return { KINDS, ALL_EXTS, extOf, kindOf };
});
