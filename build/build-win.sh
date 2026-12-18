#!/usr/bin/env bash
# Builds the Windows app from WSL into "dist/Paperview RS", and zips it for release.
# cargo-xwin cross-compiles with the MSVC toolchain's headers and libraries; Windows' own
# rcedit.exe, run through WSL interop, stamps the icon and version into the exe.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="Paperview RS"
EXE_NAME="paperview-rs.exe"
TARGET=x86_64-pc-windows-msvc

RCEDIT=target/rcedit/rcedit-x64.exe
RCEDIT_SHA256=3e7801db1a5edbec91b49a24a094aad776cb4515488ea5a4ca2289c400eade2a
if [ ! -f "$RCEDIT" ]; then
  mkdir -p "$(dirname "$RCEDIT")"
  curl -sSL -o "$RCEDIT" https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe
  chmod +x "$RCEDIT"
fi
echo "$RCEDIT_SHA256  $RCEDIT" | sha256sum -c --quiet || { rm -f "$RCEDIT"; echo "rcedit download does not match the pinned hash" >&2; exit 1; }

# Typst's stack switching (psm) and the TLS library build C for Windows, which needs
# clang-cl and lld-link. Without root, unpack the clang, lld and llvm packages into
# ~/.local/llvm21 (see README.md); a system clang works too.
LLVM="${LLVM_DIR:-$HOME/.local/llvm21}"
if [ -d "$LLVM/bin" ]; then
  export PATH="$LLVM/bin:$PATH"
  export LD_LIBRARY_PATH="$LLVM/usr/lib/x86_64-linux-gnu:$LLVM/usr/lib/llvm-21/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
command -v clang-cl >/dev/null || { echo "clang-cl not found. See README.md, Development." >&2; exit 1; }

VERSION=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)

cargo xwin build --release --target "$TARGET" --no-default-features

OUT="dist/$NAME"
rm -rf dist
mkdir -p "$OUT/wsl"
cp "target/$TARGET/release/$EXE_NAME" "$OUT/"
chmod +x "$OUT/$EXE_NAME"
cp build/wsl/paperview-rs "$OUT/wsl/"
cp build/windows/uninstall.ps1 "$OUT/"

"$RCEDIT" "$(wslpath -w "$OUT/$EXE_NAME")" \
  --set-icon "$(wslpath -w build/icon.ico)" \
  --set-file-version "$VERSION" \
  --set-product-version "$VERSION" \
  --set-version-string ProductName "$NAME" \
  --set-version-string FileDescription "$NAME" \
  --set-version-string CompanyName "$NAME" \
  --set-version-string LegalCopyright "Copyright (c) 2026 Taanviir" \
  --set-version-string OriginalFilename "$EXE_NAME" \
  --set-version-string InternalName "$NAME"

# The release zip holds a single "$NAME" folder, so it extracts cleanly anywhere.
python3 -I - "$NAME" <<'PY'
import os, sys, zipfile
name = sys.argv[1]
zipname = 'dist/' + name.replace(' ', '-') + '-win-x64.zip'
with zipfile.ZipFile(zipname, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for root, _, files in os.walk(f'dist/{name}'):
        for f in files:
            full = os.path.join(root, f)
            z.write(full, os.path.relpath(full, 'dist'))
print(zipname)
PY
