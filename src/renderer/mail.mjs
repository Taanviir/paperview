// Emails: .eml, which is how they travel, and .msg, which is how Outlook keeps them. Both become
// { subject, from, to, cc, date, html, text, attachments: [{ name, type, id, data }] }.
// from, to and cc are text. Everything in them is somebody else's. test/mail.test.mjs checks it.
import PostalMime from '../../node_modules/postal-mime/dist/esm/postal-mime.js';

const person = ({ name, address, group } = {}) => (group ? group.map(person).join(', ') : name && address && name !== address ? `${name} <${address}>` : name || address || '');
const people = (list) => (list || []).map(person).filter(Boolean).join(', ');

export async function readEml(bytes) {
  const m = await PostalMime.parse(bytes);
  return {
    subject: m.subject || '', from: person(m.from), to: people(m.to), cc: people(m.cc), date: Date.parse(m.date) || null, html: m.html || '', text: m.text || '',
    attachments: m.attachments.map((a) => ({ name: a.filename || (a.mimeType === 'message/rfc822' ? 'Email.eml' : 'Attachment'), type: a.mimeType || '', id: (a.contentId || '').replace(/^<|>$/g, ''), data: new Uint8Array(a.content) })),
  };
}

// Windows' numbers for how text is written, as TextDecoder calls them, or null.
const LETTERS = {
  65001: 'utf-8', 1200: 'utf-16le', 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 20866: 'koi8-r', 21866: 'koi8-u',
  50220: 'iso-2022-jp', 50221: 'iso-2022-jp', 50222: 'iso-2022-jp', 51932: 'euc-jp', 51949: 'euc-kr', 54936: 'gb18030',
};
function lettersOf(page) {
  if (page >= 1250 && page <= 1258) return 'windows-' + page;
  if (page >= 28591 && page <= 28606 && page !== 28602) return 'iso-8859-' + (page - 28590);  // there is no 12th
  return LETTERS[page] || null;
}

// An Outlook file is a small file system. Each property is a file in it, named by its number and
// type. CFB: SheetJS' reader of those.
export function readMsg(bytes, CFB) {
  const box = CFB.read(bytes, { type: 'array' });
  const files = new Map(box.FullPaths.map((p, i) => [p.replace(/^[^/]*\//, ''), box.FileIndex[i]]));
  const bytesOf = (name) => { const f = files.get(name); return f?.content && f.size ? Uint8Array.from(f.content).subarray(0, f.size) : null; };
  // Numbers and dates are all in one file.
  const props = bytesOf('__properties_version1.0'), view = props && new DataView(props.buffer, props.byteOffset, props.length);
  if (!view) throw new Error('Not an Outlook email.');
  const fixed = (tag) => { for (let i = 32; i + 16 <= view.byteLength; i += 16) if (view.getUint32(i, true) === tag) return i + 8; return null; };
  const time = (tag) => { const at = fixed(tag); return at ? Number(view.getBigUint64(at, true) / 10000n) - 11644473600000 : null; };
  const letters = (tag) => { const at = fixed(tag); return at && lettersOf(view.getUint32(at, true)); };

  // As text: 001F is UTF-16, 001E in the PC's own letters of the time.
  const own = letters(0x3ffd0003) || 'windows-1252';
  const get = (id, at = '') => {
    const wide = bytesOf(`${at}__substg1.0_${id}001F`), narrow = wide ? null : bytesOf(`${at}__substg1.0_${id}001E`);
    return (wide ? new TextDecoder('utf-16le').decode(wide) : narrow ? new TextDecoder(own).decode(narrow) : '').replace(/\0+$/, '');
  };
  const html = bytesOf('__substg1.0_10130102');
  const from = { name: get('0C1A'), address: get('5D01') || (get('0C1F').includes('@') ? get('0C1F') : '') };
  const attachments = [...new Set([...files.keys()].map((p) => /^__attach_version1\.0_#[0-9A-F]+\//.exec(p)?.[0]).filter(Boolean))].sort().map((at) => ({
    name: get('3707', at) || get('3704', at) || get('3001', at) || 'Attachment', type: get('370E', at), id: get('3712', at).replace(/^<|>$/g, ''), data: bytesOf(`${at}__substg1.0_37010102`),
    within: files.has(`${at}__substg1.0_3701000D/`),  // an email attached as such, in pieces
  }));
  return {
    subject: get('0037'), from: person(from), to: get('0E04').replaceAll(';', ','), cc: get('0E03').replaceAll(';', ','), date: time(0x00390040) || time(0x0e060040) || null,
    html: html ? new TextDecoder(letters(0x3fde0003) || 'utf-8').decode(html) : get('1013'), text: get('1000'), attachments: attachments.filter((a) => a.data || a.within),
  };
}
