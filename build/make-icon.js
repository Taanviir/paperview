// Renders icon.svg into icon.png (512px) and a multi-size icon.ico, whose small sizes come from
// icon-small.svg, with fewer lines on the page, and the app's own icons
// for files (src/renderer/icons.js) into file-icons/*.ico, which File Explorer shows.
// Run as an Electron main script; writes next to this file.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

// Draws the SVG straight onto a canvas at each size, so small sizes stay crisp.
async function renderAll(svg, sizes) {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<html></html>');
  const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  const urls = await win.webContents.executeJavaScript(`(async () => {
    const img = new Image();
    img.src = ${JSON.stringify(src)};
    await img.decode();
    return ${JSON.stringify(sizes)}.map((s) => {
      const c = document.createElement('canvas');
      c.width = c.height = s;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, s, s);
      return c.toDataURL('image/png');
    });
  })()`);
  win.destroy();
  return urls.map((u) => Buffer.from(u.split(',')[1], 'base64'));
}

// ICO with PNG-compressed entries (supported since Windows Vista).
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

app.on('window-all-closed', () => {});  // each picture has one of its own
app.whenReady().then(async () => {
  try {
    const drawing = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
    const small = ICO_SIZES.filter((s) => s <= 24), large = ICO_SIZES.filter((s) => s > 24);
    const pngs = [...await renderAll(drawing('icon-small.svg'), small), ...await renderAll(drawing('icon.svg'), [...large, 512])];
    fs.writeFileSync(path.join(__dirname, 'icon.ico'), ico(ICO_SIZES.map((size, i) => ({ size, png: pngs[i] }))));
    fs.writeFileSync(path.join(__dirname, 'icon.png'), pngs[pngs.length - 1]);

    const ICONS = new Function(fs.readFileSync(path.join(__dirname, '../src/renderer/icons.js'), 'utf8') + '\nreturn ICONS;')();
    const out = path.join(__dirname, 'file-icons');
    fs.mkdirSync(out, { recursive: true });
    for (const name of ['pdf', 'docx', 'pptx', 'sheet', 'image', 'media', 'mail', 'archive', 'text', 'code']) {
      const file = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0.5 0.5 23 23" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
      const drawn = await renderAll(file, ICO_SIZES);
      fs.writeFileSync(path.join(out, name + '.ico'), ico(ICO_SIZES.map((size, i) => ({ size, png: drawn[i] }))));
    }
    console.log('wrote icon.ico, icon.png and file-icons');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  app.quit();
});
