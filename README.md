# Paperview

A small Windows app for reading Word documents (.docx), PowerPoint slides (.pptx) and images (PNG, JPG, GIF, WebP, BMP), and adding a signature or a line of text. No ads, no account, no cloud.

## Use it

Download `Paperview.exe` from the [latest release](https://github.com/Taanviir/paperview/releases/latest) and run it. Nothing gets installed. Windows SmartScreen warns the first time because the exe isn't code-signed: click "More info", then "Run anyway". The portable exe unpacks itself on every start, so it takes a few seconds to open.

To install it instead, with right-click menu entries and shortcuts, build it from source (see Develop below). `pnpm install:win` installs it for your Windows user, with no admin rights needed. It copies the app to `%LOCALAPPDATA%\Programs\Paperview` and adds:

- "Open with → Paperview" to the right-click menu of every file type it opens, plus "Open with Paperview" under "Show more options" for .docx and .pptx
- "Open folder in Paperview" under "Show more options" when you right-click a folder, or empty space inside one
- Start menu and Desktop shortcuts
- an entry in Settings → Apps, which is also how you uninstall it

To make it the default for a file type, right-click a file of that type → Open with → Choose another app → Paperview → Always.

`dist/Paperview.exe` is a portable version that runs from anywhere without installing, but it starts slower.

- **Open** a file from the right-click menu, the Open button, or by dropping it on the window. The sidebar lists the other files in the same folder.
- **Open folder** lists every document, presentation and image in a folder and all its subfolders, grouped by subfolder, with a filter box on top. Hidden and system folders are skipped. You can also drop a folder on the window or right-click one.
- **Signature**: draw it, or load a picture of it, then press Place. Drag it into position and drag the blue corner to resize it. It's remembered for next time.
- **Text**: type, then drag it into position. Double-click to edit it again. Size and colour are in the bar that appears while it's selected.
- **Save DOCX** writes a copy (`name (signed).docx` by default) with the items embedded as pictures that float over the page.
- **Save image** writes a copy (`name (signed).png`, or .jpg/.webp to match the original) at the picture's full size, with the items drawn on.
- Presentations have no save of their own: use **Export PDF** to keep a signed copy.
- **Export PDF** saves exactly what you see.

Shortcuts: Ctrl+O open, Ctrl+Shift+O open folder, Ctrl+S save, Ctrl+P PDF, Ctrl+wheel or Ctrl+= / Ctrl+- zoom, Ctrl+0 reset zoom, Delete removes the selected item.

## Develop

You need Node 22 or later and pnpm. The build and install scripts run from WSL on the Windows machine that will run the app. They call Windows programs (`powershell.exe`, `rcedit.exe`) through WSL interop.

```bash
pnpm install
pnpm test
pnpm build:win
pnpm install:win
```

`build:win` runs `build/build-win.sh`. It packages the app and sets the icon and version info with Windows' `rcedit.exe`. The script downloads rcedit from Electron's GitHub once and checks it against a pinned SHA-256. Then it wraps the app as a portable exe. `install:win` installs the result from `dist/win-unpacked`.

The icon is drawn in `build/icon.svg`. After changing it, run `pnpm exec electron build/make-icon.js` to regenerate `icon.png` and `icon.ico`.

`pnpm start` runs the app on Linux too, if the system has Electron's libraries (`libnss3`, `libasound2`).

`pnpm test` checks the DOCX writer: stamps land on the paragraph the viewer showed them next to, and the saved file still opens. GitHub Actions runs it on every push.

### Layout

- `main.js` handles the window, file access and PDF export. `preload.js` exposes the small API the page uses.
- `renderer/app.js` is the page: opening files, the sidebar, placing signatures and text, saving.
- `renderer/docx-edit.js` writes stamps into a .docx. `renderer/file-types.js` lists the types Paperview opens.
- `build/` holds the icon, the WSL build script and the Windows install scripts.

Word documents are drawn by [docx-preview](https://github.com/VolodymyrBaydalka/docxjs). It's close to Word but not identical, especially where pages break. Slides are drawn by [pptx-renderer](https://github.com/aiden0z/pptx-renderer). Simple decks look right, but complex ones can differ from PowerPoint; chart axis labels and legends may be missing, for example. Only the renderer's standalone browser file is packaged, so `package.json` leaves its other builds and ECharts out of the app.

## License

MIT. See [LICENSE](LICENSE).
