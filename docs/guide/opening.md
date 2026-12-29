# Opening files

Paperview opens:

| Type | Files | Sign and save |
| --- | --- | --- |
| Word documents | .docx | Yes |
| PDFs | .pdf | Yes |
| PowerPoint slides | .pptx | As a PDF |
| Images | PNG, JPG, GIF, WebP, BMP, AVIF, SVG, ICO, HEIC | Yes |
| Spreadsheets | .xlsx, .xlsm, .xls, .ods, .csv, .tsv | No, for reading |
| Text and Markdown | .txt, .md | No, for reading |
| Web pages | .html, .htm | Export PDF only |
| Emails | .eml, .msg | Export PDF only |
| Zips | .zip | No, for opening what's in them |
| Videos | .mp4, .m4v, .mov, .webm, .mkv, .ogv | No, for watching |
| Music and sound | .mp3, .m4a, .aac, .wav, .flac, .ogg, .opus | No, for listening |
| Any other text | code, JSON, logs, settings files | No, for reading |

Any other file opens as text. Code, JSON, settings files and logs show as an editor shows them: the full width of the window, in their language's colours, with line numbers and faint lines down the indentation. Click a line's number to mark the line. Long lines stay whole and scroll sideways; Alt+Z wraps them, in every file, until you press it again. **Edit** starts at the line you were reading. JSON written as one long line is laid out so you can read it; the file itself stays as it is. Of a very big file only the start shows, and a note at the top says so: 20 MB of code, logs and other text, 5 MB of Markdown, and 2 MB when its name doesn't say what it is. A file that holds data instead of text, such as a program, shows a page saying so, with a button to find it in Explorer. That includes old .doc and .ppt files, which can also be opened in their usual app from there. Old .xls files do open, since the spreadsheet reader handles them.

Press Ctrl+O and pick **Look everywhere…**. Type a few letters of a folder's name to go there, wherever it is: `hack`, Enter. Several words can come from anywhere in its path, such as `hackathon studio`. It finds folders in your home folder, on Windows and in the WSL distributions you've used, and beside any folder you opened before. Folders you opened before come first.

Or type a path, also straight after Ctrl+O, and it lists what's under it:

- ↑ and ↓ pick a row, Tab or a click goes into a folder, Enter opens the file or folder.
- The panel starts on the path you're in, selected. Press Tab or End to carry on from there.
- Paths can be Windows ones (`C:\Users\me`) or Linux ones (`/home/me`). `~` stands for your home folder. A path copied from Explorer works with its quotes.
- Click **Windows** or the distribution's name beside the box to see your drives, WSL distributions, usual folders and the ones you opened before.
- **Browse files…** and **Browse folders…** open the Windows file picker instead.

You can also drop a file or folder on the window, or use the right-click menu if you [installed it](../installing.md).

A PDF with a password asks for it where its pages would be. Paperview remembers it until you close it, and doesn't write it down. Such a PDF is usually [locked against changes](signing.md#editing-a-pdf) too, and **Export PDF** makes a copy that opens without the password.

A folder opens with every file in it and its subfolders, grouped by subfolder. To find one, press **Ctrl+O** or click the panel in the middle of the top bar. Hidden and system folders are skipped.

The sidebar lists the files of the folder you opened. Click one to switch to it, or step through the list with **Alt+↑** and **Alt+↓** from anywhere, or ↑ and ↓ in the list. Stepping skips files in folded folders. Click a folder to fold or unfold it, which leaves the open file where it is, and double-click it to [browse it](folders.md#browsing-folders). Opening a file unfolds the folders above it.

A file you open from outside Paperview, such as from Explorer or a browser's downloads, or by dropping it on the window, opens by itself, with the sidebar hidden. The button at the left of the toolbar says **Back to** where you were, and takes you there.

If another program saves the open file, Paperview reloads it within a second or two and keeps your zoom and place. If you've placed a signature or text you haven't saved, it leaves the page alone and tells you, so nothing is lost; save, then press F5. The list looks for files that came or went whenever you come back to the window, and F5 does it at once.

Paperview reopens where you left it: the same folder and file, or the folder you were browsing. Opening a file or folder from Explorer or the `paperview` command opens that instead.

## Zips and emails

A zip shows what's in it. Click a file to open it; nothing else is unpacked. Its name in the top bar, or Alt+↑, goes back to it. Files locked with a password can't be opened.

An email (.eml, or .msg from Outlook) shows who wrote it, when, the message and what's attached. Pictures that would load from the internet are left out, since they tell the sender you read it. Outlook emails that hold only Outlook's own kind of text show without their fonts and colours, and an email attached to one is listed but can't be opened.

A file opened from a zip or an email is a copy that goes when Paperview closes, so it can't be edited here. To open it in its usual app, Paperview first asks where to save it. **Save** and **Export PDF** suggest your Downloads folder.

## Quick look from File Explorer

Switch on **Quick look** in Settings (Ctrl+,). Then select a file in File Explorer or on the desktop and press **Space**: it shows in a small window, also when Paperview is closed.

- The arrow keys still move in File Explorer, and the window follows.
- **Space** or **Esc** closes it, and so does going to another program. After a click in the window, **Enter** or **Open** opens the file in Paperview.
- The button with two arrows, or a double-click on the bar at the top, makes it fill the screen. It stays that way for the next files, until you press it again.
- With a folder or several files selected, or while you type a name, Space does what it always does. The one exception: if you type to jump to a file and its name has a space, that Space opens quick look.
- A web page shows as its code. Paperview shows it as a page.

A small program, Paperview Quick Look, starts with Windows for this. It can't see what you type: Windows tells it only about Space and Esc, and only while a list of files has the keyboard. Paperview itself closes ten minutes after the last look. Switching it off removes the program.

## Going between files

One file is open at a time, or [two side by side](versions.md#two-files-side-by-side), and each keeps its page, zoom and unsaved edits while you're in another. **Alt+←** and **Alt+→** go back and forward between them, and **Ctrl+O** lists the ones you had open lately. Ctrl+W closes the file.

## The top of the window

The panel in the middle of the top bar says what's open: a file, or the folder you're [browsing](folders.md#browsing-folders). Click it to find another file, right-click it for the file's menu, and point at it for the whole path. Before the name is the folder it's in, unless the sidebar shows that. Click it to go there.

The bar under it has the tools for what's open. On the left is what you can do with it, such as **Edit** for PDFs, text and code. In the middle are the page number, which you click to go to a page, and the zoom: click the percentage to fit the window or go back to actual size. On the right, **Save** appears once there's something to save, and **⋯** has everything else. In a narrow window some of these move away to make room.

## Files in WSL

Type a Linux path such as `/home/me` in the [Open panel](#opening-files), or pick the distribution from its list of places.

You can also open files from a WSL shell, the way `code .` opens VS Code. Link the `paperview` command onto your PATH once, from wherever Paperview lives:

```bash
ln -s "/mnt/c/Users/<you>/AppData/Local/Programs/Paperview/resources/wsl/paperview" ~/.local/bin/paperview
```

For the zip, link `Paperview/resources/wsl/paperview` from the folder you extracted it to. Then:

```bash
paperview .              # the current folder
paperview reports/       # a folder and its subfolders
paperview contract.docx  # one file
paperview app.js:120     # one file, at a line
```

Run `paperview` on its own, or with `--help`, to see these examples.
