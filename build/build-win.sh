#!/usr/bin/env bash
# Builds the Windows app: the installer, the files it updates from, and a zip.
# It runs from WSL, or in the bash that comes with Git on Windows itself, as GitHub's machines do.
set -euo pipefail
cd "$(dirname "$0")/.."

RCEDIT=node_modules/.cache/rcedit/rcedit-x64.exe
RCEDIT_SHA256=3e7801db1a5edbec91b49a24a094aad776cb4515488ea5a4ca2289c400eade2a
if [ ! -f "$RCEDIT" ]; then
  mkdir -p "$(dirname "$RCEDIT")"
  curl -sSL -o "$RCEDIT" https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe
  chmod +x "$RCEDIT"
fi
echo "$RCEDIT_SHA256  $RCEDIT" | sha256sum -c --quiet || { rm -f "$RCEDIT"; echo "rcedit download does not match the pinned hash" >&2; exit 1; }

NAME=$(node -p 'require("./package.json").build.productName')

# The program behind quick look, with the C# compiler every Windows has. It wants to be in a Windows folder.
LOOK=build/look/out; mkdir -p "$LOOK"
if command -v wslpath > /dev/null; then C=/mnt/c; win() { wslpath -w "$1"; }; else C=/c; win() { cygpath -w "$1"; }; fi
# MSYS_NO_PATHCONV: Git's bash would take /nologo for a path.
(cd $C/Windows && MSYS_NO_PATHCONV=1 Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /optimize /warnaserror /target:winexe /r:Microsoft.CSharp.dll /r:System.Core.dll \
  "/win32icon:$(win "$OLDPWD/build/icon.ico")" "/out:$(win "$OLDPWD/$LOOK")\\$NAME Quick Look.exe" "$(win "$OLDPWD/build/look/look.cs")")

rm -rf dist
node build/installer-nsh.js
pnpm build:editor
# Makes dist/win-unpacked (with build/after-pack.js stamping the exe), the installer, and
# latest.yml with the .blockmap that installed copies read to update themselves.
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
