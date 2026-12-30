#!/bin/bash
# Gets what the Linux build needs into ~/.local/paperview-linux, about 1.5 GB. Nothing is installed: `with`
# in there runs a command where those packages only look installed. For Ubuntu and Debian.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
L="$HOME/.local/paperview-linux"; llvm="$HOME/.local/llvm21"
mkdir -p "$L/debs" "$L/root/usr/include/pv-arch" "$L/root/usr/include/clang21"
cd "$L"

apt-get -s install --no-install-recommends libwayland-dev libfreetype-dev libharfbuzz-dev libfribidi-dev libfontconfig-dev \
    libxkbcommon-dev libxcb1-dev libxcb-randr0-dev libdbus-1-dev libgdk-pixbuf-2.0-dev libwebkit2gtk-4.1-dev libgstreamer1.0-dev \
    libgstreamer-plugins-base1.0-dev gstreamer1.0-plugins-good gstreamer1.0-libav xvfb xdotool openbox xclip imagemagick \
    fonts-liberation fonts-noto-core fonts-wqy-microhei | awk '/^Inst/{print $2}' > pkgs.txt
(cd debs && xargs -a ../pkgs.txt -n 40 -P 4 apt-get download -q)
find debs -name '*.deb' -print0 | xargs -0 -P 8 -I{} dpkg-deb -x {} root

# The version of wgpu-native the toolkit is written for.
if [ ! -f root/usr/include/webgpu/webgpu.h ]; then
    curl -sfL https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip -o wgpu.zip
    mkdir -p wgpu && python3 -I -m zipfile -e wgpu.zip wgpu
    mkdir -p root/usr/include/webgpu && cp -r wgpu/include/webgpu/. root/usr/include/webgpu/
    cp wgpu/lib/libwgpu_native.so root/usr/lib/x86_64-linux-gnu/
fi

# Blood takes headers only from /usr/include.
for a in glib-2.0 dbus-1.0 graphene-1.0 gstreamer-1.0; do
    for from in "root/usr/lib/x86_64-linux-gnu/$a/include" "/usr/lib/x86_64-linux-gnu/$a/include"; do
        if [ -d "$from" ]; then cp -r "$from/." root/usr/include/pv-arch/; break; fi
    done
done
cp -rL "$("$llvm/bin/clang" -print-resource-dir)/." root/usr/include/clang21/

cat > with <<'S'
#!/bin/bash
# with COMMAND...: runs it where the packages in root/ look installed. Nothing outside this changes.
L=$HOME/.local/paperview-linux
exec unshare -Urm --map-root-user bash -c '
L=$0; for d in bin include lib/x86_64-linux-gnu libexec share; do [ -d $L/root/usr/$d ] && mount -t overlay overlay -o userxattr,lowerdir=$L/root/usr/$d:/usr/$d /usr/$d || echo "no $d" >&2; done
[ -d $L/root/etc ] && mount -t overlay overlay -o userxattr,lowerdir=$L/root/etc:/etc /etc
exec "$@"' "$L" "$@"
S
chmod +x with
echo "Ready. Now build with build/build-linux.sh"
