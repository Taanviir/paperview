#!/bin/bash
# site-picture.sh OUT [STEP...]: the website in WebKit on a screen nobody sees, as .work/shots/OUT-NAME.png.
#
#   tools/site-picture.sh site wait:1500 js:"document.querySelectorAll('.files button')[2].click()" wait:900 shot:budget
#
# Steps: js:CODE wait:MS shot:NAME. WIDTH and HEIGHT are the window's, 1280 by 900 by default: HEIGHT=2600 shows the whole page. DARK=1 is for someone who has dark on. AGENT is what the browser says it is. PAGE is another page of the site, and SITE another folder. It says what goes wrong in the page's scripts.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd); out=$1; shift; mkdir -p "$root/.work/shots"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp -r "${SITE:-$root/site}/." "$work/"; cp "$root/build/icon.svg" "$work/favicon.svg"
export ROOT=$root WORK=$work OUT=$out N=${N:-140}
mkdir -p "$work/home"
timeout 90 unshare -Urn "$HOME/.local/paperview-linux/with" bash -c 'export HOME=$WORK/home; ip link set lo up 2>/dev/null; Xvfb ":$N" -screen 0 1600x1400x24 -nolisten tcp >/dev/null 2>&1 & x=$!; sleep .6
unset WAYLAND_DISPLAY; export DISPLAY=:$N LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 GDK_BACKEND=x11
dbus-run-session -- python3 -W ignore "$ROOT/tools/linux/site.py" "$@"; kill $x' in "$@" 2>&1 | grep -v "MESA\|dconf\|dbus-daemon\|SpiRegistry\|^TU:\|Gtk-WARNING\|^$" || true
