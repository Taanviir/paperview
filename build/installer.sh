#!/bin/sh
# Makes dist/Paperview-Blood-Setup.exe and the zip that runs without installing, from dist/Paperview.exe.
set -eu
cd "$(dirname "$0")/.."
version=$(sed -n 's/^pub const VERSION: str = "\(.*\)"$/\1/p' app/news.blood)
nsis=$(ls -d "$HOME"/.cache/electron-builder/nsis-3.0.4.1/*/ | head -1)
{
  echo "Paperview $version"; echo; cat LICENSE
  for f in build/licenses/*.txt; do printf '\n\n---- %s ----\n\n' "$(basename "$f" .txt)"; cat "$f"; done
  printf '\n\n---- WebView2 loader ----\n\n'; cat pkg/webview/win/webview2/LICENSE.txt
} > dist/LICENSES.txt
python3 -I build/installer-types.py dist
NSISDIR="$nsis" "$nsis/linux/makensis" -V2 -WX "-DVERSION=$version" "-DDIST=$PWD/dist" "-DOUT=$PWD/dist/Paperview-Blood-Setup.exe" build/installer.nsi
python3 -I - "$version" <<'PY'
import zipfile
with zipfile.ZipFile("dist/Paperview-Blood-portable.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.write("dist/Paperview.exe", "Paperview Blood/Paperview Blood.exe")
    z.write("dist/LICENSES.txt", "Paperview Blood/LICENSES.txt")
    z.write("build/wsl/paperview", "Paperview Blood/wsl/paperview")
PY
ls -l dist/Paperview-Blood-Setup.exe dist/Paperview-Blood-portable.zip
