// Writes build/installer.nsh, Paperview's part of the NSIS installer: what it says while it
// works, "Open with" for every file type it opens (from src/renderer/file-types.js), "Open
// with Paperview" on documents, "Open folder in Paperview" on folders, and what Settings
// needs to offer it as a default app. The uninstaller asks once, then takes it all away.
const fs = require('fs');
const path = require('path');
const { ALL_EXTS, TEXT_EXTS, iconOf } = require('../src/renderer/file-types.js');

const EXTS = [...ALL_EXTS, ...TEXT_EXTS];

// The name Windows shows for each type.
const NAMES = {
  docx: 'Word Document', pdf: 'PDF Document', pptx: 'PowerPoint Presentation',
  xlsx: 'Excel Workbook', xlsm: 'Excel Macro-Enabled Workbook', xls: 'Excel 97-2003 Workbook',
  ods: 'OpenDocument Spreadsheet', csv: 'CSV File', tsv: 'TSV File',
  png: 'PNG Image', jpg: 'JPEG Image', jpeg: 'JPEG Image', gif: 'GIF Image', webp: 'WebP Image',
  bmp: 'Bitmap Image', avif: 'AVIF Image', heic: 'HEIC Image', heif: 'HEIF Image', eml: 'Email', msg: 'Outlook Email', zip: 'ZIP File', svg: 'SVG Drawing', ico: 'Icon',
  txt: 'Text Document', md: 'Markdown File', markdown: 'Markdown File', html: 'HTML Document', htm: 'HTML Document',
  xml: 'XML File', json: 'JSON File', yaml: 'YAML File', yml: 'YAML File', log: 'Log File', ini: 'Settings File',
  mp4: 'MP4 Video', m4v: 'MP4 Video', mov: 'QuickTime Video', webm: 'WebM Video', mkv: 'Matroska Video', ogv: 'Ogg Video',
  mp3: 'MP3 Audio', m4a: 'MPEG-4 Audio', aac: 'AAC Audio', wav: 'WAV Audio', flac: 'FLAC Audio', ogg: 'Ogg Audio', opus: 'Opus Audio',
};
const missing = EXTS.filter((e) => !NAMES[e]);
if (missing.length) throw new Error('No Windows name for: ' + missing.join(', '));
// Another name and file, for trying the installer beside an installed Paperview.
const [, , APP = 'Paperview', OUT = path.join(__dirname, 'installer.nsh'), PACKAGE = 'paperview'] = process.argv;
const MENU = ['docx', 'pdf', 'pptx'];  // these also get their own "Open with Paperview"

const C = 'Software\\Classes';
const EXE = `$INSTDIR\\${APP}.exe`;
const OPEN = `'"${EXE}" "%1"'`;
const ICON = `'"${EXE}",0'`;
const set = (key, name, value) => `  WriteRegStr HKCU "${key}" "${name}" ${value}`;

// Chosen with "Choose an app on your PC", a type gets an entry from Windows, <type>_auto_file,
// which has no icon but the program's own. It gets the type's, while it's Paperview it opens.
const iconFor = (ext) => `"$INSTDIR\\resources\\file-icons\\${iconOf('a.' + ext)}.ico",0`;
const windowsOwn = (ext, does) => [
  `  ReadRegStr $R0 HKCU "${C}\\${ext}_auto_file\\shell\\open\\command" ""`,
  `  \${if} $R0 == ${OPEN}`,
  `  ${does}`,
  '  ${endIf}',
];

const install = [
  set(`${C}\\Applications\\${APP}.exe`, 'FriendlyAppName', `"${APP}"`),
  set(`${C}\\Applications\\${APP}.exe\\shell\\open\\command`, '', OPEN),
  ...EXTS.flatMap((ext) => [
    set(`${C}\\${APP}.${ext}`, '', `"${NAMES[ext]}"`),
    set(`${C}\\${APP}.${ext}`, 'FriendlyTypeName', `"${NAMES[ext]}"`),
    set(`${C}\\${APP}.${ext}\\DefaultIcon`, '', `'${iconFor(ext)}'`),
    set(`${C}\\${APP}.${ext}\\shell\\open\\command`, '', OPEN),
    // Where no app is chosen yet, Windows takes this as the choice. Text and code types likely
    // belong to an editor, and zips to File Explorer, so for those Paperview is only offered.
    ...([...TEXT_EXTS, 'zip'].includes(ext) ? [] : [set(`${C}\\.${ext}\\OpenWithProgids`, `${APP}.${ext}`, '""')]),
    set(`${C}\\Applications\\${APP}.exe\\SupportedTypes`, `.${ext}`, '""'),
    set(`Software\\${APP}\\Capabilities\\FileAssociations`, `.${ext}`, `"${APP}.${ext}"`),
  ]),
  ...EXTS.flatMap((ext) => windowsOwn(ext, set(`${C}\\${ext}_auto_file\\DefaultIcon`, '', `'${iconFor(ext)}'`))),
  ...MENU.flatMap((ext) => [
    set(`${C}\\SystemFileAssociations\\.${ext}\\shell\\${APP}`, '', `"Open with ${APP}"`),
    set(`${C}\\SystemFileAssociations\\.${ext}\\shell\\${APP}`, 'Icon', ICON),
    set(`${C}\\SystemFileAssociations\\.${ext}\\shell\\${APP}\\command`, '', OPEN),
  ]),
  ...['Directory', 'Directory\\Background'].flatMap((k) => [
    set(`${C}\\${k}\\shell\\${APP}`, '', `"Open folder in ${APP}"`),
    set(`${C}\\${k}\\shell\\${APP}`, 'Icon', ICON),
    set(`${C}\\${k}\\shell\\${APP}\\command`, '', `'"${EXE}" "%V"'`),
  ]),
  set(`Software\\${APP}\\Capabilities`, 'ApplicationName', `"${APP}"`),
  set(`Software\\${APP}\\Capabilities`, 'ApplicationDescription', '"Read documents, PDFs, slides and pictures, sign them, and play videos."'),
  set('Software\\RegisteredApplications', APP, `"Software\\${APP}\\Capabilities"`),
  // Settings runs this: quietly, except for the uninstaller's own question.
  `  WriteRegStr HKCU "\${UNINSTALL_REGISTRY_KEY}" "UninstallString" '"$INSTDIR\\Uninstall ${APP}.exe" /currentuser /S --ask'`,
  "  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'",
  // Windows checks a new program the first time it starts, which can take many seconds. This
  // way that's while the progress window still shows. An update without one doesn't wait for it.
  '  ${if} ${Silent}',
  `    Exec '"${EXE}" --warm-up'`,
  '  ${else}',
  `    nsExec::Exec '"${EXE}" --warm-up'`,
  '    Pop $0',
  '  ${endIf}',
];

const uninstall = [
  '  ${ifNot} ${isUpdated}',
  ...[`${C}\\Applications\\${APP}.exe`, `Software\\${APP}`, `${C}\\Directory\\shell\\${APP}`, `${C}\\Directory\\Background\\shell\\${APP}`,
    ...EXTS.map((e) => `${C}\\${APP}.${e}`), ...MENU.map((e) => `${C}\\SystemFileAssociations\\.${e}\\shell\\${APP}`)]
    .map((k) => `    DeleteRegKey HKCU "${k}"`),
  ...EXTS.flatMap((e) => windowsOwn(e, `  DeleteRegKey HKCU "${C}\\${e}_auto_file\\DefaultIcon"`)),
  ...ALL_EXTS.map((e) => `    DeleteRegValue HKCU "${C}\\.${e}\\OpenWithProgids" "${APP}.${e}"`),
  `    DeleteRegValue HKCU "Software\\RegisteredApplications" "${APP}"`,
  "    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'",
  // Quick look runs from a copy in Paperview's data.
  `    nsExec::Exec 'taskkill /f /im "${APP} Quick Look.exe"'`,
  '    Pop $0',
  `    DeleteRegValue HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Run" "${APP} Quick Look"`,
  `    RMDir /r "$APPDATA\\${APP}\\quick-look"`,
  // Downloaded updates, which would otherwise stay behind.
  `    RMDir /r "$LOCALAPPDATA\\${PACKAGE}-updater"`,
  '    ${if} $DeleteData == 1',
  `      RMDir /r "$APPDATA\\${APP}"`,
  '    ${endIf}',
  '  ${endIf}',
];

// Windows' own kind of dialog, which NSIS has no command for. `text` puts a string in memory.
const text = (s, reg) => `      System::Call '*(&w${s.length + 1} "${s}")p.${reg}'`;
const ask = [
  'ManifestDPIAware true',
  '!ifdef BUILD_UNINSTALLER',
  '  Var DeleteData',
  '!endif',
  // Both the installer and the uninstaller come here before they close a running copy.
  '!macro customCheckAppRunning',
  '  !ifdef BUILD_UNINSTALLER',
  '    StrCpy $DeleteData 0',
  '    ${GetParameters} $R8',
  '    ClearErrors',
  '    ${GetOptions} $R8 "--ask" $R9',
  '    ${ifNot} ${Errors}',
  '    ${andIfNot} ${isUpdated}',
  text(APP, 'r1'),
  text(`Remove ${APP}?`, 'r2'),
  text('Your documents stay where they are.', 'r3'),
  text('Also delete my signatures, pinned folders and settings', 'r4'),
  text('Remove', 'r5'),
  "      System::Call '*(i 100, p r5)p.r6'",
  "      System::Call 'kernel32::GetModuleHandle(p 0)p.r7'",
  "      System::Call 'user32::LoadIcon(p r7, p 103)p.r7'",
  // TASKDIALOGCONFIG: the icon is one of ours, Esc cancels, one button beside Cancel.
  "      System::Call '*(i 96, p 0, p 0, i 0x100000A, i 8, p r1, p r7, p r2, p r3, i 1, p r6, i 100, i 0, p 0, i 0, p r4, p 0, p 0, p 0, p 0, p 0, p 0, p 0, i 0)p.r8'",
  "      System::Call 'comctl32::TaskDialogIndirect(p r8, *i .R1, p 0, *i .R2)i.R0'",
  '      ${if} $R0 != 0',
  `        MessageBox MB_OKCANCEL "Remove ${APP}? Your documents, signatures and settings stay." IDOK +2`,
  '        Quit',
  '        StrCpy $R1 100',
  '        StrCpy $R2 0',
  '      ${endIf}',
  '      ${if} $R1 != 100',
  '        Quit',
  '      ${endIf}',
  '      StrCpy $DeleteData $R2',
  '    ${endIf}',
  '  !else',
  '    ${ifNot} ${Silent}',
  `      StrCpy $R9 "Installing ${APP}. It opens by itself when it's done."`,
  '      ${if} ${isUpdated}',
  `        StrCpy $R9 "Updating ${APP}. It opens again by itself."`,
  '      ${endIf}',
  '      FindWindow $0 "#32770" "" $hwndparent',
  '      FindWindow $0 "#32770" "" $hwndparent $0',
  '      GetDlgItem $0 $0 1000',
  `      SendMessage $0 \${WM_SETTEXT} 0 "STR:$R9"`,
  '    ${endIf}',
  '  !endif',
  // electron-builder's own check starts PowerShell a few times, which takes most of an update.
  // An update waits for Paperview to finish closing. Else it's asked to close, and may ask
  // about unsaved changes; only a silent install ends one that doesn't.
  '  StrCpy $R7 0',
  '  ${do}',
  '    ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R6',
  '    ${if} $R6 != 0',
  '      ${exitDo}',
  '    ${endIf}',
  '    ${if} $R7 == 0',
  '    ${andIfNot} ${isUpdated}',
  '    ${orIf} $R7 == 40',
  '      ${nsProcess::CloseProcess} "${APP_EXECUTABLE_FILENAME}" $R6',
  '    ${endIf}',
  '    ${if} $R7 > 80',
  '      ${if} ${Silent}',
  '        ${nsProcess::KillProcess} "${APP_EXECUTABLE_FILENAME}" $R6',
  '      ${else}',
  `        MessageBox MB_RETRYCANCEL "${APP} is still open, perhaps with a question about unsaved changes. Close it, then press Retry." IDRETRY +2`,
  '        Quit',
  '        StrCpy $R7 1',
  '      ${endIf}',
  '    ${endIf}',
  '    ${if} $R7 > 120',
  '      ${exitDo}',
  '    ${endIf}',
  '    Sleep 250',
  '    IntOp $R7 $R7 + 1',
  '  ${loop}',
  '!macroend',
];

const out = `; Written by build/installer-nsh.js. Change that, not this.
${ask.join('\n')}

!macro customInstall
${install.join('\n')}
!macroend

!macro customUnInstall
${uninstall.join('\n')}
!macroend
`;
fs.writeFileSync(OUT, out);
