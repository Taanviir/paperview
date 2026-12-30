#!/bin/sh
# build.sh NAME TO: makes TO/NAME.exe from NAME.c, unless it's newer than that.
set -eu
c="$(dirname "$0")/$1.c"; exe="$2/$1.exe"
[ "$exe" -nt "$c" ] || "$HOME/.local/blood-win/bin/clang" --target=x86_64-pc-windows-msvc -municode -O2 -D_WIN32_WINNT=0x0A00 -D_CRT_SECURE_NO_WARNINGS -fuse-ld=lld "$c" -o "$exe" -luser32 -lgdi32 -lpsapi -lole32 -loleaut32 -luiautomationcore
