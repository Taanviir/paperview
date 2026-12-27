# Using Paperview

## Opening files

Paperview opens:

| Type | Files | Sign and save |
| --- | --- | --- |
| Word documents | .docx | Yes |
| PDFs | .pdf | Yes |
| PowerPoint slides | .pptx | Export PDF only |
| Images | PNG, JPG, GIF, WebP, BMP, AVIF, SVG, ICO | Yes |
| Spreadsheets | .xlsx, .xlsm, .xls, .ods, .csv, .tsv | No, for reading |
| Text and Markdown | .txt, .md | No, for reading |
| Web pages | .html, .htm | Export PDF only |
| Videos | .mp4, .m4v, .mov, .webm, .mkv, .ogv | No, for watching |
| Music and sound | .mp3, .m4a, .aac, .wav, .flac, .ogg, .opus | No, for listening |
| Any other text | code, JSON, logs, settings files | No, for reading |

Any other file opens as text. Code, JSON, settings files and logs show as an editor shows them: the full width of the window, in their language's colours, with line numbers and faint lines down the indentation. Click a line's number to mark the line. Long lines stay whole and scroll sideways; Alt+Z wraps them, in every file, until you press it again. **Edit** starts at the line you were reading. JSON written as one long line is laid out so you can read it; the file itself stays as it is. Of a very big file only the start shows, and a note at the top says so: 20 MB of code, logs and other text, 5 MB of Markdown, and 2 MB when its name doesn't say what it is. A file that holds data instead of text, such as a program or a zip, shows a page saying so, with a button to find it in Explorer. That includes old .doc and .ppt files. Old .xls files do open, since the spreadsheet reader handles them.

Press Ctrl+O twice, or click the folder's name in the sidebar and pick **Open**, and type a few letters of a folder's name to go there, wherever it is: `hack`, Enter. Several words can come from anywhere in its path, such as `hackathon studio`. It finds folders in your home folder, on Windows and in the WSL distributions you've used, and beside any folder you opened before. Folders you opened before come first.

Or type a path, and the panel lists what's under it:

- ↑ and ↓ pick a row, Tab or a click goes into a folder, Enter opens the file or folder.
- The panel starts on the path you're in, selected. Press Tab or End to carry on from there.
- Paths can be Windows ones (`C:\Users\me`) or Linux ones (`/home/me`). `~` stands for your home folder. A path copied from Explorer works with its quotes.
- Click **Windows** or the distribution's name beside the box to see your drives, WSL distributions, usual folders and the ones you opened before.
- **Browse files…** and **Browse folders…** open the Windows file picker instead.

You can also drop a file or folder on the window, or use the right-click menu if you [installed it](installing.md).

A folder opens with every file in it and its subfolders, grouped by subfolder. To find one, press **Ctrl+O** or click the panel in the middle of the top bar. Hidden and system folders are skipped.

With a single file open, the sidebar lists the other files in its folder. Click one to switch to it, or step through the list with **Alt+↑** and **Alt+↓** from anywhere, or ↑ and ↓ in the list. Stepping skips files in folded folders. Click a folder to fold or unfold it, which leaves the open file where it is, and double-click it to [browse it](#browsing-folders). Opening a file unfolds the folders above it.

If you open a file from somewhere else, such as from Explorer, the list changes to that file's folder. Going back to a file from the first folder brings its list back.

If another program saves the open file, Paperview reloads it within a second or two and keeps your zoom and place. If you've placed a signature or text you haven't saved, it leaves the page alone and tells you, so nothing is lost; save, then press F5. The list looks for files that came or went whenever you come back to the window, and F5 does it at once.

Paperview reopens where you left it: the same folder and file, or the folder you were browsing. Opening a file or folder from Explorer or the `paperview` command opens that instead.

### Quick look from File Explorer

Switch on **Quick look** in Settings (Ctrl+,). Then select a file in File Explorer or on the desktop and press **Space**: it shows in a small window, also when Paperview is closed.

- The arrow keys still move in File Explorer, and the window follows.
- **Space** or **Esc** closes it, and so does going to another program. After a click in the window, **Enter** or **Open** opens the file in Paperview.
- With a folder or several files selected, or while you type a name, Space does what it always does. The one exception: if you type to jump to a file and its name has a space, that Space opens quick look.
- A web page shows as its code. Paperview shows it as a page.

A small program, Paperview Quick Look, starts with Windows for this. It can't see what you type: Windows tells it only about Space and Esc, and only while a list of files has the keyboard. Paperview itself closes ten minutes after the last look. Switching it off removes the program.

### Going between files

One file is open at a time, and each keeps its page, zoom and unsaved edits while you're in another. **Ctrl+Tab** flips between the last two. **Ctrl+O** lists the ones you had open lately, and Alt+← and Alt+→ go back and forward. Ctrl+W closes the file.

### The top of the window

The panel in the middle of the top bar says what's open: a file, or the folder you're [browsing](#browsing-folders). Click it to find another file, right-click it for the file's menu, and point at it for the whole path. Before the name is the folder it's in, unless the sidebar shows that. Click it to go there. The bar also holds **Edit** for text and code, and **⋯** with everything else, each with its shortcut. **Save** appears once there's something to save. The page number and the zoom are in the page's bottom right corner. Click the page number to go to a page, **−** and **+** to zoom, and the percentage to fit the window or go back to actual size.

## Getting around

- **← and →** turn the pages of a PDF, a Word file or slides, and stop at the last. Among pictures they go to the next one. On a page wider than the window, such as a wide spreadsheet or one you've zoomed into, they scroll sideways. They never leave a document for another file: that's Alt+↑ and Alt+↓.
- **Quick open** (Ctrl+O): type a few letters of a file name, in order but not necessarily together, and press Enter. With nothing typed, it lists the files you opened most recently.
- **Back and forward** (Alt+← and Alt+→, or the mouse's side buttons) go through the files and folders you've been to, as in a browser. Files you only passed with the arrow keys count as one stop.
- **Search inside files**: in Quick open, type at least two letters and pick **Search inside files** at the end of the list. It searches Word documents, slides, spreadsheets, PDFs, Markdown and text files under the opened folder, and lists each line with a match. Pick one to open the file with Find already on that text. PDFs take longest, so they join the list as they're read.
- **Find** (Ctrl+F) searches the open document. Enter and Shift+Enter, or F3 and Shift+F3, go to the next and previous match. Esc closes it.
- **The page number** in the page's corner shows where you are while you scroll. Click it, or press Ctrl+Shift+G, and type a page number to go there.
- **Each file remembers its place.** Going back to a file opens it at the page and zoom you left it at. The last 300 files are remembered.
- **Opened files** appear in the jump list of Paperview's taskbar button, if you [installed it](installing.md).

## The sidebar

Ctrl+B or the button at the top left hides the list and gives the page the whole window. Drag the list's right edge to make it wider; double-click the edge to reset it. Paperview remembers both, and the window's size and place, for next time.

Click the folder's name for the list's options. **Sort by newest** puts the most recently changed files, and the folders holding them, first. **Refresh** (F5) looks for new files, and the button across from the name folds every folder. Point at the name to see the full path and how many files there are.

Right-click a file, or select it and press Shift+F10, for **Open in its usual app** (Word for a .docx, for example; not offered for scripts and programs, which it would run), **Show in Explorer**, **Copy path**, **Rename** (F2, right in the list), **Cut**, **Move to** and **Delete**. Folders have them too. A picture also has **Copy image**, to paste it into a chat or a document. For the open picture, Ctrl+C does the same, and copies it as it shows, turned and signed. Drag a file from the list or the card view into an email, a chat or Explorer to hand it over.

Right-click the document itself to copy, highlight or read aloud what you selected, copy a link, or do any of the usual things with the file.

**Ctrl+I**, or **Details** under **⋯**, opens the details panel: the file's size and dates, what the document says about itself (title, author, when it was written), and its outline. Click an outline entry to go there. PDFs use their bookmarks; Word files and Markdown use their headings.

The folders you're in stay at the top of the list as you scroll; click one to go to it. Each folder you open or pin remembers which of its folders were open.

Ctrl+click picks several files and folders, and Shift+click a run of them, to move or delete together. **Delete** puts them in the Recycle Bin. Files in WSL or on a network have none, so there Paperview asks first and deletes them for good.

Click the list, or press Tab until you're in it, to move through it with the keyboard:

| Keys | In the sidebar |
| --- | --- |
| ↑ ↓, Home, End | Move, showing each file as you reach it. Held down, text and pictures show in passing, and other files where you let go |
| Enter | Browse the folder; again to move into it. On a file, open it |
| Space | Fold or unfold the folder |
| → on a folder | Unfold it, then step into it |
| ← on a folder | Fold it, or go up to its parent |
| ← → on a file | Turn its pages, as anywhere else |
| A letter | Jump to the next row starting with it |
| Shift+↑ ↓ | Pick several |
| F2 | Rename |
| Delete | Delete what's picked |
| Shift+F10 or the menu key | The menu, as right-click |

### Hiding folders

Point at a folder in the list and click the eye to hide it, or select it and press **Ctrl+H**. To hide every folder with that name, right-click it or press **Ctrl+Shift+H**. The name is then hidden anywhere, which suits folders like `dist`, `venv` or `build`. Hidden folders aren't read at all, so hiding a big one also makes its parent open faster.

**Ctrl+Alt+H** shows what's hidden, among the other folders. The eye or Ctrl+H on one puts it back, or on one hidden by name, every folder with that name. After you hide a folder the next row is selected, so you can hide several in a row.

## Pinned folders

Right-click a folder and pick **Pin to sidebar** to keep it at the top of the sidebar, for places you go to often. It works on folders in the list, on cards, on the name above the list and on the folder in the top bar. Downloads, Documents, Desktop, Pictures, Videos and Music have a sign of their own. Point at one for its full path.

- Click a pinned folder to go there: the sidebar and the page both show it. Alt+← goes back to the folder and file you were on.
- Drop files on it to move them there.
- Drag it to change its place, or press Ctrl+↑ or Ctrl+↓ on it.
- Right-click it for **Unpin**.

Pinned folders also come first in **Move to…** and in the Open panel's list of places.

## Moving files

Any of these moves a file or a folder:

- **Drag** it onto a folder: a card, a row in the list, a [pinned folder](#pinned-folders), or the folder named in the top bar.
- **Cut and paste**: Ctrl+X on it, go to the other folder, then Ctrl+V. The other folder can be anywhere, so Ctrl+O twice works in between.
- **Move to…** (Ctrl+M, or the right-click menu): type a few letters of the folder's name and press Enter.

**New folder** (Ctrl+Shift+N, or under **⋯** while browsing) makes one in the folder you're looking at.

To move several at once, select them while browsing: Ctrl+click or Ctrl+Space for one, Shift+click or Shift+arrows for a run, Ctrl+A for all.

**Ctrl+Z** puts back what the last move took, one move at a time, until you close Paperview. A move never replaces anything: if the folder has something with that name, the file stays where it is and Paperview says so. Files with unsaved changes stay too. Between drives, or between Windows and WSL, only files can be moved, not folders.

## Reading aloud

**⋯** and **Read aloud**, or Ctrl+Shift+U, reads a Word, PDF, Markdown or text file to you, in English. It starts at the top of what's in view. Select some text first to hear only that. The sentence and the word being said are marked, and the page follows.

The first time, Paperview asks to download the voice, about 54 MB. After that it works without the internet. The speech is made on your computer, so your files stay there.

The bar at the bottom has the speed, from 0.5 to 3 times, and three voices: Heart, Michael and Emma. Both are remembered. Click any sentence to go on from there.

| Keys | While reading aloud |
| --- | --- |
| Space | Pause, or go on |
| Ctrl+← Ctrl+→ | A sentence back or on |
| Ctrl+↑ Ctrl+↓ | Faster or slower |
| Esc | Stop |

It leaves out page numbers, headers and footers that repeat, the dots in a table of contents, and code. A scanned PDF can't be read, since its text is part of the picture.

## Videos and music

A video starts when you click it, and goes on where you stopped the last time. A long recording starts as fast as a short one, since Paperview reads it while it plays. Stepping onto one with the arrow keys, or reopening Paperview, only shows it: press Space to start.

| Key | |
| --- | --- |
| Space, or a click on the picture | Play or pause |
| ← and → | 5 seconds back or on |
| Ctrl+↑ and Ctrl+↓ | Faster or slower, from 0.5× to 3× |
| F, or a double-click | Full screen |
| M | Mute |
| C | Subtitles on or off |

For the next file, press Alt+↓, or ↓ in the sidebar.

Subtitles show if a .srt or .vtt file beside the video has its name: `talk.srt` or `talk.en.srt` for `talk.mp4`.

A video pauses when you browse a folder, and music goes on. After another program changes an open video, such as a recording still being made, press F5 to read it again.

Paperview plays what Chromium can. Some videos in newer formats (HEVC) need a graphics card that decodes them, and some .mkv files play without sound. If one can't play, Paperview says so. It doesn't open .avi, .wmv or .flv.

## Comparing two files

**Compare** (Ctrl+D) puts another file beside the open one, to see what changed between two versions of a report or deck. Files with the same name in the folders next to this one's, such as `before\report.docx` beside `after\report.docx`, are offered first.

The older file goes on the left, going by names such as before and after, old and new, or v1 and v2, then by when each was saved. Both scroll and zoom together. Words only in the older file are marked red, words only in the newer one green. The bar at the top counts the changes; F7 and Shift+F7, or its arrows, go to the next and previous one. Esc or × goes back to the one file.

It compares the text, so a change only in a picture or a chart doesn't show.

## Earlier versions of a file

Switch on **File history** in Settings (Ctrl+,) and Paperview keeps earlier versions of your documents. It's off until you do. Then **Earlier versions…** under **⋯** shows the open file beside the version before, with what differs marked. Pick another from the list in the bar at the top right.

- **Restore** makes the file that version again. The one it replaces is kept first, so you can go back.
- The bin deletes the earlier versions of this file, and leaves the file.
- A version is kept when Paperview finds a file changed: when you open it, while it's open, when an agent changes it, and in your pinned folders, which it checks at most every ten minutes when you come to its window. It can't bring back a version it never saw.
- It keeps Word files, PDFs, slides, spreadsheets, pictures you opened, web pages, text and Markdown, up to 50 MB each. Not code, which Git keeps better, and nothing you only saw in quick look.
- Versions stay for a day after they're replaced, then the last of each day for 30 days, in 2 GB at most. The latest version of each file stays longer.
- They're on this PC, in Paperview's data folder. Deleting a file leaves its earlier versions there. Switching history off deletes all of them.
- When a version can't be kept, as on a full disk, Paperview says so once.

Windows won't change a file that's open in Word. Close it there first.

## What changed in a Git folder

In a folder that Git keeps track of, names in the sidebar are coloured by what happened since the last commit: amber for edited files and the folders they're in, green for new files. A changed file also has Git's letter for it: **M** edited, **U** new and not added to Git yet, **A** new and added, **R** renamed or moved, **D** deleted, **!** in conflict. With several repositories under one folder, each shows its number of changes beside its name.

Open an edited file and press **Show changes** at the top to see what changed in it, and **Show file** to go back.

Click a repository's number to leave only its changed files in the tree, the deleted ones too. Inside a repository the Git icon across from the folder's name does the same, and is amber when something changed; click it again to go back. From this list a file opens with its changes.

A changed file shows what it was on the left and what it is now on the right. Lines that went are red, lines that came are green, and long unchanged stretches are folded away until you click them. In a narrow window the two are one over the other. Pictures and documents show both versions side by side, as **Compare** does, and Esc leaves the new one alone.

The colours and numbers are read again when you come back to the window, save, or press F5. Paperview only looks. It never changes a repository.

It asks Git, so Git has to be installed: inside WSL for folders there, and on Windows for the rest.

## Working with agents

Paperview can be the screen of Claude Code, Codex and Pi: they show you files, see what you have open when you say "this", and mark what they changed.

It's off until you switch on **Agents** in Settings (Ctrl+,). That connects the ones you have, in all your projects, on Windows and in WSL. Restart the sessions you have open. Codex then asks you once to trust Paperview's hooks, which tell it which files Codex edits; without them it can't mark those.

Paperview adds a plugin to Claude Code (`skills/paperview` in its folder), an extension to Pi (`extensions/paperview.js`), and a marked part at the end of Codex's `config.toml`. Switching it off takes them away again, so do that before you uninstall Paperview.

Other agents that run in WSL and speak the Model Context Protocol, version 2026-07-28, can start `paperview mcp`. For those, only the files they mark show as changed.

Then talk to the agent as usual: "show me the contract", "fix what I selected", "show me what you changed".

- **Showing a file.** It opens at the line the agent means, with its comment beside it, if you're in another window, such as the agent's. While you're using Paperview a bar offers the file instead. From a folder you haven't opened, only the file itself is shown: pictures and styles kept beside it stay out until you open that folder.
- **Several files.** An agent can show a list of files, such as those it just worked on. The sidebar lists only those, each beside what it was at the last commit if Git knows it, until you press ×. The agent doesn't wait: tell it what you think in the chat.
- **What it changed.** A file an agent edited gets the agent's mark in the sidebar until you look at it, and Ctrl+O lists those files first. The bar over the file says so, with **Show changes** to see it beside what it was, **Undo** and, after that, **Redo**. × keeps the change and stops saying so. Changes add up until then. Only files the agent edits itself are marked, and ones it says a script of its changes; what you or another program change isn't. Paperview keeps a copy of each of those files from before, up to 50 MB, until you press × or close Paperview.
- **Comments** are listed in a panel on the right. What they're about is highlighted on the file, or has a box around it. Click a comment to go to its place, or a mark to find its comment. Esc closes the panel. Comments are kept by Paperview, never in the file, and follow what they're about when the file changes.
- **Boxes.** Ask an agent to point something out, such as "box the clause about the deposit", and it draws a box around that part. Without a comment, the box goes with your next click on the file.
- **Out of the way.** The button with the number of comments, at the top right, hides and shows the panel. **Save comments into a PDF…** under **⋯ → Print or export** makes a copy with them as notes that other PDF readers show too.

To show what changed, Paperview copies the documents in the agent's folder when you send it a message: Word, PDF, slides, spreadsheets, pictures, web pages, text and Markdown. The copies stay on this PC, and go once they're no longer needed, or when Paperview closes.

- Every change made in the folder while an agent worked counts, also your own. Paperview can't tell who made one.
- Code isn't listed, nor is what Git ignores. The button for Git changes shows code.
- Only text is marked. A new font or margin shows, but nothing points at it.
- A file over 50 MB is listed, without the version before.
- Nothing is tracked in a very large folder, such as your whole home folder on Windows.

You decide what they may do, under **Agents** in Settings:

- **Open files without asking.** Off, every file is offered in the bar first.
- **See what you have open.** Off, an agent has to ask you which file you mean.
- **List the files that changed.** Off, nothing is listed, and Paperview makes no copies of your documents.

What an agent can't do: change, save, move, delete or sign anything through Paperview. It reaches Paperview through a private channel on this PC, not over the network. It says so when an agent looks at what you have open. Keep in mind that what an agent reads goes to the service it runs on, and that a document can hold text meant to mislead it.

## Browsing folders

Click a folder in the list and what's in it fills the window, like large icons in Explorer. **Ctrl+G** does the same for the open file's folder, and goes back to the file when pressed again. So does Esc. The folder's name at the top of the list shows the whole opened folder.

- Folders show how many files they hold. Click one, or press Enter, to go into it. **Alt+↑** or Backspace goes up, and so does the folder before the name in the top bar. It also goes above the folder you opened. The list on the left stays on the folder you opened; **Open this folder** (Ctrl+Shift+O) puts the one you're looking at in it.
- Pictures, PDFs, Word files, slides, spreadsheets and text show a preview: the picture, or the top of the first page.
- Click a file, or press Enter on it, to open it.
- Type, or press Ctrl+F, to find a file anywhere under the opened folder.
- Point at a folder card and click the eye to hide it, or press Ctrl+H on it.
- **Show hidden folders** under **⋯**, or Ctrl+Alt+H, also shows the folders you hid and the ones Paperview always skips, such as `.git` and `node_modules`. They have a dashed outline, and you can go into them and open what's there. The eye or Ctrl+H on one you hid puts it back in the list. Paperview remembers the setting. The sidebar stays as it is, and search doesn't look inside hidden folders.
- Arrow keys move between cards. Esc goes back to the file.

## Zoom

A file opens fitted to the window. A single page, such as a picture or a one-page letter, fits whole and sits in the middle. Longer files fit the window's width. Fitting never enlarges a picture past its own pixels, or a document past 150%.

Pinch on a touchpad, or hold Ctrl and scroll, to zoom around the pointer. Ctrl+= and Ctrl+- step by 10%. Ctrl+0 or a click on the percentage fits the file again; Ctrl+1 shows it at actual size.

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

## Adding a signature

Pick **Sign and mark up** under **⋯**, then **Signature** in the bar at the bottom. Draw with the mouse or a pen, or press **Use a picture…** to use a scan of your signature. Press **Add signature** and it lands in the middle of the page you're looking at. Drag it into position and drag the blue corner to resize it.

"Save for next time" keeps it on this computer. Saved signatures show at the top the next time you press Signature; click one to place it as it was saved. Up to eight are kept, so initials and a company stamp can sit next to your signature. Hover one and press × to forget it.

**Date**, in the same bar, adds today's as text, written out in full.

**On every page**, in the bar that appears while an item is selected, puts a copy at the same spot on every other page. That's useful for initials on each page of a contract.

## Highlights and notes (PDF)

Select text in a PDF and press **Highlight** beside the selection. **Note**, in the bar that **Sign and mark up** under **⋯** opens, adds a sticky note to the page you're looking at; drag it into place. With a highlight or note selected, type its note in the bar that appears. Delete removes it.

Save PDF writes them into the PDF as standard highlights and notes, so Edge, Acrobat and other readers show them too. Notes already in a PDF show when you rest the pointer on them.

## Moving, turning, adding and deleting pages (PDF)

Pick **Edit pages…** under **⋯** to see a PDF's pages as small pictures. Click a page to select it, Ctrl+click for more, or Shift+click for all up to there. Ctrl+A selects all pages and Esc none.

- **Move**: drag a page to its new place; a line shows where it will go. Selected pages move together. Alt+← and Alt+→ move them one place at a time.
- **Turn**: the two arrows turn the selected pages left or right, as do Ctrl+Shift+R and Ctrl+R.
- **Delete** takes the selected pages out. At least one page always stays.
- **Add PDF…** puts all pages of another PDF after the selected ones, or at the end. Or drop PDFs on the pages: a line shows where theirs will go.
- **Extract…** saves the selected pages as a PDF of their own, in the order they're shown, without the files attached to the whole PDF. The pages here stay as they are.
- **Undo** (Ctrl+Z) takes back the last change, one at a time, and **Redo** (Ctrl+Y or Ctrl+Shift+Z) makes it again.

**Save** writes `name (edited).pdf`; the original stays as it is, and so do the PDFs you added pages of. Links and bookmarks still lead to the pages they did, and bookmarks keep their own order. What was on a deleted page goes from the copy too, along with its notes, form fields, bookmark and the names that links reach it by. Two things can stay: a bookmark with others under it, as their heading, and a picture the file lists for all its pages together. A digital signature in the PDF no longer counts in the copy. Pages can't be changed in a PDF that is locked against changes.

Added pages bring their links and form fields, but not their PDF's bookmarks. If a form field has the same name as one that's already there, it gets a number, such as `name (2)`: fields with one name would all be filled in at once. Pages of a PDF that is locked or needs a password can't be added.

## Adding text

Pick **Sign and mark up** under **⋯**, then **Text**, and type. Drag the text into position. Double-click it to edit it again. While it's selected, a second bar at the bottom sets the size and colour.

Click an item to select it, and press Delete or the × on it to remove it.

## Saving

| File type | Save | Export PDF |
| --- | --- | --- |
| Word document | **Save** writes `name (signed).docx`. The items go in as pictures that float over the page, so they stay put when the file is opened in Word. | Yes |
| PDF | **Save** writes `name (signed).pdf`: the original PDF with the items drawn on, so its text stays selectable and searchable. With its pages edited, it writes `name (edited).pdf`. | Yes |
| Image | **Save** writes `name (signed).png` (or .jpg/.webp to match the original) at the picture's full size. SVG drawings are saved as PNG at twice the size shown. | Yes |
| Slides | No save of their own. Use Export PDF to keep a signed copy. | Yes |

Saving never changes the original file. Text you add is saved as a picture, so it can't be edited as text in Word afterwards.

**Export PDF** (Ctrl+Shift+S, or **⋯ → Print or export**) saves the pages exactly as you see them, items included. For a PDF, Save is better: Export PDF prints the pages as pictures. Use it only for a PDF that is locked against changes, which Save can't write to.

## Editing text, code and Markdown

**Edit** (Ctrl+E) turns a text file into an editor. **Save** (Ctrl+S) writes it, and **Done** (Ctrl+E again) goes back to reading. It works on code, JSON, logs, settings, .txt, .md and .html files up to 2 MB. Word documents, slides, sheets and PDFs can't be edited.

- A dot beside a file's name, in the top bar and the sidebar, means it has changes you haven't saved. You can open other files meanwhile: each keeps its changes, its undo history and its place. Ctrl+O lists unsaved files first. Closing the file or Paperview asks first.
- Unsaved changes are copied to Paperview's own folder as you type. After a crash or a power cut, the files open again with your changes in them. If a file can't be opened any more, Paperview asks whether to save your changes as a copy or delete them.
- Markdown shows a live preview beside the text, which scrolls along. In a narrow window there's only the text.
- If another program changes a file you're editing, the editor takes the new text over when you had no changes of your own. When you had, it shows yours with the differences marked, and you choose: **Keep mine** or **Take the one on disk**, for the whole file or for each place.
- Saving changes only what you typed. The file keeps its encoding, its line endings and its last line as they were.

| Keys | In the editor |
| --- | --- |
| Ctrl+F | Find and replace |
| Ctrl+D | Add a cursor at the next same word |
| Alt+↑ ↓ | Move the line |
| Ctrl+/ | Comment the line out, or back in |
| Tab, Shift+Tab | Indent, as the file already does. Press Esc first to move on to the next button instead. |
| Alt+Z | Wrap long lines |
| Ctrl+=, Ctrl+-, Ctrl+0 | Text size |

Paperview's other shortcuts work from the editor too, such as Ctrl+O and Ctrl+B.

## Spreadsheets and text

Spreadsheets have their sheets in a bar at the bottom, which stays while you scroll. **Ctrl+Page Up** and **Ctrl+Page Down** go through them, each keeps its place, and the file opens again on the one you left. Two workbooks compared share one bar, with a dot on each sheet that differs.

### Finding your way in a spreadsheet

Click a cell, and the bar at the bottom says what you can do with it. Double-click does it at once, and a right-click lists everything. The file itself never changes.

- **Only this value.** Leaves the rows that have the same in that column. Do it again in another column to narrow it further. Each one is a tag at the top right: click it, or press Esc, to bring the other rows back.
- **Where from?** Says in words how a total is worked out, such as "Adds up Price in Bookings where Status is Open", and lights up the cells it reads. **Show them** goes to those on another sheet. A formula that's hard to put in words shows as it is.
- **Several cells.** Drag over them, or click one and Shift+click another. The bar gives their sum, average and count. Ctrl+C copies them so that they paste into Excel as cells. Ctrl+A picks them all.
- **A row like a page.** Click its number and it opens at the side, each value under its column's heading. ↑ and ↓ go to the next row, Esc closes it. Text in it can be selected and copied in part.

Leaving only some rows needs column headings. In a sheet where Paperview finds none, it isn't offered. A value that's in merged cells counts for the first row of them.

### How they look

They show with column letters and row numbers, merged cells, column widths and the number formats from the file. In .xlsx and .xlsm files the cells also keep their colours, bold and italic text, borders and alignment, and pale colours go darker in the dark theme. So do colours that depend on a cell's value, when a rule compares cells or uses a formula. Colour scales, data bars, charts and pictures aren't shown.

A file made by a script can hold formulas with no results saved. Paperview works out the common ones, such as SUM, COUNTIFS and IF, and shows the formula itself for the others. A very large sheet shows its first 5,000 rows.

Long text wraps instead of making a column very wide. The heading row stays in view as you scroll: the rows frozen in Excel, or the first row that looks like headings.

Drag the edge of a column's letter to make the column wider or narrower, and double-click it to go back. This changes only what you see, not the file, and lasts until you close it.

### Zips and emails

A zip shows what's in it. Click a file to open it; nothing else is unpacked. Its name in the top bar, or Alt+↑, goes back to it. Files locked with a password can't be opened.

An email (.eml, or .msg from Outlook) shows who wrote it, when, the message and what's attached. Pictures that would load from the internet are left out, since they tell the sender you read it. Outlook emails that hold only Outlook's own kind of text show without their fonts and colours, and an email attached to one is listed but can't be opened.

A file opened from a zip or an email is a copy that goes when Paperview closes, so it can't be edited here. **Save** and **Export PDF** suggest your Downloads folder.

### Web pages

An HTML file shows as the page it is, with its scripts running. **Show the code** (Ctrl+Shift+V, or under **⋯**) shows its source instead, and Paperview remembers which you prefer. While you edit one, the page shows beside the code and follows what you type. Zoom, Find, Print and Export PDF work on the page, and **Open in browser** opens it in your default browser.

A page runs apart from Paperview:

- From your PC it gets only the styles, scripts, pictures, fonts and media in its own folder and below. It can't read other files, not even ones beside it, so a video's separate subtitles don't show.
- The internet is off. If the page asks for it, a bar names the sites, and **Allow** turns it on for that file until it changes or you close Paperview. Windows asks you to confirm. A page from an email or a zip never gets it.
- It can't use the camera, clipboard or location, download files, or open windows. Links to the web ask first, then open in your browser. A link to a file in the page's folder opens here.

A page that's part of an app, such as a React project's `index.html`, needs the app's own server and stays empty. Paperview says so.

Text files show as they are, wrapped at the page edge.

Markdown files show formatted:

- Links to other files open them in Paperview, and links to headings go there.
- Pictures next to the file show. Pictures on the web show as their description, since a document can't reach the network.
- Mermaid diagrams are drawn, code is coloured, and task lists show their boxes ticked or not.
- The settings block some tools put at the top, between `---` lines, shows as a small table.
- HTML inside a Markdown file shows as text.

You can select and copy text in spreadsheets, text files and PDFs.

If you close Paperview or open another file with unsaved items, it asks first.

## Shortcuts

Press F1, or choose **Keyboard shortcuts** in Settings, for the ones that work with what's open. **Show all** adds the rest. The menus show them too.

## What looks different from Office

Pages are drawn by [docx-preview](https://github.com/VolodymyrBaydalka/docxjs), [pptx-renderer](https://github.com/aiden0z/pptx-renderer) and [SheetJS](https://sheetjs.com), not by Office. PDFs are drawn by [PDF.js](https://mozilla.github.io/pdf.js/), the reader built into Firefox, so they look as they should. For Office files, most look the same, but:

- Page breaks in long Word documents can land in different places.
- A landscape section in a portrait document is shown on a portrait page.
- Page numbers count from the first page, also where a Word document starts them again or writes them as i, ii, iii.
- Complex slides can differ, such as a chart's legend or the placement of its labels.

Files show in their own fonts. One that isn't on your PC, such as Aptos without Office, is drawn in the nearest that is, so lines can break elsewhere than they did. **Details** (Ctrl+I) says which.

## Links in documents

Clicking a web or email link in a document asks first, showing the address, then opens it in your browser or mail app. Any other kind of link does nothing. A document can't load files from your computer or the network. HTML files have [rules of their own](#web-pages).

## Presenting, turning and printing

- **Present** (Shift+F5) fills the screen with one page at a time, as PowerPoint's slide show does. Arrow keys, Space or a click move by page; past the last page they go on to the next file, so a folder of pictures plays as a slideshow. Esc ends it.
- **Turn** a picture or PDF with Ctrl+R, or Ctrl+Shift+R the other way. **Save** (Ctrl+S) writes a turned copy, `name (turned)`. Signatures placed on a turned PDF are saved upright as you placed them.
- **Print** (Ctrl+P) opens Windows' print dialog, with the pages laid out as Export PDF lays them out.

## Light and dark

Paperview follows Windows' light or dark setting. **Theme** in Settings (Ctrl+,) switches between that, light and dark. Word documents, PDFs and slides keep their own white pages; the pages Paperview draws itself, for text, Markdown and spreadsheets, go dark with the rest.

## If something goes wrong

If the window stops, Paperview starts it again with the same folder and file. If it stops again within a minute, the file it stopped on stays closed. Text you were editing comes back; a signature or text you had placed but not saved doesn't.

What went wrong is written to a small log on your PC, which goes nowhere by itself. **Problem log** in **Settings** opens its folder, once there is one. It can hold names of files and folders.

## New versions

See [Update](installing.md#update).
