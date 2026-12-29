#!/bin/sh
# Sets up ~/.local/blood-win, the folder Blood builds Windows programs from.
# Needs cargo-xwin, and Clang 21 unpacked in ~/.local/llvm21.
set -eu
p="$HOME/.local/blood-win"; x="$HOME/.cache/cargo-xwin/xwin"; l="$HOME/.local/llvm21"
[ -e "$x/DONE" ] || cargo xwin cache xwin
mkdir -p "$p/bin" "$p/include" "$p/lib/clang" "$p/lib/static-crt"
# Blood lets its packages read only headers in the compiler's own folder, so they are copied there.
[ -d "$p/include/crt" ] || cp -r "$x/crt/include" "$p/include/crt"
for d in ucrt um shared winrt; do [ -d "$p/include/$d" ] || cp -rL "$x/sdk/include/$d" "$p/include/$d"; done
[ -d "$p/lib/clang/21" ] || cp -rL "$l/usr/lib/llvm-21/lib/clang/21" "$p/lib/clang/21"
# Links the C runtime's start-up code in, so the app runs on PCs without VCRUNTIME140.dll.
ln -sf "$x/crt/lib/x86_64/libcmt.lib" "$p/lib/static-crt/msvcrt.lib"
ln -sf "$x/crt/lib/x86_64/libvcruntime.lib" "$p/lib/static-crt/vcruntime.lib"
ln -sf "$x/sdk/lib/ucrt/x86_64/ucrt.lib" "$p/lib/static-crt/libucrt.lib"
cp "$(dirname "$0")/clang-windows" "$p/bin/clang"
cp "$(dirname "$0")/right-to-left.patch" "$(dirname "$0")/shortcuts.patch" "$p/"
