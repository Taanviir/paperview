// What an HTML page may load from this PC.
const assert = require('assert');
const path = require('path');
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
for (const no of ['.env', 'keys.json', 'notes.txt', 'report.docx', 'other.html', '.git/x.js', 'a', 'id_rsa']) assert.ok(!may(no), no);
for (const d of ['connect-src', 'frame-src']) assert.match(POLICY, new RegExp(`(^|; )${d} (?![^;]*('self'|paperview-page))`), 'files here can\'t be fetched or framed');
console.log('ok: an HTML page loads only what is beside it, and only what pages are made of');
