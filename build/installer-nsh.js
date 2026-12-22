// Writes build/installer.nsh, the part of the NSIS installer that adds Paperview to Windows:
// "Open with" for every file type it opens (from src/renderer/file-types.js), "Open with
// Paperview" on documents, "Open folder in Paperview" on folders, and what Settings needs
// to offer it as a default app. The uninstaller takes it all away again.
const fs = require('fs');
const path = require('path');
const { KINDS, ALL_EXTS } = require('../src/renderer/file-types.js');

// The name Windows shows for each type.
const NAMES = {
  docx: 'Word Document', pdf: 'PDF Document', pptx: 'PowerPoint Presentation',
  xlsx: 'Excel Workbook', xlsm: 'Excel Macro-Enabled Workbook', xls: 'Excel 97-2003 Workbook',
  ods: 'OpenDocument Spreadsheet', csv: 'CSV File', tsv: 'TSV File',
  png: 'PNG Image', jpg: 'JPEG Image', jpeg: 'JPEG Image', gif: 'GIF Image', webp: 'WebP Image',
  bmp: 'Bitmap Image', avif: 'AVIF Image', svg: 'SVG Drawing', ico: 'Icon',
  txt: 'Text Document', md: 'Markdown File', markdown: 'Markdown File', html: 'HTML Document', htm: 'HTML Document',
  mp4: 'MP4 Video', m4v: 'MP4 Video', mov: 'QuickTime Video', webm: 'WebM Video', mkv: 'Matroska Video', ogv: 'Ogg Video',
  mp3: 'MP3 Audio', m4a: 'MPEG-4 Audio', aac: 'AAC Audio', wav: 'WAV Audio', flac: 'FLAC Audio', ogg: 'Ogg Audio', opus: 'Opus Audio',
};
const missing = ALL_EXTS.filter((e) => !NAMES[e]);
if (missing.length) throw new Error('No Windows name for: ' + missing.join(', '));
const MENU = ['docx', 'pdf', 'pptx'];  // these also get their own "Open with Paperview"

const C = 'Software\\Classes';
const EXE = '$INSTDIR\\Paperview.exe';
const OPEN = `'"${EXE}" "%1"'`;
const ICON = `'"${EXE}",0'`;
const set = (key, name, value) => `  WriteRegStr HKCU "${key}" "${name}" ${value}`;

const install = [
  '  ; Left from the PowerShell installer that came before this one.',
  '  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Paperview"',
  '  Delete "$INSTDIR\\uninstall.ps1"',
  set(`${C}\\Applications\\Paperview.exe`, 'FriendlyAppName', '"Paperview"'),
  set(`${C}\\Applications\\Paperview.exe\\shell\\open\\command`, '', OPEN),
  ...ALL_EXTS.flatMap((ext) => [
    set(`${C}\\Paperview.${ext}`, '', `"${NAMES[ext]}"`),
    set(`${C}\\Paperview.${ext}`, 'FriendlyTypeName', `"${NAMES[ext]}"`),
    set(`${C}\\Paperview.${ext}\\DefaultIcon`, '', ICON),
    set(`${C}\\Paperview.${ext}\\shell\\open\\command`, '', OPEN),
    set(`${C}\\.${ext}\\OpenWithProgids`, `Paperview.${ext}`, '""'),
    set(`${C}\\Applications\\Paperview.exe\\SupportedTypes`, `.${ext}`, '""'),
    set('Software\\Paperview\\Capabilities\\FileAssociations', `.${ext}`, `"Paperview.${ext}"`),
  ]),
  ...MENU.flatMap((ext) => [
    set(`${C}\\SystemFileAssociations\\.${ext}\\shell\\Paperview`, '', '"Open with Paperview"'),
    set(`${C}\\SystemFileAssociations\\.${ext}\\shell\\Paperview`, 'Icon', ICON),
    set(`${C}\\SystemFileAssociations\\.${ext}\\shell\\Paperview\\command`, '', OPEN),
  ]),
  ...['Directory', 'Directory\\Background'].flatMap((k) => [
    set(`${C}\\${k}\\shell\\Paperview`, '', '"Open folder in Paperview"'),
    set(`${C}\\${k}\\shell\\Paperview`, 'Icon', ICON),
    set(`${C}\\${k}\\shell\\Paperview\\command`, '', `'"${EXE}" "%V"'`),
  ]),
  set('Software\\Paperview\\Capabilities', 'ApplicationName', '"Paperview"'),
  set('Software\\Paperview\\Capabilities', 'ApplicationDescription', '"View documents, slides and images, and add a signature or text."'),
  set('Software\\RegisteredApplications', 'Paperview', '"Software\\Paperview\\Capabilities"'),
  "  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'",
];

const uninstall = [
  '  ${ifNot} ${isUpdated}',
  ...[`${C}\\Applications\\Paperview.exe`, 'Software\\Paperview', `${C}\\Directory\\shell\\Paperview`, `${C}\\Directory\\Background\\shell\\Paperview`,
    ...ALL_EXTS.map((e) => `${C}\\Paperview.${e}`), ...MENU.map((e) => `${C}\\SystemFileAssociations\\.${e}\\shell\\Paperview`)]
    .map((k) => `    DeleteRegKey HKCU "${k}"`),
  ...ALL_EXTS.map((e) => `    DeleteRegValue HKCU "${C}\\.${e}\\OpenWithProgids" "Paperview.${e}"`),
  '    DeleteRegValue HKCU "Software\\RegisteredApplications" "Paperview"',
  "    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'",
  '    MessageBox MB_YESNO|MB_ICONQUESTION "Also delete your saved signatures and settings?" /SD IDNO IDNO +2',
  '      RMDir /r "$APPDATA\\Paperview"',
  '  ${endIf}',
];

const out = `; Written by build/installer-nsh.js. Change that, not this.\n!macro customInstall\n${install.join('\n')}\n!macroend\n\n!macro customUnInstall\n${uninstall.join('\n')}\n!macroend\n`;
fs.writeFileSync(path.join(__dirname, 'installer.nsh'), out);
