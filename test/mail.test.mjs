// Emails are read, from both kinds of file, with who, when, what and the files attached.
import assert from 'node:assert';
import * as XLSX from '../node_modules/xlsx/xlsx.mjs';
import { readEml, readMsg } from '../src/renderer/mail.mjs';

const text = (bytes) => new TextDecoder().decode(bytes);
const eml = [
  'From: =?utf-8?B?SsO8cmdlbg==?= <jurgen@example.com>', 'To: Ada <ada@example.com>, lin@example.com', 'Subject: =?iso-8859-1?Q?Caf=E9_on_Friday?=', 'Date: Fri, 12 Jun 2026 09:30:00 +0200',
  'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="a"', '', '--a', 'Content-Type: multipart/alternative; boundary="b"', '', '--b', 'Content-Type: text/plain; charset=utf-8', '', 'See you there', '--b',
  'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', '<p style=3D"color:red">See you <b>there</b></p>', '--b--', '--a', 'Content-Type: text/csv; name="list.csv"', 'Content-Disposition: attachment; filename="list.csv"', 'Content-Transfer-Encoding: base64', '', btoa('a,b\n1,2\n'), '--a--', '',
].join('\r\n');
const one = await readEml(new TextEncoder().encode(eml));
assert.deepStrictEqual([one.subject, one.from, one.to, one.date], ['Café on Friday', 'Jürgen <jurgen@example.com>', 'Ada <ada@example.com>, lin@example.com', Date.UTC(2026, 5, 12, 7, 30)]);
assert.match(one.html, /<b>there<\/b>/);
assert.strictEqual(one.text.trim(), 'See you there');
assert.deepStrictEqual(one.attachments.map((a) => [a.name, text(a.data)]), [['list.csv', 'a,b\n1,2\n']]);

// An Outlook file, made as Outlook lays one out.
const box = XLSX.CFB.utils.cfb_new(), wide = (s) => Buffer.from(s, 'utf16le'), add = (name, data) => XLSX.CFB.utils.cfb_add(box, '/' + name, data);
const props = Buffer.alloc(32 + 32);
props.writeUInt32LE(0x00390040, 32);
props.writeBigUInt64LE(BigInt(Date.UTC(2026, 5, 12, 7, 30) + 11644473600000) * 10000n, 40);
props.writeUInt32LE(0x3fde0003, 48);
props.writeUInt32LE(1252, 56);
add('__properties_version1.0', props);
for (const [id, value] of [['0037', 'Café on Friday'], ['0C1A', 'Jürgen'], ['5D01', 'jurgen@example.com'], ['0E04', 'Ada; Lin'], ['1000', 'See you there']]) add(`__substg1.0_${id}001F`, wide(value));
add('__substg1.0_10130102', Buffer.from('<p>Caf\xe9</p>', 'latin1'));
add('__attach_version1.0_#00000000/__substg1.0_3707001F', wide('list.csv'));
add('__attach_version1.0_#00000000/__substg1.0_37010102', Buffer.from('a,b\n'));
const two = readMsg(new Uint8Array(XLSX.CFB.write(box, { type: 'buffer' })), XLSX.CFB);
assert.deepStrictEqual([two.subject, two.from, two.to, two.date, two.html, two.text], ['Café on Friday', 'Jürgen <jurgen@example.com>', 'Ada, Lin', Date.UTC(2026, 5, 12, 7, 30), '<p>Café</p>', 'See you there']);
assert.deepStrictEqual(two.attachments.map((a) => [a.name, text(a.data)]), [['list.csv', 'a,b\n']]);

// From before Unicode, in the letters of the PC it was written on, and with an email attached.
const old = (page, inHtml, narrow, html) => {
  const file = XLSX.CFB.utils.cfb_new(), put = (name, data) => XLSX.CFB.utils.cfb_add(file, '/' + name, data), numbers = Buffer.alloc(32 + 32);
  [[0x3ffd0003, page], [0x3fde0003, inHtml]].forEach(([tag, value], i) => { numbers.writeUInt32LE(tag, 32 + i * 16); numbers.writeUInt32LE(value, 40 + i * 16); });
  put('__properties_version1.0', numbers);
  put('__substg1.0_0037001E', Buffer.from(narrow));
  put('__substg1.0_10130102', Buffer.from(html));
  put('__attach_version1.0_#00000000/__substg1.0_3001001E', Buffer.from(narrow));
  put('__attach_version1.0_#00000000/__substg1.0_3701000D/__properties_version1.0', numbers);
  return readMsg(new Uint8Array(XLSX.CFB.write(file, { type: 'buffer' })), XLSX.CFB);
};
const chinese = old(936, 54936, [0xc4, 0xe3, 0xba, 0xc3], [0xc4, 0xe3, 0xba, 0xc3]);
assert.deepStrictEqual([chinese.subject, chinese.html, chinese.attachments.map((a) => [a.name, a.data])], ['你好', '你好', [['你好', null]]]);
for (const [page, bytes, said] of [[50220, [0x1b, 0x24, 0x42, 0x46, 0x7c, 0x4b, 0x5c, 0x1b, 0x28, 0x42], '日本'], [20866, [0xf0, 0xd2, 0xc9], 'При'], [28592, [0xb1, 0xe6, 0xea], 'ąćę'], [874, [0xca, 0xc7], 'สว'], [28602, [0xc3, 0xa9], 'é']]) {
  assert.strictEqual(old(1252, page, [0xe9], bytes).html, said, `code page ${page}`);
}
assert.strictEqual(old(0, 0, [0xe9], []).subject, 'é');
assert.throws(() => readMsg(new Uint8Array(XLSX.CFB.write(XLSX.CFB.utils.cfb_new(), { type: 'buffer' })), XLSX.CFB), /Not an Outlook/);
console.log('ok - emails are read, as .eml and .msg');
