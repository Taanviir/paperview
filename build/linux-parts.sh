#!/bin/bash
# linux-parts.sh FOLDER: makes the libraries that play videos and show web pages.
set -eu
cd "$(dirname "$0")/.."
w="$HOME/.local/paperview-linux"; out="$(mkdir -p "$1" && cd "$1" && pwd)"
make() { # name, source, pkg-config names
    "$w/with" bash -c 'exec "$HOME/.local/llvm21/bin/clang" -resource-dir /usr/include/clang21 -std=gnu23 -O2 -Wall -Wextra -fPIC -shared -fvisibility=default -s -Wl,--as-needed -o "$0" "$1" $(pkg-config --cflags --libs $2)' "$out/libpaperview-$1.so" "$2" "$3"
}
make media pkg/media/linux/media_gst.c "gstreamer-app-1.0 gstreamer-video-1.0"
[ ! -f pkg/webview/linux/webview_gtk.c ] || make webview pkg/webview/linux/webview_gtk.c "webkit2gtk-4.1 gtk+-unix-print-3.0 x11"
