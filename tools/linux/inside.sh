#!/bin/bash
# The part of try-linux.sh that runs without a network, where the libraries look installed.
file=$1; out=$2; shift 2
export HOME=$WORK/home XDG_CONFIG_HOME=$WORK/home/.config XDG_DATA_HOME=$WORK/home/.local/share XDG_CACHE_HOME=$WORK/home/.cache XDG_RUNTIME_DIR=$WORK/run
mkdir -p "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_CACHE_HOME" "$XDG_RUNTIME_DIR"; chmod 700 "$XDG_RUNTIME_DIR"
unset WAYLAND_DISPLAY PULSE_SERVER
export DISPLAY=:$N VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json LIBGL_ALWAYS_SOFTWARE=1 FILE=$file OUT=$out
Xvfb ":$N" -screen 0 1240x1000x24 -nolisten tcp > /dev/null 2>&1 & screen=$!
sleep .6
dbus-run-session -- bash -c '
python3 -W ignore "$ROOT/tools/linux/portal.py" & gdbus wait --session --timeout 5 org.freedesktop.portal.Desktop
openbox > /dev/null 2>&1 & sleep .3
[ "$FILE" = - ] && set_file=() || set_file=("$FILE")
"$EXE" "${set_file[@]}" > "$WORK/log.txt" 2>&1 & P=$!
for i in $(seq 80); do W=$(xdotool search --name Paperview 2> /dev/null | tail -1); [ -n "$W" ] && break; sleep .1; done
[ -n "$W" ] || echo "no window"
sleep .8
for s in "$@"; do v=${s#*:}; case $s in
    wait:*) sleep "$(awk "BEGIN{print $v/1000}")" ;;
    click:*) xdotool mousemove ${v/,/ } click 1; sleep .3 ;;
    double:*) xdotool mousemove ${v/,/ } click --repeat 2 --delay 60 1; sleep .3 ;;
    right:*) xdotool mousemove ${v/,/ } click 3; sleep .3 ;;
    middle:*) xdotool mousemove ${v/,/ } click 2; sleep .3 ;;
    move:*) xdotool mousemove ${v/,/ }; sleep .3 ;;
    drag:*) IFS=, read -r a b c d <<< "$v"; xdotool mousemove $a $b mousedown 1; for q in 1 2 3 4 5; do xdotool mousemove $((a + (c - a) * q / 5)) $((b + (d - b) * q / 5)); sleep .05; done; xdotool mouseup 1; sleep .3 ;;
    key:*) xdotool key "$v"; sleep .2 ;;
    type:*) xdotool type --delay 20 "$v"; sleep .3 ;;
    wheel:*) n=$v; b=5; [ "$n" -lt 0 ] && b=4 && n=$((-n)); xdotool click --repeat "$n" $b; sleep .3 ;;
    run:*) eval "$v"; sleep .3 ;;
    shot:*) import-im7.q16 -window root "$ROOT/.work/shots/$OUT-$v.png" ;;
    *) echo "no such step: $s" ;;
esac; done
kill -0 $P 2> /dev/null && echo "still running, stopped now" || echo ended
pkill -P $$ -f "$EXE"; kill $P 2> /dev/null; sleep .3; kill -9 $P 2> /dev/null
grep -v MESA-EGL "$WORK/log.txt" | tail -5' inside "$@"
kill $screen
