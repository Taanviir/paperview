#!/bin/sh
# Makes dist/Paperview-Setup.exe and the zip that runs without installing, from dist/Paperview.exe.
# With a folder, only an installer in there, under the name of the update test.
set -eu
cd "$(dirname "$0")/.."
version=$(sed -n 's/^pub const VERSION: str = "\(.*\)"$/\1/p' app/news.blood)
nsis=$(ls -d "$HOME"/.cache/electron-builder/nsis-3.0.4.1/*/ | head -1)
{
  echo "Paperview $version"; echo; cat LICENSE
  for f in build/licenses/*.txt; do printf '\n\n---- %s ----\n\n' "$(basename "$f" .txt)"; cat "$f"; done
  printf '\n\n---- WebView2 loader ----\n\n'; cat pkg/webview/win/webview2/LICENSE.txt
} > dist/LICENSES.txt
if [ $# = 1 ]; then
  mkdir -p "$1"; to=$(cd "$1" && pwd)
  python3 -I build/installer-types.py "$to" "Paperview Trial"
  cp dist/Paperview.exe dist/LICENSES.txt "$to/"
  NSISDIR="$nsis" "$nsis/linux/makensis" -V2 -WX "-DVERSION=$version" "-DAPP=Paperview Trial" -DID=paperview-trial "-DDIST=$to" "-DOUT=$to/Trial-Setup.exe" build/installer.nsi
  exit
fi
python3 -I build/installer-types.py dist Paperview
NSISDIR="$nsis" "$nsis/linux/makensis" -V2 -WX "-DVERSION=$version" "-DDIST=$PWD/dist" "-DOUT=$PWD/dist/Paperview-Setup.exe" build/installer.nsi
python3 -I - "$version" <<'PY'
import zipfile
with zipfile.ZipFile("dist/Paperview-portable.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.write("dist/Paperview.exe", "Paperview/Paperview.exe")
    z.write("dist/LICENSES.txt", "Paperview/LICENSES.txt")
    z.write("build/wsl/paperview", "Paperview/wsl/paperview")
PY
ls -l dist/Paperview-Setup.exe dist/Paperview-portable.zip
