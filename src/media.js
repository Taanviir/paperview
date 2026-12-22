// Videos and music, handed to the page in pieces as it plays them: a recording can be
// larger than memory. Only media files inside the places the user opened.
const { session } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { kindOf } = require('./renderer/file-types.js');

const MEDIA_SCHEME = 'paperview-media';
const TYPES = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg',
};

// The file an address names: paperview-media://file/<the whole path, encoded>.
function mediaFile(url) {
  try {
    const file = decodeURIComponent(new URL(url).pathname.slice(1));
    return kindOf(file) === 'media' && !file.includes('\0') ? file : null;
  } catch {
    return null;
  }
}

// The bytes a Range header asks for, both ends included: null for all, false for none there are.
function rangeOf(header, size) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header || '') || [];
  if (!from && !to) return null;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return start <= end && { start, end };
}

// The player asks for the rest of the file each time it jumps and drops what it had, so the
// file is read only as fast as it plays, and closed once nobody wants more.
async function piecesOf(file, start, end) {
  const handle = await fs.open(file);
  let at = start;
  return new ReadableStream({
    async pull(controller) {
      const want = Math.min(256 * 1024, end + 1 - at);
      const { bytesRead, buffer } = want ? await handle.read(Buffer.allocUnsafeSlow(want), 0, want, at) : { bytesRead: 0 };
      if (!bytesRead) {
        await handle.close();
        return controller.close();
      }
      at += bytesRead;
      controller.enqueue(new Uint8Array(buffer.buffer, 0, bytesRead));
    },
    cancel: () => handle.close(),
  });
}

function setupMedia(reaches) {
  session.defaultSession.protocol.handle(MEDIA_SCHEME, async (request) => {
    const file = mediaFile(request.url);
    const st = file && (await reaches(file)) && (await fs.stat(file).catch(() => null));
    if (!st?.isFile()) return new Response('', { status: 404 });
    const range = rangeOf(request.headers.get('range'), st.size);
    if (range === false) return new Response('', { status: 416, headers: { 'content-range': `bytes */${st.size}` } });
    const { start, end } = range || { start: 0, end: st.size - 1 };
    const headers = { 'content-type': TYPES[path.extname(file).slice(1).toLowerCase()], 'accept-ranges': 'bytes', 'content-length': String(end - start + 1), 'cache-control': 'no-store' };
    if (range) headers['content-range'] = `bytes ${start}-${end}/${st.size}`;
    const body = st.size ? await piecesOf(file, start, end) : '';
    return new Response(body, { status: range ? 206 : 200, headers });
  });
}

module.exports = { MEDIA_SCHEME, TYPES, mediaFile, rangeOf, piecesOf, setupMedia };
