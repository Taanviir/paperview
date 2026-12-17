#!/usr/bin/env bash
# Installs the build in "dist/Paperview RS" for the current Windows user, through WSL interop.
set -euo pipefail
cd "$(dirname "$0")/.."
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(wslpath -w build/windows/install.ps1)" -Source "$(wslpath -w "dist/Paperview RS")"
