// Signing a PDF: an item drawn where it was shown, upright as shown, on pages turned
// 0, 90, 180 and 270 degrees and on a page whose crop box is offset. Places it with the
// app's own code, saves with pdf-lib, then reads the result back with pdf.js and checks
// where the picture landed on the page as displayed.
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { PDFDocument, degrees } = require('pdf-lib');
const { pdfPlacement } = require('../src/renderer/pdf-place.js');
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url).href;

const PT = 96 / 72;
// A 2x2 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwnwEJMOIUAAD8Ag3xl3mQ5gAAAABJRU5ErkJggg==', 'base64');
const pages = [
  { rotate: 0 }, { rotate: 90 }, { rotate: 180 }, { rotate: 270 },
  { rotate: 90, crop: [50, 60, 400, 500] },
];
const item = { x: 40, y: 70, w: 120, h: 50 };

const src = await PDFDocument.create();
for (const p of pages) {
  const page = src.addPage([595, 842]);
  page.setRotation(degrees(p.rotate));
  if (p.crop) page.setCropBox(...p.crop);
}
const srcBytes = await src.save();

const load = (data) => pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, disableFontFace: true }).promise;
const shown = await load(srcBytes);
const out = await PDFDocument.load(srcBytes);
const image = await out.embedPng(PNG);
for (let i = 0; i < pages.length; i++) {
  const viewport = (await shown.getPage(i + 1)).getViewport({ scale: PT });
  const at = pdfPlacement(item, viewport, PT);
  out.getPage(i).drawImage(image, { x: at.x, y: at.y, width: at.width, height: at.height, rotate: degrees(at.rotation) });
}
const saved = await load(await out.save());

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const near = (a, b, what) => assert.ok(Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5, `${what}: got ${a.map((v) => v.toFixed(1))}, want ${b}`);

for (let i = 0; i < pages.length; i++) {
  const page = await saved.getPage(i + 1);
  const viewport = page.getViewport({ scale: PT });
  const ops = await page.getOperatorList();
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let found = null;
  ops.fnArray.forEach((fn, j) => {
    if (fn === pdfjs.OPS.save) stack.push(ctm);
    else if (fn === pdfjs.OPS.restore) ctm = stack.pop();
    else if (fn === pdfjs.OPS.transform) ctm = mul(ctm, ops.argsArray[j]);
    else if (fn === pdfjs.OPS.paintImageXObject) found = ctm;
  });
  assert.ok(found, `page ${i + 1}: the picture was drawn`);
  const onScreen = (x, y) => viewport.convertToViewportPoint(...apply(found, x, y));
  const what = `page ${i + 1} (turned ${pages[i].rotate}${pages[i].crop ? ', cropped' : ''})`;
  // In a PDF picture, (0, 1) is its top left and (1, 0) its bottom right.
  near(onScreen(0, 1), [item.x, item.y], what + ', top left');
  near(onScreen(1, 0), [item.x + item.w, item.y + item.h], what + ', bottom right');
}
console.log(`ok: signed PDF items land where shown, upright, on ${pages.length} turned or cropped pages`);
