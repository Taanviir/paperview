#!/bin/bash
# speed-windows.sh FILE...: opens each file five times in dist/Paperview.exe on a Windows desktop nobody sees, and says how long until it
# shows, what memory it then uses, and the processor time of two seconds of scrolling. The middle of the five, with the least and the most.
# EXE is another program. Only compare numbers from the same quiet PC, and from windows of the same size.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd); exe=${EXE:-$root/dist/Paperview.exe}
temp=$(cd /mnt/c && wslpath "$(/mnt/c/Windows/System32/cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')")/paperview-try
mkdir -p "$temp"; exec 9> "$HOME/.cache/paperview-try.lock"; flock 9
sh "$root/tools/windows/build.sh" speed "$temp"
cp "$exe" "$temp/Paperview Trial.exe"
export LOCALAPPDATA="$(wslpath -w "$temp/home")" APPDATA="$(wslpath -w "$temp/home")" WSLENV="${WSLENV:+$WSLENV:}LOCALAPPDATA:APPDATA"
data="$temp/home/Paperview Trial"
for round in 1 2 3 4 5; do for f in "$@"; do
    rm -rf "${temp:?}/home/Paperview Trial"; mkdir -p "$data"
    printf '{"set_up":true,"brought":true,"sidebar":false,"theme":"light","scale":1.25,"inside":[1100.8,820.8],"place":[50,20,1395,1073,0]}' > "$data/settings.json"
    echo "$(basename "$f")|$(cd "$temp" && timeout 80 ./speed.exe - "$(wslpath -w "$temp/Paperview Trial.exe")" "$(wslpath -w "$(realpath "$f")")" 9>&- | tr -d '\r')"
done; done | python3 -I -c '
import re, statistics, sys
all = {}
for line in sys.stdin:
    name, said = line.strip().split("|", 1)
    v = dict(re.findall(r"(\w+) (\d+)", said))
    if "shown" in v: all.setdefault(name, []).append(v)
    else: print(name, "failed:", said)
for name, runs in all.items():
    n = lambda k: [int(r[k]) for r in runs]
    say = lambda k, u: f"{statistics.median(n(k)):.0f} {u} ({min(n(k))} to {max(n(k))})"
    print(name + ": shows after", say("shown", "ms") + ", memory", say("memory", "MB") + ", scrolling", say("scroll", "ms"))'
