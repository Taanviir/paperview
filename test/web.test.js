// What an HTML page may load from this PC.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Window, views, sessions, ask } = require('./electron.js');
const { setupWeb, attachWeb } = require('../src/web/main.js');
const { urlFor, fileFor, mayLoad, POLICY } = require('../src/web/serve.js');

const page = path.resolve('/docs/site/a page#1.html');
const dir = path.dirname(page);
const base = urlFor(page);
assert.strictEqual(fileFor(base, page), page, 'names with spaces and # survive');
const at = (rel) => fileFor(new URL(rel, base).href, page);
assert.strictEqual(at('css/a.css'), path.join(dir, 'css', 'a.css'));
assert.strictEqual(at('../../secret.css'), path.join(dir, 'secret.css'), 'a URL can\'t climb out');
for (const sly of ['..%2f..%2fsecret.css', '%2e%2e%2f%2e%2e%2fsecret.css', 'a/..%2f..%2f..%2fx.css', 'x%00.css']) assert.strictEqual(at(sly), null, sly);
assert.strictEqual(fileFor(base.replace(/\/\/[^/]+/, '//' + 'a'.repeat(40)), page), null, 'another folder\'s page');
assert.strictEqual(fileFor('file:///etc/passwd', page), null);
const may = (rel) => mayLoad(path.join(dir, rel), page);
for (const yes of ['a.css', 'js/app.js', 'img/x.PNG', 'f/a.woff2', 'v.mp4']) assert.ok(may(yes), yes);
for (const no of ['.env', 'keys.json', 'notes.txt', 'meeting.vtt', 'report.docx', 'other.html', '.git/x.js', 'a', 'id_rsa']) assert.ok(!may(no), no);
for (const d of ['connect-src', 'frame-src']) assert.match(POLICY, new RegExp(`(^|; )${d} (?![^;]*('self'|paperview-page))`), 'files here can\'t be fetched or framed');
console.log('ok: an HTML page loads only what is beside it, and only what pages are made of');

(async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-web-')), file = path.join(folder, 'page.html');
  fs.writeFileSync(file, '<video src="clip.mp4">');
  fs.writeFileSync(path.join(folder, 'clip.mp4'), Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251)));
  const win = new Window();
  setupWeb({ reaches: async () => true, openLink() {}, mayGoOnline: async () => true });
  attachWeb(win);
  await ask('web-open', win.webContents, file);
  const { webContents } = views.at(-1), { protocol, webRequest } = sessions.get('page');

  // A video is skipped through by asking for the part that's wanted.
  const clip = async (range) => protocol.answer(new Request(new URL('clip.mp4', urlFor(file)), { headers: range ? { range } : {} }));
  const part = await clip('bytes=500-');
  assert.strictEqual(part.status, 206);
  assert.strictEqual(part.headers.get('content-range'), 'bytes 500-999/1000');
  assert.strictEqual(part.headers.get('content-security-policy'), POLICY);
  assert.deepStrictEqual([...new Uint8Array(await part.arrayBuffer())].slice(0, 3), [500 % 251, 501 % 251, 502 % 251]);
  const whole = await clip();
  assert.strictEqual(whole.status, 200);
  assert.strictEqual((await whole.arrayBuffer()).byteLength, 1000);

  // The keys for writing stay with the page. Paperview's own go to it, on any keyboard.
  const press = (key, code = key) => {
    let taken = false;
    win.webContents.sent.length = 0;
    webContents.emit('before-input-event', { preventDefault: () => (taken = true) }, { type: 'keyDown', key, code, control: true });
    return taken && win.webContents.sent[0][1].key;
  };
  for (const key of ['Backspace', 'Delete', 'Enter', 'Insert', 'Home', 'End', 'ArrowLeft', 'ArrowDown', 'c']) assert.strictEqual(press(key), false, key);
  assert.strictEqual(press('ؤ', 'KeyC'), false, 'copying on an Arabic keyboard');
  assert.strictEqual(press('ح', 'KeyP'), 'p');
  assert.strictEqual(press('Tab'), 'Tab');

  // Quick look can keep Paperview running once the window is closed, but not the page.
  await ask('web-allow', win.webContents, file);
  const cancelled = () => new Promise((done) => webRequest.answer({ url: 'https://example.com/' }, (r) => done(r.cancel)));
  assert.strictEqual(await cancelled(), false);
  win.close();
  assert(webContents.closed);
  assert.strictEqual(await cancelled(), true);
  fs.rmSync(folder, { recursive: true });
  console.log('ok: an HTML page gets the part of a video it asks for, keeps its own keys, and ends with the window');
})();
