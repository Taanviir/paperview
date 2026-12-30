#!/bin/sh
# Installs Paperview on Linux, or updates it.
#
#   curl -fsSL https://taanviir.github.io/paperview/install.sh | sh
#
# It gets the newest version from GitHub, checks that it arrived whole, and installs it:
#   - on Ubuntu, Debian and Mint, the .deb with apt
#   - on Fedora, the .rpm with dnf
#   - anywhere else, or without sudo, the AppImage in ~/.local/bin
# apt and dnf ask for your password. Nothing about you is sent.
set -eu

from=https://github.com/Taanviir/paperview/releases/latest/download
page=https://github.com/Taanviir/paperview/releases/latest

cannot() { printf '\n%s\nNothing was installed.\n\n' "$1" >&2; exit 1; }
stop() {
  printf '\n%s\n' "$1" >&2
  printf 'Or download it yourself: %s\n\n' "$page" >&2
  exit 1
}

# Everything is in here, so that half a script does nothing.
main() {
  [ "$(uname -s)" = Linux ] || cannot "This is for Linux. For Windows, see https://taanviir.github.io/paperview/"
  [ "$(uname -m)" = x86_64 ] || cannot "Paperview needs a 64-bit Intel or AMD computer. This one is $(uname -m)."
  libc=$(getconf GNU_LIBC_VERSION 2>/dev/null | sed 's/glibc 2\.//')
  [ "${libc:-0}" -ge 38 ] || cannot "This Linux is too old for Paperview. It needs Ubuntu 24.04, Debian 13, Fedora 39 or anything newer."
  command -v curl >/dev/null || cannot "This needs curl, which isn't installed."

  temp=$(mktemp -d)
  trap 'rm -rf "$temp"' EXIT
  trap 'exit 1' INT TERM
  chmod 755 "$temp"  # apt reads the file as a user of its own.

  root=
  if [ "$(id -u)" != 0 ]; then command -v sudo >/dev/null && root=sudo || root=none; fi
  if [ "$root" != none ] && command -v apt-get >/dev/null; then file=Paperview-amd64.deb
  elif [ "$root" != none ] && command -v dnf >/dev/null; then file=Paperview-x86_64.rpm
  else file=Paperview-x86_64.AppImage; fi

  # What the newest version is, and the checksum of its files.
  curl -fsSL "$from/latest-linux.yml" -o "$temp/about" || stop "GitHub couldn't be reached. Check your internet connection and try again."
  version=$(sed -n 's/^version: //p' "$temp/about")
  wanted=$(grep -A1 "url: $file\$" "$temp/about" | sed -n 's/.*sha512: //p' | base64 -d | od -An -v -tx1 | tr -d ' \n')

  printf '\nPaperview %s\n  Downloading...\n' "$version"
  curl -fsSL "$from/$file" -o "$temp/$file" || stop "The download stopped halfway. Please try again."
  chmod 644 "$temp/$file"

  echo '  Checking the download...'
  got=$(sha512sum "$temp/$file" | cut -d' ' -f1)
  [ -n "$wanted" ] && [ "$got" = "$wanted" ] || stop "The download didn't arrive whole. Please try again."

  case $file in
    *.deb)
      printf '  Installing with apt, which may ask for your password...\n\n'
      $root apt-get install -y "$temp/$file" || stop "apt couldn't install it. Its message is above."
      remove="sudo apt remove paperview" ;;
    *.rpm)
      printf '  Installing with dnf, which may ask for your password...\n\n'
      $root dnf install -y "$temp/$file" || stop "dnf couldn't install it. Its message is above."
      remove="sudo dnf remove paperview" ;;
    *)
      echo '  Installing for you alone, in ~/.local/bin...'
      menu="${XDG_DATA_HOME:-$HOME/.local/share}"
      mkdir -p "$HOME/.local/bin" "$menu/applications" "$menu/icons/hicolor/256x256/apps"
      chmod 755 "$temp/$file"
      # In place of the old one at once, which can be open.
      cp "$temp/$file" "$HOME/.local/bin/.paperview-new"
      mv -f "$HOME/.local/bin/.paperview-new" "$HOME/.local/bin/paperview"
      # Its entry and icon for the menu of apps come from inside it.
      (cd "$temp" && "./$file" --appimage-extract 'paperview.*' >/dev/null)
      cp "$temp/squashfs-root/paperview.png" "$menu/icons/hicolor/256x256/apps/paperview.png"
      sed "s|^Exec=paperview|Exec=\"$HOME/.local/bin/paperview\"|" "$temp/squashfs-root/paperview.desktop" > "$menu/applications/paperview.desktop"
      remove="rm ~/.local/bin/paperview $menu/applications/paperview.desktop" ;;
  esac

  printf '\nDone. Open Paperview from your apps.\nTo remove it: %s\n\n' "$remove"
}

main
