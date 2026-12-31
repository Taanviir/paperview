#!/bin/bash
# try-linux.sh FILE|- OUT STEP...: uses the Linux build on a screen nobody sees.
#
#   tools/try-linux.sh ~/a.docx settings key:ctrl+comma wait:700 shot:1    makes .work/shots/settings-1.png
#
# Steps, in pixels of the screen, which is 1240 by 1000:
#   wait:MS click:X,Y double:X,Y right:X,Y middle:X,Y move:X,Y drag:X,Y,X,Y wheel:TURNS (below 0 is up) key:NAME (as xdotool names them) type:TEXT shot:NAME
#   F keys go by their number, key:67 for F1 to key:76 for F10 and key:95 for F11: by name, Alt comes with them
#   run:COMMAND, where $P is Paperview's process. A crash is run:'kill -SEGV $P'.
# EXE is another program to try. THEME is light or dark. KEEP=1 goes on with the settings of the last try. PICK is the file its
# dialogs choose. N, 100 by default, is the screen: give each of several at once its own.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
export ROOT=$root N=${N:-100} EXE=${EXE:-$root/dist/linux/tree/usr/lib/paperview/paperview} WORK=$root/.work/try-linux/${N:-100}
[ -x "$EXE" ] || { echo "There's no $EXE. Run build/build-linux.sh first." >&2; exit 1; }
[ "$1" = - ] || set -- "$(realpath "$1")" "${@:2}"
data=$WORK/home/.local/share/Paperview
if [ -z "${KEEP:-}" ]; then
    rm -rf "${WORK:?}"; mkdir -p "$data"
    printf '{"set_up":true,"brought":true,"sidebar":false,"theme":"%s","version":"%s"}' "${THEME:-light}" "$(sed -n 's/^pub const VERSION: str = "\(.*\)"$/\1/p' "$root/app/news.blood")" > "$data/settings.json"
fi
mkdir -p "$root/.work/shots" "$WORK/out"
timeout 100 unshare -Urn "$HOME/.local/paperview-linux/with" bash "$root/tools/linux/inside.sh" "$@"
