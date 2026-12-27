# Development

Paperview is an Electron app. The code is plain JavaScript with no bundler.

## Setup

You need Node 22 or later and pnpm. The build and install scripts run from WSL on the Windows machine that will run the app. They call Windows programs (`powershell.exe`, `csc.exe`) through WSL interop.

```bash
pnpm install
pnpm test
pnpm build:win
pnpm test:ui
pnpm install:win
```

| Command | What it does |
| --- | --- |
| `pnpm test` | Runs the tests below. |
| `pnpm build:win` | Runs `build/build-win.sh`, which makes everything a release needs in `dist/`: the installer `Paperview-Setup.exe`, its `.blockmap` and `latest.yml` (installed copies read these to update), and `Paperview-portable.zip`. |
| `pnpm build:linux` | Makes an AppImage, a .deb and an .rpm for 64-bit Intel and AMD PCs in `dist-linux/`. The .rpm needs `rpmbuild` (`sudo apt install rpm`). They leave out quick look and agents. |
| `pnpm test:ui` | Opens the app that `build:win` made and uses it with real clicks and keys, off the screen and with its own settings and files. Takes about a minute; run it before every push. `pnpm test:ui text` runs only the tests with "text" in their name. |
| `pnpm test:linux` | Checks what differs on Linux, in the app and the AppImage that `build:linux` made, without a screen. Takes about ten seconds; run it before giving anyone a Linux build. It needs Paperview's own libraries, which WSL may lack (`sudo apt install libasound2t64`). |
| `pnpm test:update` | Updates the last release to the build in `dist/`, as a copy of its own. |
| `pnpm release <notes.md>` | Tests and publishes the version in `package.json`. See [Releasing](#releasing). |
| `pnpm shots` | Takes the pictures the site and the README show, from a sample folder it makes, into `site/shots`. Run it after `build:win` when the window's look changes. |
| `pnpm install:win` | Runs the installer quietly, closing and reopening a running Paperview. See [installing.md](installing.md). |
| `pnpm start` | Runs the app from source. On Linux this needs Electron's system libraries (`libnss3`, `libasound2`). |

electron-builder runs the new installer under Wine to get its uninstaller out; `build/bin/wine` stands in and reads the uninstaller out of the installer instead.

`build/installer-nsh.js` writes `build/installer.nsh`, the installer's registry entries, from `src/renderer/file-types.js`, so adding a file type there is enough.

`node build/installer-nsh.js "<another name>" <file> <package>` writes the installer's part for a copy under another name, to try installing, updating and removing beside your own Paperview.

The icon is drawn in `build/icon.svg`. After changing it, run `pnpm exec electron build/make-icon.js` to regenerate `icon.png`, `icon.ico` and `file-icons/`, the icons File Explorer shows, which come from `src/renderer/icons.js`.

pnpm uses a flat `node_modules` (`nodeLinker: hoisted` in `pnpm-workspace.yaml`), because electron-builder and the page's `<script>` tags expect one.

## Automatic checks

GitHub runs `.github/workflows/build-and-test.yml` for every pull request and every push to `main`. On Linux it runs `pnpm test`, `pnpm build:linux` and `pnpm test:linux`, and on Windows `build/build-win.sh` and `test/windows/run.mjs`, which opens a file of each main kind in the app that made. The downloads it built are at the bottom of the run's page for 14 days, to try a change without building it. An installed one replaces your own Paperview; the portable zip and the AppImage don't.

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

| Path | What's in it |
| --- | --- |
| `src/main.js` | The Electron main process: the window, reading and listing files, file actions, printing, PDF export and the theme. |
| `src/search.js` | Searching inside files: the text of Word documents, slides, spreadsheets and text files. In WSL, `grep` first says which text files hold the words, so only those are read through the slow bridge to Windows. Also used by the test. |
| `src/walk.js` | Reading folder trees, nearest folders first. Also used by the test. |
| `src/git.js` | What changed in a Git repository, and files as they were. Also used by the test. |
| `src/wsl.js` | Running programs inside WSL, where reading many files is far faster than from Windows. |
| `src/problems.js` | The log of what went wrong, and how often a page that stopped is started again. Also used by the test. |
| `src/trash.js` | Deleting: to the Recycle Bin, or for good where there is none. Also used by the test. |
| `src/moves.js` | Moving a file or folder without replacing anything. Also used by the test. |
| `src/updates.js` | Updates from GitHub releases, with electron-updater. |
| `src/whats-new.json` | What's new in this version, shown in About. A release needs an entry, which a test checks. |
| `src/access.js` | Which paths the page may read: only inside places the user opened. Also the one-use rule for save paths. |
| `src/preload.js` | The small API the page can call (`window.api`). |
| `src/picker/` | The Open panel: its own page over the window, with its own small API. `main.js` is its main-process side, `paths.js` turns typed paths into Windows ones, `folders.js` keeps the folders it finds by name. |
| `src/editor/` | The text editor: also a page of its own, over the file. `main.js` is its main-process side, `text-file.js` keeps encodings and line endings as they were, `backups.js` keeps copies of unsaved edits in the app's data folder. `codemirror.js` is [CodeMirror](https://codemirror.net), bundled from `build/codemirror.js` by `pnpm build:editor`. |
| `src/web/` | HTML files shown as pages, in a view and process of their own. `main.js` is its main-process side, `serve.js` decides what a page may load. |
| `src/agents/` | Agents, over the Model Context Protocol (2026-07-28 only). `connect.js` puts what starts the rest in the folders of Claude Code, Codex and Pi. `turn.js` is what they start when they take a message and when they're done, and `turns.js` copies the documents and finds what changed. `mcp.js` is what an agent starts, in Paperview's own exe as plain Node: `protocol.js` speaks the protocol, `tools.js` says what can be asked, and `paths.js` turns WSL paths into Windows ones and back. It passes requests to `main.js` in the open Paperview, through a named pipe whose name and key are in `agents/link.json` in the app's data folder while agents are switched on. |
| `src/renderer/remarks.js` | The marks on the file: finding the words, lines, cells or area each comment is about, and drawing them. |
| `src/renderer/panel.js` | The panel with the comments. |
| `src/renderer/comment-place.js` | Where a comment belongs after its file changed. Also used by the test. |
| `src/history/` | Earlier versions of files. `store.js` keeps each content once, by its hash, and decides what goes; `main.js` decides when a version is kept and answers the page. |
| `src/inside/` | Files inside others. `zip.js` reads zips, `main.js` copies what's opened from one, or from an email, to a folder of its own that goes when Paperview closes: in Windows' temporary files, or on Linux beside the settings, as other users can read `/tmp`. |
| `src/renderer/sheet-bar.js`, `sheet-picks.js` | The bar with the sheets, and picking cells: totals, only some rows, a row at the side, and where a number comes from. |
| `src/renderer/fonts.js` | The fonts files ask for, and what stands in for those that aren't on the PC. |
| `src/renderer/holders.js`, `mail.mjs`, `heic-worker.js` | Drawing zips and emails, reading .eml and .msg, and turning iPhone photos into JPEG. |
| `src/documents.js` | Which files are documents, finding them in a folder, and writing one back. For history and for what an agent changed. |
| `src/look/` | Quick look: a second window with the same page, `index.html`, showing one file. `src/preload.js` leaves that page only what it takes to read it. `build/look/look.cs` is the program that gets Space from File Explorer; `build-win.sh` compiles it with Windows' own C# compiler, and it runs from a copy in the app's data folder, so that updates can replace Paperview's. |
| `src/media.js` | Hands videos and music to the player in pieces, under an address of their own (`paperview-media:`). Also used by the test. |
| `src/voice/` | Read aloud's voice, [nano-edge-tts](https://huggingface.co/drmhse/nano-edge-tts-standalone), a small version of Kokoro (Apache 2.0). `files.js` pins its files and downloads them, `main.js` is its main-process side, `worker.js` makes the speech with ONNX Runtime, `words.mjs` turns text into sounds and `speaker.mjs` turns sounds into speech. |
| `src/renderer/index.html`, `style.css` | The page. |
| `src/renderer/*.js` | The page's code, loaded in the order `index.html` lists, one script per part: `icons`, `core` (state and helpers), `showing` (what the window shows, as one list), `media` (the video and music player), `draw-pdf`, `draw-sheet` and `renderers` (drawing each file type), `open`, `sidebar`, `cards` (browsing folders), `ahead` (reading and drawing the next files early), `view` (zoom), `stamps` (items, highlights and notes), `signature`, `save`, `page-tools` (moving, turning and deleting pages of a PDF), `find`, `compare`, `changes` (what changed in a Git folder), `comments` (comments by agents and the user, and reviews), `read-text` (what is read aloud), `read` (reading aloud), `navigate` (quick open, search inside files, history, pages), `files` (file menu, sorting), `move` (moving files), `info`, `present` (present, turn, print), `about` (About and updates), `setup` (the first start), `edit` (which file the editor shows, and the Markdown preview), `web` (HTML files as pages), then `start`, which wires up keys and starts the app once everything is defined. |
| `src/renderer/docx-edit.js` | Writes items into a .docx as floating pictures. Also used by the test. |
| `src/renderer/pdf-place.js` | Where an item shown on a PDF page goes in the PDF. Also used by the test. |
| `src/renderer/form.js` | A PDF's form fields as inputs on the page: PDF.js makes them and writes what's in them back; undo and what's unsaved are here. |
| `src/renderer/pdf-fields.js` | Gives fields whose text the PDF's fonts can't show a picture of it, as other programs would show them empty. |
| `src/renderer/page-tools.js` | The Pages view: a PDF's pages as small pictures, to move, turn and delete, with those of other PDFs added. |
| `src/renderer/pdf-edit.js` | Editing a PDF: the bar of tools, what a click or a drag does with each, and find and replace. |
| `src/renderer/pdf-blocks.js` | Finds the lines and paragraphs in a PDF's text, and makes one into an item that can be changed, in the PDF's own font where that has the letters. |
| `src/renderer/pdf-text.js` | Takes letters out of a PDF's pages by where they are, without moving the others. Also used by the test. |
| `src/renderer/pdf-write.js` | Writes text, shapes, pictures, links and fields onto a PDF's pages. Also used by the test. |
| `src/typeset.js` | Has Chromium set text as a small PDF, in a window nobody sees with scripts and the network off, so that any language comes out as it looked. |
| `src/renderer/pdf-pages.js` | Puts a PDF's pages in another order, turns them, takes some out and adds those of other PDFs. pdf-lib only unlinks a page, so this also removes what belongs to it (bookmarks, form fields, tags) and everything nothing uses any more. Also used by the test. |
| `src/renderer/diff.js` | The word diff behind Compare. Also used by the test. |
| `src/renderer/json-layout.js` | Lays out JSON written as one long line. Also used by the test. |
| `src/renderer/file-types.js` | The file types Paperview draws, and telling text from data for the rest. Used by `src/main.js`, the page and the installer. |
| `build/` | The icon, the build script and its helpers, and `windows/install.ps1`, which `pnpm install:win` runs. |
| `patches/` | Fixes to two libraries, applied by pnpm. pptx-renderer left out chart labels written as multi-level lists (as pptxgenjs writes them), and now lets `renderPptx` decide when each slide is drawn. docx-preview laid out tab stops on a half-second timer; now `renderDocx` runs that step itself, so nothing waits. It also takes a zip that's already open, so a file is unzipped once. |
| `build/wsl/paperview` | The `paperview` shell command. It ships in the app's `resources/wsl` folder and finds `Paperview.exe` from there. |
| `test/stamp.test.js` | The DOCX writer: items land on the paragraph they were shown next to, and the saved file still opens. |
| `test/access.test.js` | Reads stay inside opened places (case, `..`, look-alike folder names, WSL), and each save path works once. |
| `site/` | The website: one page, its script and its pictures. GitHub publishes it when `main` is pushed. |
| `test/ui/` | The interface tests, and in `shots/` what `pnpm shots` opens. `cases.js` has the tests, `driver.js` clicks and types inside Electron, `fixtures.mjs` makes the files they open, and `run.mjs` starts it all. When one fails, a picture of the window is kept. |
| `test/linux/` | The Linux checks, all in `run.mjs`. They open the files of `test/ui/fixtures.mjs`. |
| `test/names.test.js` | No two of the page's scripts use the same name. |
| `test/picker-paths.test.js` | Typed Windows and Linux paths lead to the right folders. |
| `test/diff.test.js` | The word diff finds what was removed and added. |
| `test/json-layout.test.js` | Laying out JSON changes only the space in it, also when it's cut short. |
| `test/file-types.test.js` | Text and data are told apart. |
| `test/text-file.test.js` | Saving a text file keeps its encoding and line endings. |
| `test/walk.test.js` | Folder trees are read nearest first, and a folder is found by letters of its name. |
| `test/agents.test.js` | The agents' protocol, paths between WSL and Windows, and comments that follow their lines. |
| `test/turns.test.js` | What an agent changed is found, with files as they were, beside what they are. |
| `test/updates.test.js` | Looking for a new version sends nothing that tells one copy from another. |
| `test/zip.test.js` | Zips are listed, a file comes out as it was, and a bad one does no harm. |
| `test/mail.test.mjs` | Emails are read, as .eml and .msg. |
| `test/history.test.js` | Earlier versions are kept, given back and tidied away, and nothing is lost by going back. |
| `test/connect.test.js` | Agents are connected and disconnected, and the user's own settings stay. |
| `test/git.test.js` | What changed is found in a repository it makes, and nothing the repository names is run. |
| `test/wsl.test.js` | WSL distributions are listed from the registry, by Windows' own program. |
| `test/problems.test.js` | The log stays small, and a page that keeps stopping isn't started for ever. |
| `test/trash.test.js` | Deleting for good takes what was named, and nothing a link leads to. |
| `test/moves.test.js` | A move never replaces or loses a file, also between drives. |
| `test/web.test.js` | An HTML page loads only what's beside it, and only the types pages are made of. |
| `test/media.test.js` | A video is read in the pieces the player asks for, and only media files are. |
| `test/backups.test.js` | Unsaved edits are kept until they're saved or dropped. |
| `test/search.test.js` | Text comes out of Word, slides, sheets and text files, and searches find the lines. |
| `test/voice.test.mjs` | The voice says words as the original does, to the sample. It downloads the voice once, into `node_modules/.cache`. |
| `test/read.test.js` | Read aloud finds whole sentences in text and code, and plays them one after another. |
| `test/pdf-place.test.mjs` | Signed PDF items land where they were shown, upright, on pages turned 0 to 270 degrees and on a cropped page. It reads the saved PDF back with PDF.js to check. |
| `test/pdf-fields.test.mjs` | Fields that a PDF's fonts can't show get a picture, the right way up, and keep their text. |
| `test/pdf-text.test.mjs` | Text taken out of a PDF is really gone, and what's around it stays where it was. |
| `test/pdf-write.test.mjs` | Text, shapes, pictures, links and fields put on a page land where they were on the screen, also on a turned page, and text in any script can be read back. |
| `test/pdf-pages.test.mjs` | Pages deleted from a PDF leave nothing behind in the file, and moved ones keep all they had, with links still leading to them. Pages of two PDFs go into one, with their form fields kept apart. |

## How files are drawn

- Word documents: [docx-preview](https://github.com/VolodymyrBaydalka/docxjs).
- Slides: [pptx-renderer](https://github.com/aiden0z/pptx-renderer), loaded on demand from its standalone browser build. `package.json` leaves its other builds and ECharts (60 MB) out of the package, since the standalone build bundles what it needs.
  Every slide has its place at once, but only the first two are read and drawn before the deck shows. The rest follow as they come into view or while the user pauses, and Find, Compare and Export PDF wait for all of them.
- Text and code: blocks of about 8,000 characters, of which the browser lays out only the ones in view. A line longer than that, as in minified code, is cut between words. JSON on one line is laid out first (`json-layout.js`). Code (`isCode` in `file-types.js`) has its line numbers in an attribute of each block, so they aren't text to copy or find, and lines of its own for the indentation. Long code shows plain first, and `color-worker.js` works out its colours beside the page.
- PDFs: [PDF.js](https://mozilla.github.io/pdf.js/). Every page is laid out from its size at once, but drawn only as it scrolls near, at exactly the size it's shown, and again after a zoom. `line()` in `draw-pdf.js` lines each drawing up with the screen's pixels, which keeps small text and thin lines sharp. Out of view, the last ten stay drawn. A text layer over each page makes the text selectable. Find reads the text of all pages without it, and only puts it over the pages it goes to. Save PDF writes the items onto the original file with [pdf-lib](https://pdf-lib.js.org).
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

- An agent can show files and ask, and there is no request that changes one. Its pipe takes only programs that can read the key in the user's own data folder. What it writes goes into the page as text. The page may read the files it shows or changes, and nothing beside them. Undoing what it did asks first if a file has changed since.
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
