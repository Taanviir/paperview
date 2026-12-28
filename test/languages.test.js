// Text in any language is found as people write it, read in the encoding it's in, and shortcuts work on any keyboard.
const assert = require('assert');
const { wordsPattern, shortcutKey, guessEncoding } = require('../src/renderer/languages.js');
const { decode, encode } = require('../src/editor/text-file.js');
const { decodeText } = require('../src/renderer/file-types.js');
const Diff = require('../src/renderer/diff.js');

const finds = (query, text) => text.match(new RegExp(wordsPattern(query), 'gi'));
for (const [query, text] of [['محمد', 'محمَّد'], ['مُحَمَّد', 'محمد'], ['احمد', 'أحمد'], ['علی', 'علي'], ['مدرسه', 'مدرسة'], ['25', '٢٥'], ['ABC123', 'ＡＢＣ１２３'], ['ＡＢ', 'ab'], ['a.b[1]-*', 'a.b[1]-*'], ['数据', '大数据报告'], ['a b', 'a　b']]) assert(finds(query, text), `${query} in ${text}`);
assert.deepStrictEqual([finds('a.b', 'axb'), finds('25', '26'), finds('محمد', 'محمود'), finds('شمس', 'شمس مشرقة')], [null, null, null, ['شمس']]);

for (const [key, code, is] of [['ب', 'KeyF', 'f'], ['F', 'KeyF', 'f'], ['و', 'Comma', ','], ['z', 'KeyY', 'z'], ['é', 'Digit2', '2'], ['ArrowLeft', 'ArrowLeft', 'arrowleft']]) assert.strictEqual(shortcutKey({ key, code }), is, key);

const format = (encoding) => ({ encoding, bom: false, eol: 'LF' });
const TEXTS = {
  'windows-1256': ['الاسم,المدينة\nمحمد,الرياض', 'هذا تقرير عن المبيعات في الربع الأول من السنة.', 'فاتورة رقم 25'],
  gb18030: ['姓名,城市\n张伟,北京', '这是一份关于第一季度销售情况的报告。', '发票号码 25'],
  big5: ['姓名,城市\n陳大文,台北', '這是一份關於第一季銷售情況的報告。'],
  shift_jis: ['名前,都市\n山田さん,東京', 'これは第一四半期の売上に関する報告です。'],
  'euc-jp': ['これは第一四半期の売上に関する報告です。'],
  'euc-kr': ['이름,도시\n김철수,서울', '안녕하세요'],
  'windows-1251': ['Имя,Город\nИван,Москва', 'Привет'],
  'windows-1255': ['שם,עיר\nדוד,ירושלים'],
  western: ['Müller, Straße, Köln', 'Prix: 25 € à payer, déjà réglé', '£5 – “quoted”', 'Ærø, København, Ångström'],
};
for (const [encoding, texts] of Object.entries(TEXTS)) for (const text of texts) {
  const bytes = encode(text, format(encoding));
  assert.strictEqual(guessEncoding(bytes), encoding === 'western' ? 'windows-1252' : encoding, text);
  const back = decode(bytes);
  assert.deepStrictEqual([back.text, back.format.encoding, decodeText(bytes)], [text, encoding, text]);
  assert(encode(back.text, back.format).equals(bytes), 'written back as it was');
}
assert.strictEqual(encode('مرحبا 你好', format('windows-1256')), null, 'letters it doesn\'t have');
assert.deepStrictEqual(Diff.words('第一季度。').length, 5);
console.log('ok - text in other languages is found, read and written back');
