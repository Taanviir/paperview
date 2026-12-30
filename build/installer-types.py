"""Writes the installer's part for each type of file: what opens it, and its icon."""
import sys, pathlib
out, APP = pathlib.Path(sys.argv[1]), sys.argv[2]
C = "Software\\Classes"
TYPES = {
    "word": {"docx": "Word Document"}, "pdf": {"pdf": "PDF Document"}, "slides": {"pptx": "PowerPoint Presentation"},
    "sheet": {"xlsx": "Excel Workbook", "xlsm": "Excel Macro-Enabled Workbook", "xls": "Excel 97-2003 Workbook", "ods": "OpenDocument Spreadsheet", "csv": "CSV File", "tsv": "TSV File"},
    "image": {"png": "PNG Image", "jpg": "JPEG Image", "jpeg": "JPEG Image", "gif": "GIF Image", "webp": "WebP Image", "bmp": "Bitmap Image", "avif": "AVIF Image", "heic": "HEIC Image", "heif": "HEIF Image", "svg": "SVG Drawing", "ico": "Icon"},
    "mail": {"eml": "Email", "msg": "Outlook Email"}, "archive": {"zip": "ZIP File"},
    "text": {"txt": "Text Document", "md": "Markdown File", "markdown": "Markdown File", "log": "Log File"},
    "code": {"html": "HTML Document", "htm": "HTML Document", "xml": "XML File", "json": "JSON File", "yaml": "YAML File", "yml": "YAML File", "ini": "Settings File"},
    "video": {"mp4": "MP4 Video", "m4v": "MP4 Video", "mov": "QuickTime Video", "webm": "WebM Video", "mkv": "Matroska Video", "ogv": "Ogg Video", "mp3": "MP3 Audio", "m4a": "MPEG-4 Audio", "aac": "AAC Audio", "wav": "WAV Audio", "flac": "FLAC Audio", "ogg": "Ogg Audio", "opus": "Opus Audio"},
}
# These likely belong to an editor, so for them Paperview is only offered.
OFFERED = {"xml", "json", "yaml", "yml", "log", "ini"}
add, gone = [], []
reg = lambda key, name, value: add.append(f"WriteRegStr HKCU \"{key}\" \"{name}\" '{value}'")
for icon, types in TYPES.items():
    for ext, name in types.items():
        me = f"{C}\\{APP}.{ext}"
        reg(me, "", name)
        reg(me, "FriendlyTypeName", name)
        reg(me + "\\DefaultIcon", "", f"$INSTDIR\\icons\\{icon}.ico")
        reg(me + "\\shell\\open\\command", "", f'"$INSTDIR\\{APP}.exe" "%1"')
        gone.append(f'DeleteRegKey HKCU "{me}"')
        # Chosen with "Choose an app on your PC", a type gets an entry from Windows that has no icon but the program's own.
        own, opens = f"{C}\\{ext}_auto_file", f'"$INSTDIR\\{APP}.exe" "%1"'
        for lines, does in ((add, f"WriteRegStr HKCU \"{own}\\DefaultIcon\" \"\" '$INSTDIR\\icons\\{icon}.ico'"), (gone, f'DeleteRegKey HKCU "{own}\\DefaultIcon"')):
            lines += [f'ReadRegStr $R0 HKCU "{own}\\shell\\open\\command" ""', f"${{If}} $R0 == '{opens}'", "  " + does, "${EndIf}"]
        if ext not in OFFERED:
            reg(f"{C}\\.{ext}\\OpenWithProgids", f"{APP}.{ext}", "")
            gone.append(f'DeleteRegValue HKCU "{C}\\.{ext}\\OpenWithProgids" "{APP}.{ext}"')
        reg(f"{C}\\Applications\\{APP}.exe\\SupportedTypes", f".{ext}", "")
        reg(f"Software\\{APP}\\Capabilities\\FileAssociations", f".{ext}", f"{APP}.{ext}")
for ext in ("docx", "pdf", "pptx"):
    at = f"{C}\\SystemFileAssociations\\.{ext}\\shell\\{APP}"
    reg(at, "", f"Open with {APP}")
    reg(at, "Icon", "$INSTDIR\\icon.ico")
    reg(at + "\\command", "", f'"$INSTDIR\\{APP}.exe" "%1"')
    gone.append(f'DeleteRegKey HKCU "{at}"')
(out / "types-install.nsh").write_text("\n".join(add) + "\n")
(out / "types-remove.nsh").write_text("\n".join(gone) + "\n")
