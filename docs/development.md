# Development

Paperview is an Electron app. The code is plain JavaScript with no bundler.

## Setup

You need Node 22 or later and pnpm.

### Which system you're on

Paperview is developed on Windows with the code in WSL, and that's the only place where everything runs. The scripts there call Windows programs (`powershell.exe`, `csc.exe`) from WSL.

| You're on | What you can run |
| --- | --- |
| Windows, with the code in WSL | Everything |
| Linux | `pnpm test`, `pnpm start`, `pnpm build:linux`, `pnpm test:linux` |
| Windows without WSL | `build/build-win.sh` and `node test/windows/run.mjs`, in the bash that comes with Git. The rest needs WSL |
| macOS | Nothing has been tried, and there is no build for it. The main process takes any system but Windows for Linux, and the page takes any but Linux for Windows, so paths come out wrong until that's sorted out |

What you can't run, someone else can: say so in the pull request.

### Commands

```bash
pnpm install
pnpm test
pnpm build:quick
pnpm test:ui
pnpm build:win
pnpm install:win
```

| Command | What it does |
| --- | --- |
| `pnpm test` | Runs the unit tests in `test/`. |
| `pnpm build:quick` | Makes only the app itself, in `dist/win-unpacked`, which is all `test:ui` needs. |
| `pnpm build:win` | Makes the app and its installer in `dist/`: `Paperview-Setup.exe`, its `.blockmap` and `latest.yml` (installed copies read these to update). With `--zip`, as releases use it, also `Paperview-portable.zip`. |
| `pnpm build:linux` | Makes an AppImage, a .deb and an .rpm for 64-bit Intel and AMD PCs in `dist-linux/`. The .rpm needs `rpmbuild` (`sudo apt install rpm`). They leave out quick look and agents. |
| `pnpm test:ui` | Opens the app that `build:quick` or `build:win` made and uses it with real clicks and keys, off the screen and with its own settings and files. Takes about a minute; run it before every push. `pnpm test:ui text` runs only the tests with "text" in their name. |
| `pnpm test:linux` | Checks what differs on Linux, in the app and the AppImage that `build:linux` made, without a screen. Takes about ten seconds; run it before giving anyone a Linux build. It needs Paperview's own libraries, which WSL may lack (`sudo apt install libasound2t64`). |
| `pnpm test:update` | Updates the last release to the build in `dist/`, as a copy of its own. |
| `pnpm release <notes.md>` | Tests and publishes the version in `package.json`. See [Releasing](#releasing). |
| `pnpm shots` | Takes the pictures the site and the README show, from a sample folder it makes, into `site/shots`. Run it after `build:win` when the window's look changes. |
| `pnpm install:win` | Runs the installer quietly, closing and reopening a running Paperview. See [installing.md](installing.md). |
| `pnpm start` | Runs the app from source. On Linux this needs Electron's system libraries (`libnss3`, `libasound2`). |

Builds and window tests run one at a time, also across sessions and with the Blood version: `build/locked.sh` makes the next one wait.

electron-builder runs the new installer under Wine to get its uninstaller out; `build/bin/wine` stands in and reads the uninstaller out of the installer instead.

`build/installer-nsh.js` writes `build/installer.nsh`, the installer's registry entries, from `src/renderer/file-types.js`, so adding a file type there is enough.

`node build/installer-nsh.js "<another name>" <file> <package>` writes the installer's part for a copy under another name, to try installing, updating and removing beside your own Paperview.

The icon is drawn in `build/icon.svg`, and for its sizes up to 24 pixels in `build/icon-small.svg`. After changing them, run `pnpm exec electron build/make-icon.js` to regenerate `icon.png`, `icon.ico` and `file-icons/`, the icons File Explorer shows, which come from `src/renderer/icons.js`. Take back changes to the ones you didn't mean to change: they come out slightly differently on each system.

pnpm uses a flat `node_modules` (`nodeLinker: hoisted` in `pnpm-workspace.yaml`), because electron-builder and the page's `<script>` tags expect one.

## Automatic checks

GitHub runs `.github/workflows/build-and-test.yml` for every pull request and every push to `main`. On Linux it runs `pnpm test`, `pnpm build:linux` and `pnpm test:linux`, and on Windows `build/build-win.sh --zip` and `test/windows/run.mjs`, which opens a file of each main kind in the app that made. The downloads it built are at the bottom of the run's page for 14 days, to try a change without building it. An installed one replaces your own Paperview; the portable zip and the AppImage don't.

It publishes nothing, and doesn't run `pnpm test:ui` or `pnpm test:update`, which need WSL.

## Releasing

1. Set the new version in `package.json`, say what's new in it in `src/whats-new.json`, in place of the last version's news, and commit.
2. Write the release notes in a file outside the repository.
3. Run `pnpm release <notes.md>` on `main`. `pnpm release --check` builds and tests the same way, but doesn't touch GitHub or your own Paperview.

`build/release.mjs` builds the commit for Windows and Linux, and runs the unit tests and the Linux checks. Then it runs the interface tests and the update test while the files upload to a draft release, which only you can see. If everything passes, and GitHub has the same files as `dist/` and `dist-linux/`, it pushes `main`, publishes the draft and installs the new version here. If anything fails, it deletes the draft and publishes nothing. A second run on the same commit uses the build it already has. The logs are in `node_modules/.cache/release`.

A release has four files from `dist/`, the installer, its `.blockmap`, `latest.yml` and the zip, and four from `dist-linux/`, the .deb, the .rpm, the AppImage and `latest-linux.yml`, which tells Linux copies that there's a new version. The names have no version in them, so links to the latest release keep working. Installed copies find new versions through `latest.yml` on the latest release, and download only what changed using the `.blockmap` files of both versions.

The update test, `pnpm test:update`, tries the update people will get before it's published: it installs the last release under another name, lets it find and install the build in `dist/`, and removes it again. Paperview Trial opens and closes on the screen meanwhile. It keeps the installers it can use again in `node_modules/.cache/update-test`.

Releases ship a zip, not a single-file portable exe. A single exe has to unpack the whole 363 MB app to a temp folder on every launch, which took 25 seconds before the window showed. Run from an extracted folder, the app opens in about 0.3 seconds.

## Layout

Each file says at its top what it's for. This is only where to look, and what the code can't tell you.

- **`src/main.js`** and the files beside it are Electron's main process. It reads the disk and decides what the page may ask for.
- **`src/renderer/`** is the page. Its scripts share one scope and load in the order `index.html` lists. `start.js` comes last, once everything is defined.
- **`src/picker/`** (the Open panel), **`src/editor/`** (the text editor) and **`src/web/`** (HTML files as pages) are pages of their own, so that one showing a document can't use what they're allowed. Each has a `main.js` for its side of the main process.
- **`src/look/`** is quick look: the same page in a second window, with less allowed. `build/look/look.cs` is the program that gets Space from File Explorer. It runs from a copy in the app's data folder, so that updates can replace Paperview's.
- **`src/agents/`** speaks the Model Context Protocol, 2026-07-28 only. An agent starts `mcp.js`, in Paperview's own exe as plain Node. It passes requests to Paperview through a named pipe, and opens Paperview first if it's closed. The pipe's name and key are in `agents/link.json` in the app's data folder while agents are switched on.
- **Editing PDFs** is in `src/renderer/pdf-*.js` and `form.js`. `src/typeset.js` has Chromium set added text as a small PDF, in a window nobody sees with scripts and the network off, so that any language comes out as it looked.
- **`src/kept.js`** and `src/renderer/keep.js` keep a copy of what's put on a page and not saved yet, for after a crash. A new kind of item has to come back from what `itemsNow` writes, so give it nothing but plain data.
- **`src/history/`** keeps earlier versions, **`src/inside/`** opens zips and emails, and **`src/voice/`** reads aloud with [nano-edge-tts](https://huggingface.co/drmhse/nano-edge-tts-standalone), a small version of Kokoro (Apache 2.0).
- **`test/`** has a file for each part, which `pnpm test` runs, and the tests of the whole app in `ui/`, `linux/` and `update/`.
- **`site/`** is the website. GitHub publishes it when `main` is pushed.
- **`patches/`** has fixes to two libraries, applied by pnpm. pptx-renderer left out chart labels written as multi-level lists (as pptxgenjs writes them), and now lets `renderPptx` decide when each slide is drawn. docx-preview laid out tab stops on a half-second timer; now `renderDocx` runs that step itself, so nothing waits. It also takes a zip that's already open, so a file is unzipped once.

Some things that look odd are so for a reason:

- In WSL, `grep` first says which text files hold the words of a search, as reading them from Windows is slow. Git and long lists of files go through WSL for the same reason (`src/wsl.js`).
- Files opened from a zip or an email go to Windows' temporary files, but on Linux beside the settings, as other users can read `/tmp`.
- pdf-lib only unlinks a page it removes, so `pdf-pages.js` also takes out everything that belonged to it.

## How files are drawn

- Word documents: [docx-preview](https://github.com/VolodymyrBaydalka/docxjs).
- Slides: [pptx-renderer](https://github.com/aiden0z/pptx-renderer), loaded on demand from its standalone browser build. `package.json` leaves its other builds and ECharts (60 MB) out of the package, since the standalone build bundles what it needs.
  Every slide has its place at once, but only the first two are read and drawn before the deck shows. The rest follow as they come into view or while the user pauses, and Find, Compare and Export PDF wait for all of them.
- Text and code: blocks of about 8,000 characters, of which the browser lays out only the ones in view. A line longer than that, as in minified code, is cut between words. JSON on one line is laid out first (`json-layout.js`). Code (`isCode` in `file-types.js`) has its line numbers in an attribute of each block, so they aren't text to copy or find, and lines of its own for the indentation. Long code shows plain first, and `color-worker.js` works out its colours beside the page.
- PDFs: [PDF.js](https://mozilla.github.io/pdf.js/). Every page is laid out from its size at once, but drawn only as it scrolls near, at exactly the size it's shown, and again after a zoom. `line()` in `draw-pdf.js` lines each drawing up with the screen's pixels, which keeps small text and thin lines sharp. Out of view, the last ten stay drawn. PDF.js draws in a worker of its own, except where Paperview hides text that was changed (`watchText`). Redrawing waits while the user scrolls or zooms, and zoomed in far, only the part in view is drawn sharp, over a lighter drawing of the whole page. A text layer over each page makes the text selectable. Find reads the text of all pages without it, and only puts it over the pages it goes to. Save PDF writes the items onto the original file with [pdf-lib](https://pdf-lib.js.org).
- Spreadsheets: [SheetJS](https://sheetjs.com), drawn as HTML tables, one for every 100 rows, each filled as it scrolls near. Find reads the text of the others from the sheet. `sheet-worker.js` reads them in a worker, one sheet at a time, so a big workbook doesn't freeze the window. SheetJS gives the text but not how cells look, so `sheet-look.mjs` reads that from the file's own XML. The npm `xlsx` package is stuck at 0.18.5 with known security bugs, so `package.json` takes SheetJS from its own CDN.
- Images: the browser's own decoder. One over 4 megapixels is shrunk to the pixels the screen shows, and again after a zoom; copying, saving and Export PDF take the whole picture.
- iPhone photos (HEIC): [libheif](https://github.com/strukturag/libheif) (LGPL-3.0) as WebAssembly, in a worker, which gives the page a JPEG. It's a file of its own in the package, so it can be replaced.
- Emails: [postal-mime](https://github.com/postalsys/postal-mime) for .eml, SheetJS' reader of Office's older file format for .msg, and [DOMPurify](https://github.com/cure53/DOMPurify) for what may show.
- Videos and music: the browser's own player, with Paperview's controls. The file never goes through the page: `src/media.js` answers the player's requests for parts of it.
- Markdown: [markdown-it](https://github.com/markdown-it/markdown-it) with raw HTML turned off, [highlight.js](https://highlightjs.org) for code and [Mermaid](https://mermaid.js.org) for diagrams, in its strict mode. A long file goes in as parts, of which the browser lays out only the ones in view.

Every library loads on demand from its browser build, the first time a file of its type opens. `package.json` leaves the libraries' other builds out of the package, along with a 36 MB Linux canvas module that pdfjs-dist pulls in for Node.

The files before and after the open one, and the one under the pointer, are read ahead, and drawn ahead into `#ahead` if they're small enough to draw in a moment. Work that a drawing leaves for later, such as the rest of a deck's slides, waits until its file is the open one, and for the user to pause. Opening one moves its drawing into the page. Its size and saved time are checked first, so a file that changed since is read again.

Every renderer marks its pages with the `pv-page` class. Placing items, zooming and PDF export all work on those pages, so they don't depend on the file type. A renderer can also return hooks: `onZoom` (PDF redraws at the new size), `beforePrint` and `afterPrint` (PDF draws every page as a picture for Export PDF, then lets them go).

## Saving a Word document

Each item is anchored to a paragraph on its page, so it stays in place when Word lays the document out again. `tagParagraphs` in `docx-edit.js` tags every paragraph docx-preview draws with its index (`pv-para-N`). `applyStamps` walks the XML in the same order to find that paragraph, then adds a floating `<w:drawing>` at the same offset. `stamp.test.js` checks that the two orders match.

## Untrusted files

Paperview opens files from anywhere, so the page is treated as untrusted:

- An agent can show files and ask, and there is no request that changes one. Its pipe takes only programs that can read the key in the user's own data folder. What it writes goes into the page as text. The page may read the files it shows or changes, and nothing beside them.
- The page can ask for a file to be put back as it was, only right after a real click or key press, and only to a version Paperview kept itself. It has no say in what is written. Questions about deleting versions are Windows' own dialogs, which a page can't answer.
- `src/main.js` has three questions for a path, and each request uses the narrowest that will do: `inOpened` (moving, renaming, deleting), `isTheirs` (also files an agent showed) and `reaches` (also copies from zips and emails, for reading only). A page could otherwise have a file made there and move it among the user's, or theirs to where it's cleared away.
- Switching on agents, quick look or updates takes a real click, and so does opening something from a zip or an email. Pages that came out of those don't open in the browser, where their scripts would reach the internet.
- The quick look page can read the file it shows and the pictures under its folder, not the places the user opened. What it looks at isn't remembered.
- An email's HTML goes in without scripts, forms, frames or pictures from elsewhere, and its style rules are kept to its own box. The page's policy forbids loading from the internet as well.
- What comes out of a zip or an email gets a safe name in a folder of its own, never the path it asks for. It's checked against the size and checksum the zip gives, and keeps Windows' mark for files from the internet.
- A Git repository's own settings can name programs that Git runs, even to say what changed. `src/git.js` turns those off, along with anything that would download, and only ever reads.
- The page may load only the app's own files plus `blob:` and `data:` URLs, and videos and music through `paperview-media:`, which `src/media.js` serves only if `reaches` allows the file. A document can't reach the disk or a network share, which on Windows would send the user's credentials.
- Paperview's own requests are the update check, without the number electron-updater would give each copy, and the voice. Anything new that goes online or keeps files belongs on `site/privacy.html`.
- Read aloud's voice is downloaded by the main process, from one fixed address, on a connection of its own. Each file is checked against a pinned SHA-256. The page can only ask for the download, not say what to fetch.
- Links open in the browser only for http, https and mailto. The window never navigates away from the app.
- The page can read files only inside places the user opened: a folder or file from the Open panel, a drop, the command line or a save dialog (`src/access.js`). Opening a file allows its folder, so the files beside it show. The list of places is kept between runs, so the last session can reopen. File actions (show in Explorer, open in another app, rename, drag out) follow the same rule. The Open panel can list any folder, so it's a separate page: the main process answers it and nothing else, and the page showing documents can only ask for it to appear.
- The page can write only to a path the user just picked in a save dialog, once. Apart from going back to a kept version, saving over a file is the editor's alone: it's a separate page that never draws a document, and the main process takes that request from nowhere else. The page showing documents can ask for a file to be edited or saved, but has no say in what is written.
- Every link asks before it opens, showing its address, so a document can't quietly send data out in one.
- PDF.js runs without scripting or XFA forms. The page's CSP allows `wasm-unsafe-eval` only so PDF.js can decode JPEG 2000 and JBIG2 images.
- An HTML file shown as a page runs its scripts, so it never shares a page with the rest. It has its own sandboxed process and in-memory session, no preload, and no permissions. `serve.js` gives it the file types pages are made of, from its folder only, and its policy forbids fetching or framing them: a page allowed the internet could otherwise send off what it read. Pictures are the exception, as a page can read those it shows. Until the user allows the internet, requests are cancelled and the session's proxy leads nowhere, which also stops name lookups and WebRTC. The permission is for the page, scripts and styles as they were then: with another text in one, it's gone.
- The page can list only opened folders. Going above one needs a real key press or click, which the main process checks.
- Spreadsheet cells go into the page as text, never as HTML. Markdown is rendered with raw HTML off, so a file can't add its own markup.
