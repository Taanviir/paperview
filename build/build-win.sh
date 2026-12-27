#!/usr/bin/env bash
# Builds the Windows app from WSL: the installer and the files it updates from.
# --quick makes only dist/win-unpacked, for the interface tests. --zip also makes the release's zip.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -n "${PAPERVIEW_LOCKED:-}" ] || exec build/locked.sh build/build-win.sh "$@"
case "${1:-}" in ''|--quick|--zip) ;; *) echo "build-win.sh takes --quick or --zip" >&2; exit 1;; esac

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
(cd /mnt/c/Windows && Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /optimize /warnaserror /target:winexe /r:Microsoft.CSharp.dll /r:System.Core.dll \
  "/win32icon:$(wslpath -w "$OLDPWD/build/icon.ico")" "/out:$(wslpath -w "$OLDPWD/$LOOK")\\$NAME Quick Look.exe" "$(wslpath -w "$OLDPWD/build/look/look.cs")")

rm -rf dist
node build/installer-nsh.js
pnpm build:editor
if [ "${1:-}" = --quick ]; then pnpm exec electron-builder --win dir --publish never; exit; fi
# Makes dist/win-unpacked (with build/after-pack.js stamping the exe), the installer, and
# latest.yml with the .blockmap that installed copies read to update themselves.
# build/bin/wine stands in for Wine, which electron-builder runs to get the uninstaller out.
PATH="$PWD/build/bin:$PATH" pnpm exec electron-builder --win nsis --publish never

ls -l dist/*.exe dist/latest.yml
[ "${1:-}" = --zip ] || exit 0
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
ls -l dist/*.zip
