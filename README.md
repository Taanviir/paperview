# Paperview RS

Paperview rewritten in Rust on [Rune](https://github.com/anomalyco/rune). It does what the Electron Paperview does: read Word documents, PDFs, slides, spreadsheets, images, text and Markdown, and sign them. It ships as one native exe instead of a 363 MB Electron folder.

It installs beside the Electron Paperview without touching it. Its folder, registry keys and settings are all named "Paperview RS", and its WSL command is `paperview-rs`.

## What it does

The same as Paperview. See Paperview's [docs/using.md](https://github.com/Taanviir/paperview/blob/main/docs/using.md) on the main branch for the file types, shortcuts, signing, saving, card view, WSL folders and the rest. Every shortcut there works here.

## How files are drawn

| File | Read with | Drawn with |
| --- | --- | --- |
| PDF | [hayro](https://github.com/LaurenzV/hayro) | hayro, pages drawn as they scroll near and redrawn sharper after zooming in |
| Word, PowerPoint | [office2pdf](https://github.com/developer0hye/office2pdf), which lays them out with Typst | as a PDF |
| Spreadsheets | [calamine](https://github.com/tafia/calamine), plus column widths and number formats read from the .xlsx itself | a grid |
| Pictures | `image`, `resvg` for SVG, `oxideav-avif` for AVIF | as they are |
| Markdown | rune-kit's `Markdown` | |

Paperview RS reads the text on every page with its position. Word and slide pages count, since they go through PDF. That position is what makes text selectable and searchable, and it's how a saved Word file knows which paragraph a signature sits next to.

## Saving

- **PDF.** `lopdf` writes the items onto the original file, so its own text stays text. An item on a turned page turns with it.
- **Word.** Each item goes in as a floating picture anchored to the paragraph above it, as Paperview does. To find that paragraph, Paperview RS matches each paragraph's text to the lines drawn on the page, in order.
- **Pictures.** Items are drawn onto the picture at its full size.
- **Export PDF and Print.** Every page becomes a picture with its items on it.

## What looks different from Paperview

- Typst lays out Word and PowerPoint files, where Paperview used docx-preview and pptx-renderer. Page breaks and spacing can differ, and an Office font that isn't installed gets swapped for another.
- AVIF goes through `oxideav-avif`, an early pure-Rust decoder. It's the only MIT-licensed one that builds with Rune's Rust version.
- Rune draws the window, so the controls look like Rune's, in Paperview's colours.

## Development

Rust 1.99.1, pinned in `rust-toolchain.toml` to match Rune. On Linux and WSL the window opens through WSLg.

```bash
cargo run
cargo test
cargo run -- --scene docx --snap shot.png --settle
```

The scenes in `src/scenes.rs` load the files in `tests/fixtures` and draw them without a window: `empty`, `docx`, `docx-signed`, `pptx`, `sheet`, `image`, `find`, `info`, `signature`, `keys`.

For Windows, from WSL:

```bash
cargo install cargo-xwin
build/build-win.sh
build/install-win.sh
```

Some dependencies build C for Windows, so the cross-build needs `clang-cl` and `lld-link`. Without root, unpack them from the apt archive into `~/.local/llvm21`, where `build-win.sh` looks:

```bash
mkdir -p ~/.local/llvm-debs ~/.local/llvm21/bin && cd ~/.local/llvm-debs
apt-get download clang-21 libclang-cpp21 libllvm21 libclang-common-21-dev lld-21 llvm-21 llvm-21-linker-tools libclang1-21
for f in *.deb; do dpkg-deb -x "$f" ~/.local/llvm21; done
for t in clang clang-cl lld-link llvm-lib llvm-ar; do ln -sf ~/.local/llvm21/usr/lib/llvm-21/bin/$t ~/.local/llvm21/bin/$t; done
```

`build-win.sh` cross-compiles with `cargo-xwin`, stamps the icon and version into the exe with Windows' `rcedit.exe` through WSL interop, and zips `dist/Paperview RS`. `install-win.sh` runs `build/windows/install.ps1`, which installs for the current user and adds the right-click menus, as Paperview's installer does.

The icon is drawn in `build/icon.svg`. After changing it, run `cargo run --example make_icon`.

## Layout

| Path | What's in it |
| --- | --- |
| `src/main.rs` | The app, its keys, and the work it does each frame |
| `src/state.rs` | Everything the window shows: open file, zoom, items, dialogs |
| `src/actions.rs` | What buttons and keys do: opening, the Open panel, saving, finding, folders |
| `src/picker.rs` | The Open panel's paths (Windows and WSL) and its places: drives, distributions, usual folders |
| `src/ui/` | The toolbar, file list, viewer and dialogs |
| `src/doc/` | Reading each kind of file, and writing items into Word files |
| `src/save.rs` | Writing items into PDFs, and Export PDF |
| `src/tree.rs`, `src/scan.rs` | The file list's tree, and reading folders |
| `src/settings.rs` | What it remembers between runs, in `%APPDATA%\Paperview RS` |
| `build/` | The icon, the Windows build and install scripts, and the `paperview-rs` WSL command |
