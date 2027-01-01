#!/bin/bash
# Builds dist/linux: the program in a folder, and from it the AppImage, the .deb and the .rpm. Set up the
# toolchain once with build/toolchain/linux-libs.sh.
set -eu
cd "$(dirname "$0")/.."
[ -n "${PAPERVIEW_LOCKED:-}" ] || exec build/locked.sh build/build-linux.sh "$@"
w="$HOME/.local/paperview-linux"; lib=/usr/lib/paperview
export PATH="$HOME/.local/llvm21/bin:$HOME/.blood/bin:$PATH" BLOOD_CC="$w/cc"
version=$(sed -n 's/^pub const VERSION: str = "\(.*\)"$/\1/p' app/news.blood)
mkdir -p dist/linux; out="$PWD/dist/linux"

# Blood builds again when its C compiler changes, so what the patch is counts as part of it.
{ cat build/toolchain/clang-linux; sha256sum build/toolchain/linux-window.patch | sed 's/^/# /'; } > "$w/cc.new"
if cmp -s "$w/cc.new" "$w/cc"; then rm "$w/cc.new"; else chmod +x "$w/cc.new"; mv "$w/cc.new" "$w/cc"; fi
cp build/toolchain/linux-window.patch "$w/"
"$w/with" "$HOME/.blood/bin/blood" build paperview.main -o dist/linux/paperview --symbols "$@"

rm -rf "$out/tree"
app="$out/tree$lib"
mkdir -p "$app/lib" "$out/tree/usr/bin" "$out/tree/usr/share/applications" "$out/tree/usr/share/icons/hicolor/scalable/apps" "$out/tree/usr/share/icons/hicolor/256x256/apps"
mv "$out/paperview" "$app/paperview"
bash build/linux-parts.sh "$app/lib"
cp "$w/root/usr/lib/x86_64-linux-gnu/libwgpu_native.so" "$app/lib/"
mkdir -p dist/symbols
nm --defined-only "$app/paperview" | grep -i " [tw] " | sort | gzip -9 > "dist/symbols/Paperview-$version-linux.gz"
strip "$app/paperview" "$app/lib/libwgpu_native.so"
{
    echo "Paperview $version"; echo; cat LICENSE
    for f in build/licenses/*.txt; do printf '\n\n---- %s ----\n\n' "$(basename "$f" .txt)"; cat "$f"; done
} > "$app/LICENSES.txt"
ln -s ../lib/paperview/paperview "$out/tree/usr/bin/paperview"
cp build/linux/paperview.desktop "$out/tree/usr/share/applications/"
cp build/icon.svg "$out/tree/usr/share/icons/hicolor/scalable/apps/paperview.svg"
python3 -I - app/icon.ico "$out/tree/usr/share/icons/hicolor/256x256/apps/paperview.png" <<'PY'
import struct, sys
d = open(sys.argv[1], "rb").read()
for i in range(struct.unpack("<H", d[4:6])[0]):
    n, at = struct.unpack("<II", d[6 + i * 16 + 8:6 + i * 16 + 16])
    if d[6 + i * 16] == 0 and d[at:at + 4] == b"\x89PNG": open(sys.argv[2], "wb").write(d[at:at + n])
PY
find "$out/tree" -type d -exec chmod 755 {} +
say="Opens Word documents, PDFs, Excel spreadsheets, PowerPoint slides, pictures, videos and text. You can sign documents and edit PDFs."

# .deb
rm -rf "$out/deb"; mkdir -p "$out/deb"; cp -a "$out/tree/." "$out/deb/"; mkdir "$out/deb/DEBIAN"
cat > "$out/deb/DEBIAN/control" <<C
Package: paperview
Version: $version
Architecture: amd64
Maintainer: Taanviir <Taanviir@users.noreply.github.com>
Homepage: https://paperview.tanvirahmedanas.com/
Section: office
Priority: optional
Installed-Size: $(du -sk "$out/tree" | cut -f1)
Depends: libc6 (>= 2.38), libglib2.0-0t64 | libglib2.0-0, libgdk-pixbuf-2.0-0, libfontconfig1, libfreetype6, libharfbuzz0b, libfribidi0, libxcb1, libxcb-randr0, libxkbcommon0, libwayland-client0, libdbus-1-3, libvulkan1 | libegl1
Recommends: mesa-vulkan-drivers, libwebkit2gtk-4.1-0, gstreamer1.0-plugins-base, gstreamer1.0-plugins-good, gstreamer1.0-libav, xdg-desktop-portal, curl
Suggests: git, fonts-crosextra-carlito, fonts-noto-cjk
Description: Opens documents, slides, spreadsheets, pictures and videos
 $say
C
# Up to 0.10 the command was a link that package made for itself, and takes away as it goes.
link='[ -e /usr/bin/paperview ] || ln -sf ../lib/paperview/paperview /usr/bin/paperview'
printf '#!/bin/sh\n%s\n' "$link" > "$out/deb/DEBIAN/postinst"; chmod 755 "$out/deb/DEBIAN/postinst"
dpkg-deb --root-owner-group -Zxz --build "$out/deb" "$out/Paperview-amd64.deb" > /dev/null

# .rpm
rm -rf "$out/rpm"; mkdir -p "$out/rpm"
cat > "$out/rpm/paperview.spec" <<C
Name: paperview
Version: $version
Release: 1
Summary: Opens documents, slides, spreadsheets, pictures and videos
License: MIT
URL: https://paperview.tanvirahmedanas.com/
AutoReqProv: no
Requires: glib2, gdk-pixbuf2, fontconfig, freetype, harfbuzz, fribidi, libxcb, libxkbcommon, libwayland-client, dbus-libs
Recommends: vulkan-loader, mesa-vulkan-drivers, webkit2gtk4.1, gstreamer1-plugins-base, gstreamer1-plugins-good, gstreamer1-plugin-libav, xdg-desktop-portal, curl
%global __os_install_post %{nil}
%global _build_id_links none
%description
$say
%posttrans
$link
[ ! -d /opt/Paperview ] || find /opt/Paperview -depth -type d -empty -delete
%install
cp -a "$out/tree/." %{buildroot}/
%files
$lib
/usr/bin/paperview
/usr/share/applications/paperview.desktop
/usr/share/icons/hicolor/scalable/apps/paperview.svg
/usr/share/icons/hicolor/256x256/apps/paperview.png
C
rpmbuild --quiet -bb --define "_topdir $out/rpm" --define "_rpmformat 4" --target x86_64 "$out/rpm/paperview.spec"
mv "$out"/rpm/RPMS/x86_64/*.rpm "$out/Paperview-x86_64.rpm"

# AppImage: the same folder behind a small program that mounts it. It uses the desktop's own libraries.
runtime=$(ls "$HOME"/.cache/electron-builder/appimage@*/*/runtimes/runtime-x64 2>/dev/null | head -1)
rm -rf "$out/image"; mkdir -p "$out/image"; cp -a "$out/tree$lib/." "$out/image/"
cp "$out/tree/usr/share/applications/paperview.desktop" "$out/tree/usr/share/icons/hicolor/256x256/apps/paperview.png" "$out/image/"
ln -s paperview.png "$out/image/.DirIcon"; ln -s paperview "$out/image/AppRun"
mksquashfs "$out/image" "$out/image.sqfs" -root-owned -noappend -quiet -comp zstd > /dev/null
cat "$runtime" "$out/image.sqfs" > "$out/Paperview-x86_64.AppImage"; chmod +x "$out/Paperview-x86_64.AppImage"
rm -rf "$out/deb" "$out/rpm" "$out/image" "$out/image.sqfs"
ls -l "$out"/*.AppImage "$out"/*.deb "$out"/*.rpm
