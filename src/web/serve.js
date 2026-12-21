// What an HTML file shown as a page may load from this PC: itself, and the styles, scripts,
// pictures, fonts and media in its own folder and below. test/web.test.js checks it.
const path = require('path');
const { createHash } = require('crypto');

const SCHEME = 'paperview-page';
const TYPES = {
  css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', vtt: 'text/vtt',
};
const typeOf = (p) => TYPES[path.extname(p).slice(1).toLowerCase()] || null;

// The web is let through here and stopped in main.js, which sees what was asked for. Files on
// this PC can't be fetched or framed: once a page is allowed the internet, it could send off
// whatever text it can read.
const POLICY = [
  "default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'",
  'connect-src https: wss: data: blob:',
  'frame-src https: data: blob:',
  "worker-src blob:", "object-src 'none'", "form-action 'none'", "base-uri 'self'",
].join('; ');

// Each folder is a site of its own, so pages from two folders can't see each other's storage.
const hostOf = (dir) => createHash('sha256').update(dir).digest('hex').slice(0, 40);
const urlFor = (file) => `${SCHEME}://${hostOf(path.dirname(file))}/${encodeURIComponent(path.basename(file))}`;

// The file a URL of the page names, or null outside its folder.
function fileFor(url, page) {
  let u, rel;
  try { u = new URL(url); rel = decodeURIComponent(u.pathname); } catch { return null; }
  const dir = path.dirname(page);
  if (u.protocol !== SCHEME + ':' || u.host !== hostOf(dir) || rel.includes('\0')) return null;
  const file = path.join(dir, rel);
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep) ? file : null;
}

// Whether the page may load it: a type pages are made of, and nothing hidden (.env, .git).
function mayLoad(file, page) {
  return Boolean(typeOf(file)) && !path.relative(path.dirname(page), file).split(path.sep).some((part) => part.startsWith('.'));
}

module.exports = { SCHEME, POLICY, typeOf, urlFor, fileFor, mayLoad };
