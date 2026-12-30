#!/bin/sh
# Builds dist/Paperview.exe. Set up the toolchain once with build/toolchain/windows-sdk.sh.
set -eu
cd "$(dirname "$0")/.."
[ -n "${PAPERVIEW_LOCKED:-}" ] || exec build/locked.sh build/build-win.sh "$@"
export PATH="$HOME/.local/llvm21/bin:$HOME/.blood/bin:$PATH"
export BLOOD_CC="$HOME/.local/blood-win/bin/clang"
mkdir -p dist
version=$(sed -n 's/^pub const VERSION: str = "\(.*\)"$/\1/p' app/news.blood)
grep -q "^    version: \"$version\"$" app/package.blood || { echo "app/package.blood and app/news.blood have different versions" >&2; exit 1; }
blood build paperview.main --target x86_64-pc-windows-msvc -o dist/Paperview.exe --symbols "$@"
# What build/where.py reads to say where a crash was. It has to be from the very build people get.
mkdir -p dist/symbols
mv dist/Paperview.pdb "dist/symbols/Paperview-$version.pdb"

# Blood links a console program, and Windows opens a terminal beside one of those. This marks it as
# a windowed one: the subsystem in its header goes from 3 to 2.
python3 -I - dist/Paperview.exe <<'PY'
import struct, sys
with open(sys.argv[1], "r+b") as f:
    f.seek(0x3c)
    at = struct.unpack("<I", f.read(4))[0]
    f.seek(at)
    assert f.read(4) == b"PE\0\0"
    f.seek(at + 24 + 68)
    assert struct.unpack("<H", f.read(2))[0] in (2, 3)
    f.seek(at + 24 + 68)
    f.write(struct.pack("<H", 2))
PY
