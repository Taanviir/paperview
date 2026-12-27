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
assert.throws(() => readMsg(new Uint8Array(XLSX.CFB.write(XLSX.CFB.utils.cfb_new(), { type: 'buffer' })), XLSX.CFB), /Not an Outlook/);
console.log('ok - emails are read, as .eml and .msg');
