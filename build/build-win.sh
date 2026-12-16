#!/usr/bin/env bash
# Builds the portable Windows exe from WSL.
# electron-builder needs Wine to stamp the icon and version info into the exe, so we
# package unedited, run Windows' own rcedit.exe on it through WSL interop, then wrap it.
set -euo pipefail
cd "$(dirname "$0")/.."

RCEDIT=node_modules/.cache/rcedit/rcedit-x64.exe
if [ ! -f "$RCEDIT" ]; then
  mkdir -p "$(dirname "$RCEDIT")"
  curl -sSL -o "$RCEDIT" https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe
  chmod +x "$RCEDIT"
fi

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
  --set-version-string LegalCopyright "" \
  --set-version-string OriginalFilename "$NAME.exe" \
  --set-version-string InternalName "$NAME"

pnpm exec electron-builder --win portable --prepackaged dist/win-unpacked
ls -l dist/*.exe
