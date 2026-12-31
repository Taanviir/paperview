#!/bin/bash
# folder-free.sh: whether a folder can be deleted while Paperview shows a file from it, or did. On a Windows desktop nobody sees.
#   tools/folder-free.sh [nothing|window|sidebar|look|video]
# VIDEO is a video to use for the last.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
temp=$(cd /mnt/c && wslpath "$(/mnt/c/Windows/System32/cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')")/paperview-free
for how in ${1:-nothing window sidebar look ${VIDEO:+video}}; do
    rm -rf "${temp:?}"; mkdir -p "$temp/held"; echo hello > "$temp/held/a.txt"
    file=a.txt; [ "$how" = video ] && { cp "$VIDEO" "$temp/held/a.mp4"; file=a.mp4; }
    steps=(wait:9000); [ "$how" = video ] && steps=(wait:9000); [ "$how" = sidebar ] && steps=(ctrl:66 wait:9000)
    [ "$how" = nothing ] && { (cd /mnt/c && /mnt/c/Windows/System32/cmd.exe /c "rmdir /s /q $(wslpath -w "$temp/held")" > /dev/null 2>&1 < /dev/null) || true; [ -d "$temp/held" ] && echo "This test cannot delete folders at all" || echo "nothing open: ok, deleted"; continue; }
    (LOOK=$([ "$how" = look ] || [ "$how" = video ] && echo 1 || true) IN=$(wslpath -w "$temp/held") "$root/tools/try-windows.sh" "$temp/held/$file" free "${steps[@]}" < /dev/null > /dev/null 2>&1) & run=$!
    sleep 7
    (cd /mnt/c && /mnt/c/Windows/System32/cmd.exe /c "rmdir /s /q $(wslpath -w "$temp/held")" > /dev/null 2>&1 < /dev/null) || true
    [ -d "$temp/held" ] && echo "$how: NOT OK, Windows won't delete it" || echo "$how: ok, deleted"
    wait $run || true
done
rm -rf "${temp:?}"
