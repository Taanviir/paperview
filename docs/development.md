# Development

Paperview is written in [Blood](https://blood-lang.org). It's built in WSL or on Linux, for both Windows and Linux.

[Testing](testing.md) is about trying the app, [Making a release](releasing.md) about publishing it, and [What Paperview is, and isn't](design.md) about what belongs in it.

## Why Blood

Up to 0.10, Paperview was an Electron app. Each copy carried its own browser, ran as five processes, and read documents with JavaScript libraries. Blood builds one program for Windows and Linux, so Paperview now reads and draws the files with code in this repository. The [README](../README.md#what-it-is) has what that changed in size, speed and memory.

It has a price. Blood is young, so we patch its window toolkit (see below), and what a library used to do, such as laying out a Word document, is ours to write and fix.

The last Electron version is [0.10.0](https://github.com/Taanviir/paperview/tree/v0.10.0).

## Setup

This is for Ubuntu 24.04 or newer, in WSL or not. Other systems can work, but the scripts don't know them.

```bash
sudo apt install curl patch pkg-config rpm squashfs-tools 7zip python3-gi
```

You need [Blood](https://blood-lang.org), and Clang 21 unpacked in `~/.local/llvm21`: the Debian packages `clang-21`, `libclang-common-21-dev`, `libclang-cpp21`, `libclang1-21`, `libllvm21`, `lld-21`, `llvm-21` and `llvm-21-linker-tools` from [apt.llvm.org](https://apt.llvm.org), each with `dpkg-deb -x PACKAGE.deb ~/.local/llvm21`. The build looks in `~/.local/llvm21/bin`, where `clang`, `lld`, `ld.lld`, `lld-link` and `llvm-ar` are links to the ones ending in `-21` in `../usr/bin`. `workspace.blood` says which version of Blood the project uses, and `blood toolchain install VERSION` gets it.

To build for Windows, get [Rust](https://rustup.rs), then `cargo install cargo-xwin`, and the Windows SDK once. The Windows tools in `tools/` need this too:

```bash
build/toolchain/windows-sdk.sh
```

To build for Linux, get the libraries once. They take about 1.5 GB in `~/.local/paperview-linux`, and nothing is installed:

```bash
build/toolchain/linux-libs.sh
```

To make the installer and the AppImage, get their tools once:

```bash
build/toolchain/pack-tools.sh
```

## Our changes to Blood

Blood's window lacks a few things Paperview needs. Five patches in `build/toolchain/` add them. A build applies them to copies of Blood's files, and stops when one no longer fits.

- `right-to-left.patch` is for Windows, where Blood draws Arabic and Hebrew back to front ([anomalyco/blood#2076](https://github.com/anomalyco/blood/issues/2076)). After changing it, run `windows-sdk.sh` again, since the build uses the copy that makes.
- `shortcuts.patch` is for Windows too. With it, shortcuts such as Ctrl+, work on keyboards for Arabic, Russian and other scripts. It also needs `windows-sdk.sh` after a change.
- `newest.patch` is for Windows. While frames follow each other, it takes in the mouse just before the next one is drawn, so what's dragged stays closer to the hand.
- `pictures.patch` is for Windows. It skips clearing a picture's memory that's written over whole anyway, which makes scrolling sheets and code cheaper.
- `linux-window.patch` is for Linux. It adds Arabic, Hebrew and Chinese in the app's own words, video frames, dragging files in and out, F11 and Ctrl+Q reaching the app, and the bar in place of the title bar. After a change in it, Blood builds everything again, which takes a few minutes.

Drop a part once Blood does it.

## Moving to a newer Blood

1. Change the version in `workspace.blood`, get it with `blood toolchain install VERSION`, and run `blood pkg update`.
2. Run `blood check` and fix what it refuses. Blood's release notes list what changed.
3. Build for Windows and Linux. If a patch no longer fits, first see whether Blood does that part now. Then fit the rest to the new file.
4. Run every package's tests: `for p in app pkg/*; do blood test $p; done`
5. Open a folder with Arabic and Chinese file names, a video and an email, on Windows and on Linux. The tests don't cover what the patches do.

## Commands

| Command | What it does |
| --- | --- |
| `blood check` | Checks the code without building it. |
| `blood test app` | Runs the app's tests. `blood test pkg/word` runs one package's. |
| `build/build-win.sh` | Makes `dist/Paperview.exe`. |
| `build/installer.sh` | Makes the installer and the zip in `dist/` from that. With a folder after it, it makes an installer for the update test there. |
| `build/build-linux.sh` | Makes the AppImage, the .deb and the .rpm in `dist/linux/`. |
| `~/.local/paperview-linux/with COMMAND` | Runs a command, such as the Linux build, where those libraries look installed. |
| `python3 build/where.py 0.11.0 < report.txt` | Names the functions behind the `+0x…` numbers of a crash in a bug report. Add `linux` after the version for one from Linux. |
| `python3 build/icon.py` | Puts a changed `app/icon.ico` into the app. Its drawings are `build/icon.svg` and `build/icon-small.svg`, which `app/art.blood` has too. |

A build leaves what `where.py` reads in `dist/symbols/`. Keep them with each version you release: see [Making a release](releasing.md#keep-the-map).

Blood keeps finished work in `~/.cache/blood`, so the next build is quicker. That folder can grow to many gigabytes. It's safe to delete when nothing is building. Run `blood pkg fetch` afterwards.

## Layout

| Path | What's in it |
| --- | --- |
| `app/` | The app. `main.blood` runs the window and does the file work, `state.blood` says what clicks and keys change, and `view.blood` draws it. |
| `app/bar.blood`, `tools.blood`, `side.blood`, `dock.blood`, `markup_view.blood`, `menu.blood` | The top bar, the bar over the file, the sidebar, the floating tools, the PDF tools, and menus. |
| `app/screens_tests.blood` | Tries every way through the menus, dialogs and full screen, and checks that unsaved work is never lost. |
| `pkg/pdfpage`, `word`, `slides`, `sheet`, `textpage`, `svgpage` | Read each type of file. |
| `pkg/page`, `paint`, `font`, `layout`, `scancodec` | Pages, and how they turn into pixels. |
| `pkg/pdfpage/gen` | `cmaps.py` makes the tables for Chinese, Japanese and Korean PDFs, from Adobe's files. |
| `pkg/parts` | The zipped files of Word, PowerPoint and Excel, also untidy ones. |
| `pkg/pdfsave` | Writes PDFs, adds to them, and puts their pages in another order. |
| `pkg/letters` | Text in the encodings from before Unicode. `python3 -I pkg/letters/gen/tables.py` makes its tables. |
| `pkg/voice` | Read aloud. |
| `pkg/agents` | What Claude Code, Codex and Pi are told and can ask, and how they're connected. They start Paperview's exe with `--mcp` (`app/agent_server.blood`), which speaks the Model Context Protocol, 2026-07-28 only. It passes requests on through a named pipe to the Paperview that's open, or opens it first. While agents are on, the pipe's name and key are in `agents/link.json` in the app's data folder. |
| `pkg/winshell`, `media`, `webview` | What needs the system: dialogs, the clipboard, printing, running Git and WSL, starting again after a crash, video and music, and web pages. |
| `pkg/formula`, `heic`, `icc`, `inside`, `ole` | Equations, iPhone photos, colour profiles, what emails and zip files hold, and the files of older Office programs. |
| `build/` | The icon, the build and the installer. |
| `tools/` | Trying the app without a window on the screen, timing it, and rehearsing an update: see [Testing](testing.md). |
| `site/` | The website. A push to `main` that changes it publishes it. |

### From a click to the page

1. A click in the list ends in `press_up` (`app/side.blood`), which puts `Todo.OpenPath` on the list of things to do. Nearly everything the user does works this way: `on` in `app/state.blood` changes the state and adds to that list, and never touches files.
2. The loop in `app/main.blood` works through the list. For a file it asks the crew (`app/crew.blood`), threads beside the window's own, which call `open_file` in `app/opening.blood`.
3. That gives the file to the package for its kind, which makes pages of it: words, lines and pictures with their places (`pkg/page`).
4. Back in `main.blood`, `draw_pages` has `pkg/paint` turn the pages in view into pictures, and `app/view.blood` puts those in the window.

Pictures, videos, web pages and spreadsheets part from this after step 2.
