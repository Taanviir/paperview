// Text as a PDF, one page for each piece, for the text that's put on a PDF. Chromium sets it, as it did
// on the screen, so any language and any font on this computer come out as they looked.
const { app, BrowserWindow, ipcMain, session } = require('electron');

const MOST = 2000;
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const number = (n, low, high) => Math.min(high, Math.max(low, Number(n) || 0));
// A font's name goes into a style, where some letters mean something.
const family = (names) => [names].flat().map((n) => String(n).replace(/["'\\;{}<>\n]/g, '').trim()).filter(Boolean)
  .map((n) => (/^(serif|sans-serif|monospace)$/.test(n) ? n : `"${n}"`)).join(', ') || 'sans-serif';

// items: { w, h, size, line, fonts, bold, italic, color, space, lines: [{ text, x, y, w, rtl }] }, all in CSS pixels.
// fonts: bytes of fonts that aren't on this computer, by name.
function pageOf(items, fonts) {
  const faces = Object.entries(fonts).map(([name, bytes]) => `@font-face{font-family:${family(name)};src:url(data:font/opentype;base64,${Buffer.from(bytes).toString('base64')})}`);
  const sheets = items.map((it, i) => `@page p${i}{size:${number(it.w, 1, 1e4)}px ${number(it.h, 1, 1e4)}px;margin:0}`);
  const body = items.map((it, i) => {
    const style = [`page:p${i}`, `height:${number(it.h, 1, 1e4)}px`, `font-family:${family(it.fonts)}`, `font-size:${number(it.size, 1, 2000)}px`, `line-height:${number(it.line, 1, 5000)}px`,
      `font-weight:${it.bold ? 700 : 400}`, `font-style:${it.italic ? 'italic' : 'normal'}`, `color:${/^#[0-9a-f]{6}$/i.test(it.color) ? it.color : '#000'}`, `word-spacing:${number(it.space, -100, 100)}px`];
    const lines = it.lines.map((l) => `<p dir="${l.rtl ? 'rtl' : 'ltr'}" style="top:${number(l.y, -1e4, 1e4)}px;${l.rtl ? `right:${number(it.w - l.x - l.w, -1e4, 1e4)}px` : `left:${number(l.x, -1e4, 1e4)}px`}">${escape(l.text)}</p>`);
    return `<div style='${style.join(';')}'>${lines.join('')}</div>`;
  });
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
<style>${faces.join('')}${sheets.join('')}*{margin:0;padding:0}html,body{background:none}
div{position:relative;overflow:hidden;break-after:page;font-variant-ligatures:no-common-ligatures;-webkit-print-color-adjust:exact}div:last-child{break-after:auto}p{position:absolute;white-space:pre}</style>${body.join('')}`;
}

async function typeset(items, fonts = {}) {
  if (!Array.isArray(items) || !items.length || items.length > MOST) throw new Error('There is too much text to save at once.');
  // In a session of its own, which is only in memory, so that nothing of the text is left on the disk.
  const own = session.fromPartition('typeset');
  const html = pageOf(items, fonts);
  own.protocol.handle('paperview-text', () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  const win = new BrowserWindow({ show: false, webPreferences: { session: own, javascript: false, sandbox: true } });
  try {
    await win.loadURL('paperview-text://text/');
    return await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' }, generateTaggedPDF: false });
  } finally {
    win.destroy();
    own.protocol.unhandle('paperview-text');
  }
}

// One at a time, as they share the address.
let last = Promise.resolve();
ipcMain.handle('typeset', (_e, items, fonts) => (last = last.catch(() => {}).then(() => app.whenReady()).then(() => typeset(items, fonts))));
