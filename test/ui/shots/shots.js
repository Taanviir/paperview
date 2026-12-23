// Takes the site's and the README's pictures, in place of the tests: see run.mjs --shots.
const fs = require('fs');
const path = require('path');

// The lake, as it is `t` seconds into the video. Runs in the page.
const lake = `(g, w, h, t) => {
  const fill = (c) => (g.fillStyle = c);
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62); sky.addColorStop(0, '#5f8fc4'); sky.addColorStop(0.6, '#f3b98a'); sky.addColorStop(1, '#fbe0b0');
  fill(sky); g.fillRect(0, 0, w, h);
  fill('#fff3d0'); g.beginPath(); g.arc(w * 0.68, h * 0.42, h * 0.07, 0, 7); g.fill();
  const hills = (base, high, c, seed) => { fill(c); g.beginPath(); g.moveTo(0, h * 0.62); for (let x = 0; x <= w; x += w / 160) { const u = x / w * 6 + seed; g.lineTo(x, h * base - h * high * (0.5 + 0.3 * Math.sin(u) + 0.2 * Math.sin(u * 2.3 + seed) + 0.06 * Math.sin(u * 7))); } g.lineTo(w, h * 0.62); g.fill(); };
  hills(0.56, 0.3, '#8c93b8', 1); hills(0.59, 0.2, '#5f6f98', 3.4); hills(0.62, 0.11, '#3d5170', 5.2);
  const water = g.createLinearGradient(0, h * 0.62, 0, h); water.addColorStop(0, '#f0c59a'); water.addColorStop(0.35, '#7d9dbb'); water.addColorStop(1, '#2f5679');
  fill(water); g.fillRect(0, h * 0.62, w, h * 0.38);
  for (let i = 0; i < 46; i++) { const y = h * (0.63 + 0.36 * (i / 46) ** 1.3), len = w * (0.03 + 0.05 * ((i * 37) % 10) / 10), x = ((i * 0.6180339 % 1) * w + t * w * 0.012 * (1 + i / 20)) % (w + len) - len; fill('rgb(255 240 214 / ' + (0.1 + 0.22 * ((i * 13) % 7) / 7) + ')'); g.fillRect(x, y, len, h * 0.003 * (1 + i / 20)); }
  for (let i = 0; i < 9; i++) { fill('rgb(255 236 190 / 0.35)'); const n = w * (0.05 - i * 0.003); g.fillRect(w * 0.68 - n / 2 + Math.sin(t * 2 + i) * w * 0.004, h * (0.635 + i * 0.022), n, h * 0.006); }
  const bx = w * (0.22 + 0.03 * t), by = h * 0.78 + Math.sin(t * 1.6) * h * 0.004, s = h * 0.13;
  g.save(); g.translate(bx, by); g.rotate(Math.sin(t * 1.3) * 0.02);
  fill('#fdf6e8'); g.beginPath(); g.moveTo(0, -s * 1.35); g.quadraticCurveTo(s * 0.85, -s * 0.7, s * 0.8, -s * 0.12); g.lineTo(0, -s * 0.12); g.fill();
  fill('#e2573f'); g.beginPath(); g.moveTo(-s * 0.08, -s * 1.1); g.quadraticCurveTo(-s * 0.6, -s * 0.6, -s * 0.62, -s * 0.12); g.lineTo(-s * 0.08, -s * 0.12); g.fill();
  fill('#7a4a2a'); g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.quadraticCurveTo(s * 0.75, s * 0.32, s * 0.45, s * 0.32); g.lineTo(-s * 0.6, s * 0.32); g.quadraticCurveTo(-s * 0.9, s * 0.3, -s, 0); g.fill(); g.restore();
  fill('#1f3247'); for (let i = 0; i < 13; i++) { const x = w * (0.83 + i * 0.016), y = h * (1.0 - i * 0.012), k = h * (0.2 + 0.1 * ((i * 7) % 5) / 5); for (let j = 0; j < 4; j++) { g.beginPath(); g.moveTo(x, y - k + j * k * 0.2); g.lineTo(x + k * (0.1 + j * 0.05), y - k * 0.55 + j * k * 0.2); g.lineTo(x - k * (0.1 + j * 0.05), y - k * 0.55 + j * k * 0.2); g.fill(); } g.fillRect(x - k * 0.02, y - k * 0.3, k * 0.04, k * 0.5); }
}`;

module.exports = ({ main, wait, docs }) => ({
  pictures: async () => {
    const { BrowserWindow, nativeTheme, webContents } = require('electron');
    const out = path.join(docs, '..', 'shots');
    fs.mkdirSync(out);
    fs.mkdirSync(path.join(docs, 'Photos'));
    const bytes = (b64) => Buffer.from(b64, 'base64');
    const base64 = '(async (b) => { let s = ""; for (const x of new Uint8Array(await b.arrayBuffer())) s += String.fromCharCode(x); return btoa(s); })';
    fs.writeFileSync(path.join(docs, 'Photos', 'The lake.png'), bytes(await main.js(`(async () => { const c = Object.assign(document.createElement('canvas'), { width: 1920, height: 1280 }); (${lake})(c.getContext('2d'), 1920, 1280, 6); return ${base64}(await new Promise((r) => c.toBlob(r, 'image/png'))); })()`)));
    fs.writeFileSync(path.join(docs, 'Photos', 'On the boat.mp4'), bytes(await main.js(`(async () => { const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = c.getContext('2d'); const from = performance.now(); const draw = setInterval(() => (${lake})(g, 1280, 720, (performance.now() - from) / 1000 * 2), 33); const r = new MediaRecorder(c.captureStream(30), { mimeType: 'video/mp4', videoBitsPerSecond: 6e6 }), parts = []; r.ondataavailable = (e) => parts.push(e.data); r.start(); await new Promise((d) => { r.onstop = d; setTimeout(() => r.stop(), 9000); }); clearInterval(draw); return ${base64}(new Blob(parts)); })()`)));

    nativeTheme.themeSource = 'light';
    BrowserWindow.getAllWindows()[0].setContentSize(1280, 800);
    await main.js(`setPins(${JSON.stringify([docs, path.join(docs, 'Photos')])})`);
    await main.key('F5');
    await wait(600);
    const page = webContents.fromId(1);
    // name: the picture's file. The folders above the sample one are this PC's, so they go.
    const shot = async (name) => {
      await main.js("document.querySelectorAll('#cards-path .above').forEach((b) => { b.nextSibling.remove(); b.remove(); }); fitPath(); document.getElementById('toast').hidden = true; void document.activeElement.blur()");
      await wait(350);
      await page.capturePage();
      const png = (await page.capturePage()).toPNG().toString('base64');
      fs.writeFileSync(path.join(out, name + '.webp'), bytes(await main.js(`(async () => { const i = new Image(); i.src = 'data:image/png;base64,${png}'; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: i.naturalWidth, height: i.naturalHeight }); c.getContext('2d').drawImage(i, 0, 0); return ${base64}(await new Promise((r) => c.toBlob(r, 'image/webp', 0.92))); })()`)));
    };
    const open = async (file) => {
      await main.js(`openPath(${JSON.stringify(path.join(docs, ...file.split('/')))})`);
      await wait(900);
    };
    for (const [name, file, zoom] of [['pdf', 'Train tickets.pdf'], ['word', 'Plan.docx', 1.1], ['slides', 'Ideas for Saturday.pptx'], ['sheet', 'Budget.xlsx', 1.7], ['picture', 'Photos/The lake.png'], ['notes', 'Packing list.md']]) {
      await open(file);
      if (zoom) await main.js(`zoomTo(${zoom}); viewer.scrollTop = 0; 0`);
      await shot(name);
    }
    await open('Photos/On the boat.mp4');
    await main.js("(() => { const v = document.querySelector('.pv-media video'); v.pause(); v.currentTime = 4; })()");
    await wait(500);
    await shot('video');
    await main.js(`void showFolder(${JSON.stringify(docs)})`);
    await wait(1500);
    await shot('folder');
  },
});
