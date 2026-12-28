// What differs between scripts: finding words as people write them, keys on other keyboards, and which old
// encoding a text is in. The page loads this with a <script> tag, and the main process requires it;
// test/languages.test.js checks it.
const Languages = (() => {
  // ---------- finding words ----------

  // Letters that people write either way.
  const ALIKE = ['اأإآٱ', 'يىی', 'كک', 'هة', ...Array.from({ length: 10 }, (_v, i) => String.fromCharCode(48 + i, 0x660 + i, 0x6f0 + i, 0xff10 + i))];
  const alike = new Map(ALIKE.flatMap((all) => [...all].map((c) => [c, all])));
  // Vowel signs and the line that stretches a word, which are often left out.
  const SIGNS = '\\u064b-\\u065f\\u0670\\u0640', isSign = new RegExp(`[${SIGNS}]`), ARABIC = /\p{Script=Arabic}/u;
  const plain = (s) => s.replace(/[\\^$.*+?()[\]{}|\-]/g, '\\$&');

  // A regular expression, as text, for the places that say query. Used without its case.
  function wordsPattern(query) {
    const letters = [...query].filter((c, _i, all) => !isSign.test(c) || all.every((x) => isSign.test(x)));
    return letters.map((c) => {
      // Letters and signs as wide as a Chinese one are the same ones.
      const n = c.charCodeAt(0), narrow = n >= 0xff01 && n <= 0xff5e ? String.fromCharCode(n - 0xfee0) : n === 0x3000 ? ' ' : c;
      const code = narrow.charCodeAt(0), same = alike.get(narrow) || narrow;
      const wide = code > 32 && code < 127 ? String.fromCharCode(code + 0xfee0) : code === 32 ? '\u3000' : '';
      const all = [...new Set(same + wide)];
      return (all.length > 1 ? `[${plain(all.join(''))}]` : plain(narrow)) + (ARABIC.test(c) ? `[${SIGNS}]*` : '');
    }).join('');
  }

  // ---------- keys ----------

  // The key of a shortcut, in lower case. On a keyboard for another script it's the one with that place.
  const PLACES = { Comma: ',', Slash: '/', Period: '.', Equal: '=', Minus: '-' };
  function shortcutKey({ key, code = '' }) {
    if (!/^[^\x00-\x7f]+$/.test(key)) return key.toLowerCase();
    return /^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : /^Digit\d$/.test(code) ? code[5] : PLACES[code] || key.toLowerCase();
  }

  // ---------- old encodings ----------

  // The letters that make up about half of any text in these languages.
  const USUAL = { 'windows-1256': 'اليمونرتبةدسعهأفحق', 'windows-1251': 'оеаинтсрвлкмд', 'windows-1255': 'יוהלארשתמב' };
  const SCRIPT = { 'windows-1256': /[\p{Script=Arabic}ـ،؛؟\u200c-\u200f]/u, 'windows-1251': /\p{Script=Cyrillic}/u, 'windows-1255': /\p{Script=Hebrew}/u };
  const KOREAN = new Set('이다는에의을를가한은하고지도로서사기어시자나리대그해있일정아인부수제것들보원관계전주상장구조국성공명과요세습입니안녕으로');
  const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;

  // How much of the pairs in bytes is among the characters of ordinary text, which these encodings keep together.
  // Pairs: bytes from 0x81 up start one. from, to: where the ordinary ones start.
  function usualPairs(bytes, from, to, low) {
    let pairs = 0, usual = 0;
    for (let i = 0; i + 1 < bytes.length; i++) {
      if (bytes[i] < 0x81) continue;
      pairs++;
      if (bytes[i] >= from && bytes[i] <= to && bytes[i + 1] >= low) usual++;
      i++;
    }
    return pairs ? usual / pairs : 0;
  }
  const read = (bytes, as) => { try { return new TextDecoder(as, { fatal: true }).decode(bytes, { stream: true }); } catch { return null; } };
  const share = (all, is) => (all.length ? all.filter(is).length / all.length : 0);

  // The encoding of text that isn't Unicode, as a name TextDecoder knows. Nothing in such a file says it, so it goes
  // by what the text comes to: of the languages that fit, the one it reads as ordinary text in.
  function guessEncoding(whole) {
    const bytes = whole.subarray(0, 1 << 16);
    let high = 0, together = 0;
    for (let i = 0; i < bytes.length; i++) if (bytes[i] > 127) { high++; if (bytes[i - 1] > 127 || bytes[i + 1] > 127) together++; }
    // In Western languages only some letters have accents, and those rarely meet.
    if (together < high * 0.5) return 'windows-1252';
    let best = ['windows-1252', 0];
    const say = (name, score) => { if (score > best[1]) best = [name, score]; };
    for (const name of Object.keys(SCRIPT)) {
      const letters = [...read(bytes, name) || ''].filter((c) => c.charCodeAt(0) > 127);
      if (share(letters, (c) => SCRIPT[name].test(c)) > 0.93) say(name, share(letters, (c) => USUAL[name].includes(c.toLowerCase())) > 0.4 ? 0.9 + share(letters, (c) => USUAL[name].includes(c.toLowerCase())) / 10 : 0);
    }
    if (best[1]) return best[0];
    const wideOf = (name) => { const text = read(bytes, name); return text === null ? [] : [...text].filter((c) => c.charCodeAt(0) > 127); };
    const jis = wideOf('shift_jis'), euc = wideOf('euc-jp'), korean = wideOf('euc-kr');
    if (share(korean, (c) => KOREAN.has(c)) > 0.35) return 'euc-kr';
    // Japanese mixes its own letters in with Chinese ones. Half as wide, they're what other bytes look like.
    if (share(jis, (c) => KANA.test(c) && c < '\uff00') > 0.1) return 'shift_jis';
    if (share(euc, (c) => KANA.test(c) && c < '\uff00') > 0.1) return 'euc-jp';
    if (wideOf('gb18030').length) say('gb18030', usualPairs(bytes, 0xa1, 0xd7, 0xa1) - 0.05 * usualPairs(bytes, 0xa4, 0xaf, 0x40));
    if (wideOf('big5').length) say('big5', usualPairs(bytes, 0xa1, 0xc6, 0x40));
    return best[1] > 0.7 ? best[0] : 'windows-1252';
  }

  return { wordsPattern, shortcutKey, guessEncoding };
})();
if (typeof module === 'object') module.exports = Languages;
