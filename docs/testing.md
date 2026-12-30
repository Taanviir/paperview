# Trying Paperview

The tests check the logic. These tools use the real app where nobody sees it, and take pictures. Look at the pictures.

They need the setup in [Development](development.md). Pictures go to `.work/shots/`, which Git ignores.

## On Linux

```bash
build/build-linux.sh
tools/try-linux.sh ~/report.docx settings key:ctrl+comma wait:700 shot:1
```

It runs on a screen of its own with fresh settings and no internet. The steps are listed at the top of [tools/try-linux.sh](../tools/try-linux.sh). To see what happens after a crash, use `run:'kill -SEGV $P'`. Several can run at once with `N=101`, `N=102` and so on. It also needs Xvfb, openbox, xdotool and ImageMagick, which `linux-libs.sh` gets.

## On Windows, from WSL

```bash
build/build-win.sh
tools/try-windows.sh ~/report.docx settings ctrl:188 wait:700 shot:1
```

It runs on a hidden desktop, as `Paperview Trial.exe` with fresh settings of its own, in `%TEMP%\paperview-try`. Some things behave differently there: dragging files in and out, the clipboard, which is the real one, and the shape of the mouse pointer.

A trial copy with agents switched on would connect the real ones on that PC. Leave them off, or give it a `connected.json` that matches the build: `agents/connected.json` with no `places`, and `exe`, `version` and `setup` as `pkg/agents/connect.blood` works them out.

## What to try

After a change, at least: the thing itself, in light and dark; the same with nothing in it and with a long name; Esc, Enter and Tab; Ctrl+Z after it; and what's beside it on the screen.

For something that opens files, try a broken file, an empty one, and one of the largest you have.

## Speed and memory

```bash
tools/speed-windows.sh ~/long.pdf ~/big.xlsx
```

Only compare numbers from the same quiet PC, before and after a change. 0.11.0 on the maintainer's PC: a short Word file 0.28 s and 165 MB, a PDF of 756 pages 0.29 s and 191 MB, a large spreadsheet 0.30 s and 145 MB, a 50 MB log 0.36 s and 195 MB.

## Updating from one version to the next

```bash
git worktree add ../old v0.11.0
# build it there: build/build-win.sh, then build/installer.sh /tmp/old
build/installer.sh /tmp/new
tools/rehearse-update.py /tmp/old/Trial-Setup.exe /tmp/new/Trial-Setup.exe
```

It installs beside the real Paperview, under the name Paperview Trial, and takes itself away. It does run installers, so ask the owner of the PC first.
