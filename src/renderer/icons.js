// The icons for files, folders and buttons, shared with the Open panel. Buttons have line
// icons in the text's colour. Files are pages in the colour of their type, with a white mark.
const sheetOf = (color, mark) => `<g stroke="none"><path fill="${color}" d="M6 1.5h8.5L20.5 7.5V20a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 20V4A2.5 2.5 0 0 1 6 1.5z"/><path fill="#fff" fill-opacity=".45" d="M14.5 1.5v4a2 2 0 0 0 2 2h4z"/></g><g stroke="#fff" stroke-width="1.9">${mark}</g>`;
const ICONS = {
  pdf: sheetOf('#d93a32', '<path d="M7.5 18.5c3-1.5 4.5-5 4.5-8.5 0 4 2 6 4.8 6.2-3-.4-6.3.3-9.3 2.3z"/>'),
  docx: sheetOf('#2f6fd6', '<path d="m7.5 11.5 2 7 2.5-6 2.5 6 2-7"/>'),
  pptx: sheetOf('#d9622b', '<path d="M9 19v-7.5h3.5a2.4 2.4 0 0 1 0 4.8H9"/>'),
  sheet: sheetOf('#23935a', '<path d="M7.5 11.5h9v7h-9zM7.5 15h9M12 11.5v7"/>'),
  image: sheetOf('#8f58d1', '<path d="m7 18.5 3.3-4.5 2.4 3 1.5-1.8 2.8 3.3z" fill="#fff"/><circle cx="9" cy="10" r=".7" fill="#fff"/>'),
  media: sheetOf('#c93f8c', '<path d="M9.8 11.2v6.6l5.2-3.3z" fill="#fff"/>'),
  text: sheetOf('#6f7b8c', '<path d="M7.5 11.5h9M7.5 15h9M7.5 18.5h5"/>'),
  code: sheetOf('#1b8ea6', '<path d="m9.5 11.5-3 3.3 3 3.3M14.5 11.5l3 3.3-3 3.3"/>'),
  mail: sheetOf('#3f6fae', '<path d="M7 11.5h10v7H7z"/><path d="m7 12 5 3.8 5-3.8"/>'),
  archive: sheetOf('#a67a2d', '<path d="M10.5 5h.01M12.5 7.5h.01M10.5 10h.01M12.5 12.5h.01"/><path d="M10 15.5h3v3.5h-3z"/>'),
  program: sheetOf('#4f5d75', '<path d="M12 10.5v6M9 14l3 3 3-3M8 19.5h8"/>'),
  other: sheetOf('#98a1ae', ''),
  folder: '<g stroke="none"><path fill="#c98f2c" d="M4 3.5h4.2c.7 0 1.3.3 1.7.9l1.1 1.6H20a2 2 0 0 1 2 2V12H2V5.5a2 2 0 0 1 2-2z"/><path fill="#e6b04f" d="M2 9.5h20V18.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/></g>',
  eye: '<path d="M2 12a10.7 10.7 0 0 1 20 0 10.7 10.7 0 0 1-20 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.7 5.1A10.7 10.7 0 0 1 22 12a14 14 0 0 1-1.9 2.9"/><path d="M14.1 14.2a3 3 0 0 1-4.2-4.2"/><path d="M17.5 17.5A10.7 10.7 0 0 1 2 12a14 14 0 0 1 4.4-5.4"/><path d="m2 2 20 20"/>',
  drive: '<rect x="2" y="13" width="20" height="8" rx="2"/><path d="m5 13 2.5-8h9L19 13"/><path d="M17 17h.01"/>',
  recent: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  left: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  right: '<path d="m12 5 7 7-7 7"/><path d="M5 12h14"/>',
  up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  down: '<path d="m19 12-7 7-7-7"/><path d="M12 5v14"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.500h6V7"/><path d="M6.500 7l.8 12.500h9.400L17.500 7"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M8 5v14"/><path d="M16 5v14"/>',
  previous: '<path d="M18 5.5v13L8 12z"/><path d="M5 5v14"/>',
  next: '<path d="M6 5.5v13l10-6.5z"/><path d="M19 5v14"/>',
  volume: '<path d="M11 5 6.5 9H3v6h3.5l4.5 4z"/><path d="M15 9.5a4 4 0 0 1 0 5"/><path d="M18 7a8 8 0 0 1 0 10"/>',
  muted: '<path d="M11 5 6.5 9H3v6h3.5l4.5 4z"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/>',
  subtitles: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 11h5"/><path d="M14 11h4"/><path d="M6 15h3"/><path d="M12 15h6"/>',
  full: '<path d="M8 3H3v5"/><path d="M16 3h5v5"/><path d="M8 21H3v-5"/><path d="M16 21h5v-5"/>',
  pin: '<path d="M9 3h6l-1 7 4 4H6l4-4z" fill="currentColor"/><path d="M12 14v7"/>',
  caret: '<path d="M7.5 10h9L12 15z" fill="currentColor" stroke-width="2"/>',
  comment: '<path d="M5 5.500h14v10h-7.500L7.500 19v-3.500H5z"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M6 12h12"/><path d="M12 6v12"/>',
  git: '<circle cx="6" cy="5.5" r="2.5"/><circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="7.5" r="2.5"/><path d="M6 8v8"/><path d="M18 10c0 4-4 4-7 4.500-3 .5-5 1-5 1.500"/>',
  collapse: '<path d="M8.5 4H18a2 2 0 0 1 2 2v9.5"/><rect x="4" y="8" width="12" height="12" rx="2"/><path d="M7.5 14h5"/>',
  turnLeft: '<path d="M4 4v5h5"/><path d="M4.500 9A8.500 8.500 0 1 1 3.500 13.500"/>',
  turnRight: '<path d="M20 4v5h-5"/><path d="M19.500 9A8.500 8.500 0 1 0 20.500 13.500"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  letters: '<path d="M5 7V5h14v2"/><path d="M12 5v14"/><path d="M9 19h6"/>',
  picture: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.500" cy="10" r="1.500"/><path d="m5 18 5-5 3 3 3-3 4 4"/>',
  sign: '<path d="M3 17c3-1 5-9 7-9s-2 9 0 9 3-4 4.500-4-.5 3 1 3 3-1.500 5.500-1.500"/><path d="M3 21h18"/>',
  eraser: '<path d="m13 4 7 7-9 9H7l-4-4z"/><path d="m8.500 8.500 7 7"/>',
  marker: '<path d="m14 4 6 6-8 8H8l-2-2v-4z"/><path d="M3 21h9"/>',
  underline: '<path d="M7 4v7a5 5 0 0 0 10 0V4"/><path d="M5 20h14"/>',
  strike: '<path d="M16.500 7.500C16 5.500 14.500 4.500 12 4.500c-3 0-4.500 1.500-4.500 3.500 0 1.500 1 2.700 3 3.500"/><path d="M4 12h16"/><path d="M7.500 16c.5 2.200 2 3.500 4.500 3.500 3 0 4.500-1.500 4.500-3.500 0-1-.300-1.700-.8-2.300"/>',
  pen: '<path d="M4 20l1.200-4.500L16.500 4.200a1.800 1.800 0 0 1 2.600 0l.7.700a1.800 1.800 0 0 1 0 2.600L8.500 18.800z"/><path d="m14.500 6.200 3.300 3.300"/>',
  line: '<path d="M5 19 19 5"/>',
  arrow: '<path d="M5 19 19 5"/><path d="M10 5h9v9"/>',
  box: '<rect x="4" y="5.500" width="16" height="13"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  field: '<rect x="3" y="7" width="18" height="10" rx="1.500"/><path d="M7 10v4"/>',
  replace: '<circle cx="9" cy="9" r="5"/><path d="m13 13 2 2"/><path d="M14 20h6"/><path d="m18 17.500 2.500 2.500-2.500 2.500"/>',
  alignLeft: '<path d="M4 6h16"/><path d="M4 12h10"/><path d="M4 18h13"/>',
  alignCenter: '<path d="M4 6h16"/><path d="M7 12h10"/><path d="M5.500 18h13"/>',
  alignRight: '<path d="M4 6h16"/><path d="M10 12h10"/><path d="M7 18h13"/>',
};
// A pinned folder: a sign for the ones Windows makes, else the first letter of its name.
const PIN_SIGNS = {
  downloads: '<path d="M12 11v6"/><path d="m9.5 14.7 2.5 2.5 2.5-2.5"/>', documents: '<path d="M8.5 12.5h7"/><path d="M8.5 16h5"/>',
  desktop: '<rect x="8" y="11.5" width="8" height="5" rx=".6"/>', pictures: '<path d="m7.5 17.5 3-4 2.200 2.600 1.300-1.300 2.5 2.700z"/>',
  videos: '<path d="M10.5 11.800v5.400l4.5-2.700z"/>', music: '<path d="M10.5 16.5v-5l4-.8v5"/><circle cx="9.5" cy="16.5" r="1"/><circle cx="13.5" cy="15.700" r="1"/>',
};
function pinIcon(name) {
  const sign = PIN_SIGNS[name.toLowerCase()];
  const letter = [...name.replace(/[^\p{L}\p{N}]/gu, '')][0]?.toUpperCase() || '';
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS.folder}${sign ? `<g stroke="#6b430b" stroke-width="1.7">${sign}</g>`
    : `<text x="12" y="18.3" text-anchor="middle" font-size="9.5" font-weight="700" fill="#6b430b">${letter}</text>`}</svg>`;
}
const icon = (name, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
