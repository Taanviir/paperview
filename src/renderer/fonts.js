// The fonts files ask for. One that isn't on this PC gets the nearest that is, under its name, where
// a browser would fall back to Times New Roman for all of them. Details says which.

// The first that fits a missing font's name. Those of the same widths as another keep lines where they were.
const STAND_INS = [
  [/^carlito\b|^aptos narrow/i, 'Calibri'], [/^caladea\b/i, 'Cambria'],
  [/^(liberation|nimbus) sans|^(arimo|helvetica|helvetica neue|roboto|inter|sf pro.*|san francisco|albert sans|google sans.*)$|sans[ -]?serif/i, 'Arial'],
  [/^(liberation serif|tinos|times|nimbus roman.*|stix.*|cmu serif|latin modern roman)$/i, 'Times New Roman'],
  [/mono\b|^(courier|menlo|monaco|sf mono|fira code|jetbrains.*|source code pro|inconsolata)/i, 'Consolas'],
  [/serif(?! ?sans)|garamond|palatino|baskerville|caslon|minion|bodoni|didot|book antiqua|bookman|century(?! gothic)|merriweather|playfair|lora|crimson|spectral|goudy|sabon/i, 'Georgia'],
];
const BY_KIND = { roman: 'Georgia', modern: 'Consolas' };  // as Word's own list of a file's fonts says
// What Linux has for each of those, best first. The first few keep the lines where they were.
const ON_LINUX = {
  Calibri: ['Carlito', 'Liberation Sans', 'Noto Sans', 'DejaVu Sans'], Cambria: ['Caladea', 'Liberation Serif', 'Noto Serif', 'DejaVu Serif'],
  Arial: ['Liberation Sans', 'Arimo', 'Noto Sans', 'DejaVu Sans'], 'Times New Roman': ['Liberation Serif', 'Tinos', 'Noto Serif', 'DejaVu Serif'],
  Consolas: ['Liberation Mono', 'Noto Sans Mono', 'DejaVu Sans Mono'], Georgia: ['Gelasio', 'Liberation Serif', 'Noto Serif', 'DejaVu Serif'],
  'Segoe UI': ['Noto Sans', 'Liberation Sans', 'DejaVu Sans'],
};
function standInFor(name, kind) {
  const windows = (onLinux && Object.keys(ON_LINUX).find((k) => k.toLowerCase() === name.toLowerCase()))
    || STAND_INS.find(([re]) => re.test(name))?.[1] || BY_KIND[kind] || 'Segoe UI';
  return onLinux ? ON_LINUX[windows].find(isHere) || 'sans-serif' : windows;
}

const fontsKnown = new Map();  // name -> null for one that's here, else what stands in for it
let fontRuler;
function isHere(name) {
  fontRuler ||= document.createElement('canvas').getContext('2d');
  const wide = (family) => { fontRuler.font = `40px ${family}`; return fontRuler.measureText('mmmMWQ@lli1gy').width; };
  // Missing, it's as wide as whatever comes after it.
  return ['monospace', 'serif'].some((other) => wide(`"${name}", ${other}`) !== wide(other));
}
// A name from a file goes into styles, where some letters mean something.
const fontName = (name) => String(name || '').replace(/["'\\;{}<>\n]/g, '').trim();

// Has something stand in for those of these fonts that aren't here. kinds: name -> 'roman', 'swiss' or 'modern'.
// Resolves once they can be measured, with the missing ones: [[name, what stands in]].
async function useFonts(names, kinds = {}) {
  const loading = [];
  for (const name of new Set([...names].map(fontName).filter(Boolean))) {
    if (fontsKnown.has(name)) continue;
    const other = isHere(name) ? null : standInFor(name, kinds[name]);
    fontsKnown.set(name, other);
    if (!other) continue;
    for (const [weight, style, face] of [['400', 'normal', ''], ['700', 'normal', ' Bold'], ['400', 'italic', ' Italic'], ['700', 'italic', ' Bold Italic']]) {
      // Some call it Oblique, and the plain one Regular.
      const names = onLinux ? [other + face, other + (face ? face.replace('Italic', 'Oblique') : ' Regular'), other] : [other + face];
      const font = new FontFace(name, names.map((n) => `local("${n}")`).join(', '), { weight, style });
      document.fonts.add(font);
      loading.push(font.load().catch(() => {}));
    }
  }
  await Promise.all(loading);
  return [...new Set([...names].map(fontName))].filter((n) => fontsKnown.get(n)).map((n) => [n, fontsKnown.get(n)]);
}

const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-.*|inherit)$/;
// The fonts the text under an element asks for, first choices only.
function fontsUnder(el) {
  const found = new Set(), walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(), left = 8000; n && left; n = walker.nextNode()) {
    if (!n.data.trim() || n.parentElement.tagName === 'STYLE') continue;
    left--;
    const [, quoted, plain] = /^\s*(?:"([^"]+)"|([^,]+))/.exec(getComputedStyle(n.parentElement).fontFamily) || [];
    const name = quoted || plain?.trim();
    if (name && !GENERIC.test(name)) found.add(name);
  }
  return found;
}
const sayMissing = (missing) => missing.map(([name, other]) => `${name} (shown in ${other})`).join(', ');
