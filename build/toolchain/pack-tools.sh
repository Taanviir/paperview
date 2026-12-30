#!/bin/sh
# Gets what makes the installer for Windows (NSIS) and the start of the AppImage, once, to where the build looks for them. Both are
# electron-builder's, checked against the hashes of the ones 0.11.0 was made with. Needs curl and 7z.
set -eu
from=https://github.com/electron-userland/electron-builder-binaries/releases/download
to="$HOME/.cache/electron-builder"
temp=$(mktemp -d); trap 'rm -rf "$temp"' EXIT
get() {
    curl -fsSL "$from/$1" -o "$temp/$(basename "$1")"
    echo "$2  $temp/$(basename "$1")" | sha256sum -c --quiet
}
if ! ls -d "$to"/nsis-3.0.4.1/*/ > /dev/null 2>&1; then
    get nsis-3.0.4.1/nsis-3.0.4.1.7z 9877df902530f96357d13a7a31ae2b9df67f48b11ffc9a1700a7c961574ec5fa
    7z x -y -o"$to/nsis-3.0.4.1/nsis" "$temp/nsis-3.0.4.1.7z" > /dev/null
    chmod +x "$to/nsis-3.0.4.1/nsis/linux/makensis"
fi
if ! ls "$to"/appimage@*/*/runtimes/runtime-x64 > /dev/null 2>&1; then
    get appimage@1.0.3/appimage-tools-runtime-20251108.tar.gz 84021a78ee214ae6fd33a2d62a92ba25542dd10bc86bf117a9b2d0bba44e7665
    mkdir -p "$to/appimage@1.0.3/tools"
    tar xzf "$temp/appimage-tools-runtime-20251108.tar.gz" -C "$to/appimage@1.0.3/tools"
fi
echo "NSIS and the AppImage runtime are in $to"
