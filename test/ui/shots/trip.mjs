// The folder in the site's pictures: a weekend at a lake, in most of the kinds of file
// Paperview opens. shots.js draws the photo and the video.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { office, deck } from '../fixtures.mjs';

const require = createRequire(import.meta.url);
const BLUE = '1F4E79';

export async function makeTrip(dir) {
  const put = (name, data) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  };
  put('Plan.docx', await plan());
  put('Train tickets.pdf', await tickets());
  put('Budget.xlsx', await budget());
  put('Ideas for Saturday.pptx', await ideas());
  put('Packing list.md', `# Packing list

## Clothes

- [x] Rain jacket
- [x] Warm jumper
- [ ] Swimming things
- [ ] Hiking boots, the *old* ones

## For the boat

- [x] Sun cream
- [ ] Snacks: apples, cheese, **a lot of chocolate**
- [ ] Speaker

> The cabin has towels and blankets. No need to bring any.

| Who | Brings |
| --- | --- |
| Mia | Coffee and the big pan |
| Sam | Board games |
| Leo | Charger, and a second charger |
`);
}

function plan() {
  const { xml, bytes } = office('word/document.xml', [['word/document.xml', 'wordprocessingml.document.main']]);
  const p = (t, { sz = 22, c = '333333', b = false, font = 'Segoe UI', before = 0, after = 120 } = {}) => `<w:p><w:pPr><w:spacing w:before="${before}" w:after="${after}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/>${b ? '<w:b/>' : ''}<w:color w:val="${c}"/><w:sz w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const h = (t) => p(t, { sz: 28, c: BLUE, b: true, font: 'Georgia', before: 280 });
  const body = [p('A weekend at the lake', { sz: 52, c: BLUE, b: true, font: 'Georgia', after: 60 }), p('Mia, Sam and Leo, 12 to 14 June', { c: '7A7A7A', after: 200 }),
    h('Friday'), p('Train at 16:10 from platform 4. We get to the village at 18:35, and the cabin is a ten minute walk along the water.'), p('Dinner at the cabin. Sam cooks.'),
    h('Saturday'), p('Boat from the jetty at 10:00. Bring sun cream, because there is no shade out there.'), p('In the afternoon: the waterfall if it is dry, board games if it is not.'),
    h('Sunday'), p('Slow breakfast. Swim before we pack, whatever the weather.'), p('Train home at 15:20. Leave the key in the blue box by the door.')].join('');
  xml('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1440" w:bottom="1300" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return bytes();
}

async function tickets() {
  const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const [bold, plain] = [await doc.embedFont(StandardFonts.HelveticaBold), await doc.embedFont(StandardFonts.Helvetica)];
  const blue = rgb(0.12, 0.31, 0.47), grey = rgb(0.45, 0.47, 0.5), ink = rgb(0.13, 0.14, 0.17);
  for (const [from, to, leaves, arrives, day] of [['City Central', 'Lakeside', '16:10', '18:35', 'Friday 12 June'], ['Lakeside', 'City Central', '15:20', '17:45', 'Sunday 14 June']]) {
    const page = doc.addPage([640, 360]);
    const text = (t, x, y, size, font = plain, color = ink) => page.drawText(t, { x, y, size, font, color });
    page.drawRectangle({ x: 0, y: 300, width: 640, height: 60, color: blue });
    text('Train ticket', 36, 321, 20, bold, rgb(1, 1, 1));
    text(day, 604 - plain.widthOfTextAtSize(day, 14), 323, 14, plain, rgb(1, 1, 1));
    text(from, 36, 236, 30, bold);
    text(leaves, 36, 200, 22, plain, blue);
    text(to, 330, 236, 30, bold);
    text(arrives, 330, 200, 22, plain, blue);
    page.drawLine({ start: { x: 36, y: 168 }, end: { x: 604, y: 168 }, thickness: 1, color: rgb(0.85, 0.86, 0.88), dashArray: [5, 5] });
    [['Travellers', '3 adults'], ['Coach', '7'], ['Seats', '41, 42, 43'], ['Price', '54.00']].forEach(([k, v], i) => { text(k, 36 + i * 105, 132, 11, plain, grey); text(v, 36 + i * 105, 112, 15, bold); });
    for (let x = 0, n = 7; x < 130; n = (n * 31 + 11) % 97) { const w = 1 + (n % 4); page.drawRectangle({ x: 470 + x, y: 40, width: w, height: 100, color: ink }); x += w + 1 + (n % 3); }
    text('Show this page on the train, on paper or on a screen.', 36, 48, 11, plain, grey);
  }
  return doc.save();
}

async function budget() {
  const XLSX = require('xlsx');
  const rows = [['What', 'Who paid', 'Amount', 'Each'], ['Train, there and back', 'Mia', 108, 36], ['Cabin, two nights', 'Sam', 240, 80], ['Boat for the day', 'Leo', 90, 30], ['Food', 'Mia', 75, 25], ['Ice cream', 'Everyone', 27, 9], ['Total', '', 540, 180]];
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 26 }, { wch: 14 }, { wch: 12 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(book, sheet, 'Trip');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Who', 'Owes'], ['Mia', 3], ['Sam', -60], ['Leo', 90]]), 'Who owes what');
  const zip = await require('jszip').loadAsync(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
  const change = async (name, ...swaps) => zip.file(name, swaps.reduce((xml, [from, to]) => xml.replace(from, to), await zip.file(name).async('string')));
  await change('xl/styles.xml',
    [/<fonts[^]*<\/fonts>/, '<fonts><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'],
    [/<fills[^]*<\/fills>/, `<fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${BLUE}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE9F5"/></patternFill></fill></fills>`],
    [/<cellXfs[^]*<\/cellXfs>/, '<cellXfs><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"/><xf fontId="2" fillId="3" borderId="0" applyFont="1" applyFill="1"/></cellXfs>']);
  await change('xl/worksheets/sheet1.xml', [/<c r="([A-D]1)"/g, '<c r="$1" s="1"'], [/<c r="([A-D]7)"/g, '<c r="$1" s="2"']);
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function ideas() {
  const zip = await require('jszip').loadAsync(await deck());
  const run = (t, sz, c, b) => `<a:p><a:r><a:rPr sz="${sz}" b="${b}"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill><a:latin typeface="${b ? 'Georgia' : 'Calibri'}"/></a:rPr><a:t>${t}</a:t></a:r></a:p>`;
  const slide = async (n, bg, y, runs) => {
    let x = await zip.file(`ppt/slides/slide${n}.xml`).async('string');
    x = x.replace('<p:cSld>', `<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`).replace(/<a:off[^>]*>/, `<a:off x="640000" y="${y}"/>`).replace(/<a:bodyPr\/>.*<\/p:txBody>/, `<a:bodyPr/>${runs}</p:txBody>`);
    zip.file(`ppt/slides/slide${n}.xml`, x);
  };
  await slide(1, 'F2B84B', 1600000, run('Ideas for Saturday', 4800, '3A2A08', 1) + run('Vote before Friday', 2400, '6B4E12', 0));
  await slide(2, 'FFFFFF', 480000, run('If it is sunny', 3600, BLUE, 1) + run('The boat, the waterfall, then the boat again', 2200, '444444', 0));
  return zip.generateAsync({ type: 'nodebuffer' });
}
