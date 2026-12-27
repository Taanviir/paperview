#!/usr/bin/env bash
# Builds the Windows app from WSL: the installer, the files it updates from, and a zip.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME=$(node -p 'require("./package.json").productName')

# The program behind quick look, with the C# compiler every Windows has. It wants to be in a Windows folder.
LOOK=build/look/out; mkdir -p "$LOOK"
(cd /mnt/c/Windows && Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /optimize /warnaserror /target:winexe /r:Microsoft.CSharp.dll /r:System.Core.dll \
  "/win32icon:$(wslpath -w "$OLDPWD/build/icon.ico")" "/out:$(wslpath -w "$OLDPWD/$LOOK")\\$NAME Quick Look.exe" "$(wslpath -w "$OLDPWD/build/look/look.cs")")

rm -rf dist
node build/installer-nsh.js
pnpm build:editor
# Makes dist/win-unpacked, the installer, and latest.yml with the .blockmap that installed copies
# read to update themselves.
# build/bin/wine stands in for Wine, which electron-builder runs to get the uninstaller out.
PATH="$PWD/build/bin:$PATH" pnpm exec electron-builder --win nsis --publish never

# The release zip holds a single "$NAME" folder, so it extracts cleanly anywhere.
python3 -I - "$NAME" <<'PY'
import os, sys, zipfile
name = sys.argv[1]
with zipfile.ZipFile(f'dist/{name}-portable.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for root, _, files in os.walk('dist/win-unpacked'):
        for f in files:
            full = os.path.join(root, f)
            z.write(full, os.path.join(name, os.path.relpath(full, 'dist/win-unpacked')))
PY
ls -l dist/*.zip dist/*.exe dist/latest.yml
