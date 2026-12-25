# Development

Paperview is written in [Blood](https://blood-lang.org). It's built in WSL, for Windows.

## Setup

Install Blood, Clang 21 unpacked in `~/.local/llvm21`, and cargo-xwin. Then get the Windows SDK once:

```bash
build/toolchain/windows-sdk.sh
```

`workspace.blood` says which version of Blood the project uses.

Run the script again after a change in `build/toolchain/`, since the build uses the copies it makes.

`right-to-left.patch` is there because Blood draws Arabic and Hebrew back to front on Windows ([anomalyco/blood#2076](https://github.com/anomalyco/blood/issues/2076)). The build applies it to Blood's own text file, and stops when it no longer fits. Drop it once Blood has its own fix.

## Commands

| Command | What it does |
| --- | --- |
| `blood check` | Checks the code without building it. |
| `blood test app` | Runs the app's tests. `blood test pkg/word` runs one package's. |
| `build/build-win.sh` | Makes `dist/Paperview.exe`. |
| `build/installer.sh` | Makes the installer and the zip in `dist/` from that. It needs NSIS 3.0.4.1, which it takes from electron-builder's cache in `~/.cache/electron-builder`. |
| `python3 build/icon.py` | Puts a changed `build/icon.ico` into the app. |

## Layout

| Path | What's in it |
| --- | --- |
| `app/` | The app. `main.blood` runs the window and does the file work, `state.blood` says what clicks and keys change, and `view.blood` draws it. |
| `app/screens_tests.blood` | Tries every way through the menus, dialogs and full screen, and checks that unsaved work is never lost. |
| `pkg/pdfpage`, `word`, `slides`, `sheet`, `textpage` | Read each type of file. |
| `pkg/page`, `paint`, `font`, `layout`, `scancodec` | Pages, and how they turn into pixels. |
| `pkg/pdfsave` | Writes PDFs, and adds to them. |
| `pkg/voice` | Read aloud. |
| `pkg/winshell`, `media`, `webview` | What needs Windows: dialogs, the clipboard, printing, running Git and WSL, starting again after a crash, video and music, and web pages. |
| `build/` | The icon, the build and the installer. |
