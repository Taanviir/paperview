#!/bin/bash
# try-windows.sh FILE|- OUT STEP...: uses dist/Paperview.exe on a Windows desktop nobody sees, from WSL.
#
#   tools/try-windows.sh ~/a.docx settings ctrl:188 wait:700 shot:1    (188 is the comma: Settings) makes .work/shots/settings-1.png
#
# Steps, in pixels of the window and with Windows' key numbers:
#   wait:MS size:W,H click:X,Y double:X,Y right:X,Y middle:X,Y middrag:X,Y,X,Y hover:X,Y drag:X,Y,X,Y draw:X,Y;X,Y;... wheel:X,Y,DELTA pinch:X,Y,DELTA,TIMES type:TEXT
#   key:N ctrl:N shift:N alt:N both:N (Ctrl+Shift) shot:NAME close
#   lag:TEXT (Ctrl+F, then TEXT: when the window froze and when it changed, in ms)
#   names (what a screen reader is told) windows (what's open)
# IN is a Windows folder to start it in, as File Explorer does with that of the file. LOOK=1 shows the file in quick look, and WITH=--sign or --edit starts on it as quick look asks for. EXE is another program to try. THEME is light or dark. KEEP=1 goes on with the settings of the last try.
# Don't use Ctrl+C, X or V: the clipboard is the real one.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd); exe=${EXE:-$root/dist/Paperview.exe}
temp=$(cd /mnt/c && wslpath "$(/mnt/c/Windows/System32/cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')")/paperview-try
file=$1 out=$2; shift 2
mkdir -p "$temp/home" "$root/.work/shots"
exec 9> "$HOME/.cache/paperview-try.lock"; flock 9
sh "$root/tools/windows/build.sh" drive "$temp"
# Only a copy with this name keeps its settings apart from those of the installed Paperview.
cp "$exe" "$temp/Paperview Trial.exe"
data="$temp/home/Paperview Trial"
if [ -z "${KEEP:-}" ]; then
    rm -rf "${temp:?}/home/Paperview Trial"; mkdir -p "$data"
    printf '{"set_up":true,"brought":true,"sidebar":false,"theme":"%s","version":"%s"}' "${THEME:-light}" "$(sed -n 's/^pub const VERSION: str = "\(.*\)"$/\1/p' "$root/app/news.blood")" > "$data/settings.json"
fi
[ "$file" = - ] || file=$(wslpath -w "$(realpath "$file")")
[ -z "${WITH:-}" ] || file="$file\" \"$WITH"
[ -z "${LOOK:-}" ] || file="--look\" \"$file"
steps=(); for s in "$@"; do case $s in shot:*) steps+=("shot:$(wslpath -w "$temp")\\$out-${s#shot:}.bmp");; *) steps+=("$s");; esac; done
export LOCALAPPDATA="$(wslpath -w "$temp/home")" APPDATA="$(wslpath -w "$temp/home")" PV_IN="${IN:-}" WSLENV="${WSLENV:+$WSLENV:}LOCALAPPDATA:APPDATA:PV_IN"
(cd "$temp" && timeout 55 ./drive.exe "$(wslpath -w "$temp/Paperview Trial.exe")" "$file" "${steps[@]}" 2>&1 | tr -d '\r') || true
for b in "$temp/$out"-*.bmp; do [ -e "$b" ] && python3 -I "$root/tools/png.py" "$b" "$root/.work/shots/$(basename "$b" .bmp).png" && rm "$b"; done
