# Paperview

A small Windows app for reading Word documents (.docx), PowerPoint slides (.pptx) and images (PNG, JPG, GIF, WebP, BMP), and adding a signature or a line of text. No ads, no account, no cloud.

## Use it

`pnpm install:win` installs it for your Windows user, with no admin rights needed. It copies the app to `%LOCALAPPDATA%\Programs\Paperview` and adds:

- "Open with → Paperview" to the right-click menu of every file type it opens, plus "Open with Paperview" under "Show more options" for .docx and .pptx
- "Open folder in Paperview" under "Show more options" when you right-click a folder, or empty space inside one
- Start menu and Desktop shortcuts
- an entry in Settings → Apps, which is also how you uninstall it. Uninstalling also deletes the saved signature and settings.

Paperview keeps running in the background so files open at once. Closing the window hides it, and the tray icon has Open, Start with Windows (on by default) and Quit. Hidden with nothing open, it uses about 300 MB of memory. Turn off Start with Windows, or quit it from the tray, if you'd rather not keep it loaded.

To make it the default for a file type, right-click a file of that type → Open with → Choose another app → Paperview → Always.

`dist/Paperview.exe` is a portable version that runs from anywhere without installing. It starts slower and can't start with Windows.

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

```bash
pnpm install
pnpm test
pnpm build:win
```

`build:win` runs `build/build-win.sh` from WSL. It packages the app, sets the icon and version info with Windows' `rcedit.exe` (fetched from Electron's GitHub once), and wraps it as a portable exe. The icon comes from `build/icon.svg`. To regenerate `icon.png` and `icon.ico`, run `build/make-icon.js` with Electron.

`pnpm start` runs the app on Linux too, if the system has Electron's libraries (`libnss3`, `libasound2`).

Word documents are drawn by [docx-preview](https://github.com/VolodymyrBaydalka/docxjs). It's close to Word but not identical, especially where pages break. Slides are drawn by [pptx-renderer](https://github.com/aiden0z/pptx-renderer); simple decks look right, but complex ones can differ from PowerPoint (for example, chart axis labels and legends may be missing). Only the renderer's standalone browser file is packaged, so `package.json` leaves its other builds and ECharts out of the app.
