// The file types Paperview opens. src/main.js requires this file, the page loads it with a
// <script> tag, and build/installer-nsh.js registers each type with Windows.
const FileTypes = (() => {
  const { guessEncoding } = typeof Languages === 'object' ? Languages : require('./languages.js');
  const KINDS = {
    docx: { label: 'Word documents', exts: ['docx'] },
    pdf: { label: 'PDF documents', exts: ['pdf'] },
    pptx: { label: 'PowerPoint presentations', exts: ['pptx'] },
    sheet: { label: 'Spreadsheets', exts: ['xlsx', 'xlsm', 'xls', 'ods', 'csv', 'tsv'] },
    image: { label: 'Images', exts: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg', 'ico', 'heic', 'heif'] },
    text: { label: 'Text and Markdown', exts: ['txt', 'md', 'markdown'] },
    html: { label: 'Web pages', exts: ['html', 'htm'] },
    mail: { label: 'Emails', exts: ['eml', 'msg'] },
    archive: { label: 'Zip files', exts: ['zip'] },
    media: { label: 'Videos and music', exts: ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv', 'mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'opus'] },
  };
  // Shown as text or code like any other file, but common enough for Windows to offer
  // Paperview for them, and to have their own icon there.
  const TEXT_EXTS = ['xml', 'json', 'yaml', 'yml', 'log', 'ini'];
  const ALL_EXTS = Object.values(KINDS).flatMap((k) => k.exts);
  const extOf = (name) => (name.match(/\.([^.\\/]+)$/) || ['', ''])[1].toLowerCase();
  // A key of KINDS, or 'other': any other file shows as text, if text is what it holds.
  const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].exts.includes(extOf(name))) || 'other';

  // The icon for a file: its kind's, or for the rest, what its name says it is.
  const LOOKS = {
    code: 'js mjs cjs jsx ts mts cts tsx py ipynb rb go rs c h cc cpp hpp cs java kt swift php lua r sql sh bash zsh ps1 bat cmd css scss less vue svelte astro json jsonc yaml yml toml xml ini conf cfg env html htm'.split(' '),
    text: 'log rtf doc odt srt vtt tex rst'.split(' '),
    archive: '7z rar tar gz tgz bz2 xz zst cab iso'.split(' '),
    program: 'exe msi msix appx dll apk dmg deb rpm'.split(' '),
  };
  function iconOf(name) {
    const kind = kindOf(name);
    if (kind !== 'other' && kind !== 'html') return kind;
    return Object.keys(LOOKS).find((k) => LOOKS[k].includes(extOf(name))) || 'other';
  }

  // Files read as an editor shows them, with line numbers and long lines left whole. The others are
  // for reading, and show as a page.
  const isCode = (name) => ['html', 'other'].includes(kindOf(name))
    && (iconOf(name) === 'code' || ['log', 'jsonl', 'diff', 'patch', 'lock'].includes(extOf(name)) || /(^|[\\/])(\.[^\\/.]+|makefile|dockerfile|justfile|cmakelists\.txt)$/i.test(name));

  // How much of a text shows. One whose name doesn't say it's text could be a disk image, and
  // Markdown is drawn all at once.
  const MB = 1024 * 1024;
  function showLimit(name) {
    if (['md', 'markdown'].includes(extOf(name))) return 5 * MB;
    return kindOf(name) !== 'other' || ['code', 'text'].includes(iconOf(name)) ? 20 * MB : 2 * MB;
  }
  // Larger files can't be edited.
  const EDIT_LIMIT = 2 * MB;

  // Whether its usual app may be started from here. For a script or program, that would run it.
  const hasApp = (name) => kindOf(name) !== 'other' || ['doc', 'ppt'].includes(extOf(name));

  // Whether bytes are something other than text, going by the start as git does: text has no
  // zero bytes (UTF-16 does, but says so with its first two) and few control characters.
  function looksBinary(bytes) {
    if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return false;
    const n = Math.min(bytes.length, 8000);
    let odd = 0;
    for (let i = 0; i < n; i++) {
      if (bytes[i] === 0) return true;
      if (bytes[i] < 9 || (bytes[i] > 13 && bytes[i] < 32 && bytes[i] !== 27)) odd++;
    }
    return odd > n / 10;
  }
  // UTF-8 unless the file starts with a UTF-16 byte-order mark, or isn't valid UTF-8: then it's in an
  // encoding of its language, as older programs still write.
  function decodeText(bytes) {
    const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    try {
      const decoder = new TextDecoder(enc, { fatal: true });
      // stream: a file cut at the limit may end in the middle of a letter.
      const text = decoder.decode(bytes, { stream: true });
      // If that's the only letter outside ASCII, it's a whole one of an older encoding.
      return /[^\0-\x7f]/.test(text) ? text : text + decoder.decode();
    } catch {
      return new TextDecoder(enc === 'utf-8' ? guessEncoding(bytes) : enc).decode(bytes);
    }
  }
  return { KINDS, ALL_EXTS, TEXT_EXTS, EDIT_LIMIT, showLimit, extOf, kindOf, hasApp, iconOf, isCode, looksBinary, decodeText };
})();
if (typeof module === 'object') module.exports = FileTypes;
