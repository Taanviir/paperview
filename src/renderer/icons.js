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
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
  mark: '<path d="M3 17c3-7 5-9 6.5-8s-2 7 0 7.500S13 12 14.500 12s.5 4 2 4 2-1.500 4.500-1.500"/><path d="M3 21h18"/>',
  find: '<path d="M13 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l5 5v2"/><circle cx="16" cy="15.500" r="3.500"/><path d="m18.600 18.100 2.900 2.900"/>',
  print: '<path d="M7 8V3h10v5"/><path d="M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3"/><path d="M7 14h10v7H7z"/>',
  newFolder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10.500v6"/><path d="M9 13.500h6"/>',
  brackets: '<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/>',
  compare: '<path d="M8 6 4 10l4 4"/><path d="M4 10h11"/><path d="m16 10 4 4-4 4"/><path d="M20 14H9"/>',
  beside: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  swap: '<path d="m7 7-4 4 4 4"/><path d="M3 11h18"/><path d="m17 7 4 4-4 4"/>',
  out: '<path d="M14 4h6v6"/><path d="m20 4-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M6 12h12"/><path d="M12 6v12"/>',
  git: '<circle cx="6" cy="5.5" r="2.5"/><circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="7.5" r="2.5"/><path d="M6 8v8"/><path d="M18 10c0 4-4 4-7 4.500-3 .5-5 1-5 1.500"/>',
  collapse: '<path d="M8.5 4H18a2 2 0 0 1 2 2v9.5"/><rect x="4" y="8" width="12" height="12" rx="2"/><path d="M7.5 14h5"/>',
  turnLeft: '<path d="M4 4v5h5"/><path d="M4.500 9A8.500 8.500 0 1 1 3.500 13.500"/>',
  turnRight: '<path d="M20 4v5h-5"/><path d="M19.500 9A8.500 8.500 0 1 0 20.500 13.500"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
};
// A pinned folder: a sign for the ones Windows makes, else the first letter of its name. plain: without the letter,
// too small to read in a row.
const PIN_SIGNS = {
  downloads: '<path d="M12 11v6"/><path d="m9.5 14.7 2.5 2.5 2.5-2.5"/>', documents: '<path d="M8.5 12.5h7"/><path d="M8.5 16h5"/>',
  desktop: '<rect x="8" y="11.5" width="8" height="5" rx=".6"/>', pictures: '<path d="m7.5 17.5 3-4 2.200 2.600 1.300-1.300 2.5 2.700z"/>',
  videos: '<path d="M10.5 11.800v5.400l4.5-2.700z"/>', music: '<path d="M10.5 16.5v-5l4-.8v5"/><circle cx="9.5" cy="16.5" r="1"/><circle cx="13.5" cy="15.700" r="1"/>',
};
function pinIcon(name, plain) {
  const sign = PIN_SIGNS[name.toLowerCase()];
  const letter = [...name.replace(/[^\p{L}\p{N}]/gu, '')][0]?.toUpperCase() || '';
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS.folder}${sign ? `<g stroke="#6b430b" stroke-width="1.7">${sign}</g>`
    : plain ? '' : `<text x="12" y="18.3" text-anchor="middle" font-size="9.5" font-weight="700" fill="#6b430b">${letter}</text>`}</svg>`;
}
const icon = (name, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
