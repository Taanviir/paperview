#!/usr/bin/env bash
# Builds the Windows app from WSL into dist/win-unpacked, and zips it for release.
# electron-builder needs Wine to stamp the icon and version info into the exe, so we
# package unedited, then run Windows' own rcedit.exe on it through WSL interop.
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

VERSION=$(node -p 'require("./package.json").version')
NAME=$(node -p 'require("./package.json").build.productName')

rm -rf dist
pnpm exec electron-builder --win dir

EXE="dist/win-unpacked/$NAME.exe"
"$RCEDIT" "$(wslpath -w "$EXE")" \
  --set-icon "$(wslpath -w build/icon.ico)" \
  --set-file-version "$VERSION" \
  --set-product-version "$VERSION" \
  --set-version-string ProductName "$NAME" \
  --set-version-string FileDescription "$NAME" \
  --set-version-string CompanyName "$NAME" \
  --set-version-string LegalCopyright "Copyright (c) 2026 Taanviir" \
  --set-version-string OriginalFilename "$NAME.exe" \
  --set-version-string InternalName "$NAME"

# The release zip holds a single "$NAME" folder, so it extracts cleanly anywhere.
python3 -I - "$NAME" <<'PY'
import os, sys, zipfile
name = sys.argv[1]
with zipfile.ZipFile(f'dist/{name}-win-x64.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for root, _, files in os.walk('dist/win-unpacked'):
        for f in files:
            full = os.path.join(root, f)
            z.write(full, os.path.join(name, os.path.relpath(full, 'dist/win-unpacked')))
PY
ls -l dist/*.zip
