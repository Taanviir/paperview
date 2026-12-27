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

Press Ctrl+O, or click the folder's name in the sidebar and pick **Open**, and type a few letters of a folder's name to go there, wherever it is: `hack`, Enter. Several words can come from anywhere in its path, such as `hackathon studio`. It finds folders in your home folder, on Windows and in the WSL distributions you've used, and beside any folder you opened before. Folders you opened before come first.

Or type a path, and the panel lists what's under it:

- ↑ and ↓ pick a row, Tab or a click goes into a folder, Enter opens the file or folder.
- The panel starts on the path you're in, selected. Press Tab or End to carry on from there.
- Paths can be Windows ones (`C:\Users\me`) or Linux ones (`/home/me`). `~` stands for your home folder. A path copied from Explorer works with its quotes.
- Click **Windows** or the distribution's name beside the box to see your drives, WSL distributions, usual folders and the ones you opened before.
- **Browse files…** and **Browse folders…** open the Windows file picker instead.

You can also drop a file or folder on the window, or use the right-click menu if you [installed it](installing.md).

A folder opens with every file in it and its subfolders, grouped by subfolder. To find one, press **Ctrl+P** or the search icon across from the folder's name. Hidden and system folders are skipped.

With a single file open, the sidebar lists the other files in its folder. Click one to switch to it, or step through the list with the arrow keys: ← and → from anywhere, ↑ and ↓ in the list. On a page wider than the window, such as a wide spreadsheet or one you've zoomed into, ← and → scroll sideways instead, and stop at the edge. Stepping skips files in folded folders. Click a folder to fold or unfold it, which leaves the open file where it is, and double-click it to [browse it](#browsing-folders). Opening a file unfolds the folders above it.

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

One file is open at a time, and each keeps its page, zoom and unsaved edits while you're in another. **Ctrl+Tab** flips between the last two. **Ctrl+P** lists the ones you had open lately, and Alt+← and Alt+→ go back and forward. Ctrl+W closes the file.

### The top of the window

The top bar shows the path of the open file, or of the folder you're [browsing](#browsing-folders). Click a part of it to go to that folder, or the arrow to go up. The bar also holds **Edit** for PDFs, text and code, and **⋯** with everything else, each with its shortcut. **Save** appears once there's something to save. In a long path, the folders further up are behind **⋯**. The page number and the zoom are in the page's bottom right corner. Click the page number to go to a page, **−** and **+** to zoom, and the percentage to fit the window or go back to actual size.

## Getting around

- **Quick open** (Ctrl+P): type a few letters of a file name, in order but not necessarily together, and press Enter. With nothing typed, it lists the files you opened most recently.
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

**Ctrl+I**, or **Details** under **⋯**, opens the details panel: the file's size and dates, what the document says about itself (title, author, when it was written), and its outline. Click an outline entry to go there. PDFs use their bookmarks; Word files and Markdown use their headings.

The folders you're in stay at the top of the list as you scroll; click one to go to it. Each folder you open or pin remembers which of its folders were open.

Ctrl+click picks several files and folders, and Shift+click a run of them, to move or delete together. **Delete** puts them in the Recycle Bin. Files in WSL or on a network have none, so there Paperview asks first and deletes them for good.

Click the list, or press Tab until you're in it, to move through it with the keyboard:

| Keys | In the sidebar |
| --- | --- |
| ↑ ↓, Home, End | Move, showing each file as you reach it. Held down, text and pictures show in passing, and other files where you let go. ← and → do the same |
| Enter | Browse the folder; again to move into it. On a file, open it |
| Space | Fold or unfold the folder |
| → on a folder | Unfold it, then step into it |
| ← on a folder | Fold it, or go up to its parent |
| ← → on a file | Previous and next file, or scroll sideways, as anywhere else |
| A letter | Jump to the next row starting with it |
| Shift+↑ ↓ | Pick several |
| F2 | Rename |
| Delete | Delete what's picked |
| Shift+F10 or the menu key | The menu, as right-click |

### Hiding folders

Point at a folder in the list and click the eye to hide it, or select it and press **Ctrl+H**. To hide every folder with that name, right-click it or press **Ctrl+Shift+H**. The name is then hidden anywhere, which suits folders like `dist`, `venv` or `build`. Hidden folders aren't read at all, so hiding a big one also makes its parent open faster.

**Ctrl+Alt+H** shows what's hidden, among the other folders. The eye or Ctrl+H on one puts it back, or on one hidden by name, every folder with that name. After you hide a folder the next row is selected, so you can hide several in a row.

## Pinned folders

Right-click a folder and pick **Pin to sidebar** to keep it as a tile at the top of the sidebar, for places you go to often. It works on folders in the list, on cards, on the name above the list and on the parts of a path. The tile has the folder's first letter, or a sign for Downloads, Documents, Desktop, Pictures, Videos and Music. Point at it for the full name and path.

- Click a pinned folder to go there: the sidebar and the page both show it. Alt+← goes back to the folder and file you were on.
- Drop files on it to move them there.
- Drag it to change its place, or press Ctrl and an arrow key on it.
- Right-click it for **Unpin**.

Pinned folders also come first in **Move to…** and in the Open panel's list of places.

## Moving files

Any of these moves a file or a folder:

- **Drag** it onto a folder: a card, a row in the list, a [pinned folder](#pinned-folders), or a part of the path at the top.
- **Cut and paste**: Ctrl+X on it, go to the other folder, then Ctrl+V. The other folder can be anywhere, so Ctrl+O works in between.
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

While one is open, ← and → don't go to the next file. ↑ and ↓ in the sidebar do.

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

Paperview can be the screen of Claude Code, Codex and Pi: they show you files, see what you have open when you say "this", ask for your review, and show what they changed.

It's off until you switch on **Agents** in Settings (Ctrl+,). That connects the ones you have, in all your projects, on Windows and in WSL. Restart the sessions you have open. Codex then asks you once to trust Paperview's hooks, which tell it when Codex starts and finishes; without them it can't show what changed.

Paperview adds a plugin to Claude Code (`skills/paperview` in its folder), an extension to Pi (`extensions/paperview.js`), and a marked part at the end of Codex's `config.toml`. Switching it off takes them away again, so do that before you uninstall Paperview.

Other agents that run in WSL and speak the Model Context Protocol, version 2026-07-28, can start `paperview mcp`. They don't get **What changed**.

Then talk to the agent as usual: "show me the contract", "fix what I selected", "let me review it".

- **Showing a file.** It opens at the line the agent means, with its comment beside it. If you're in the middle of something, such as editing, Paperview offers the file instead. From a folder you haven't opened, only the file itself is shown: pictures and styles kept beside it stay out until you open that folder.
- **A review.** The agent's question waits in a bar at the top, and Paperview's icon in the taskbar gets a dot. **Review** lists only the files it's about, each beside what it was at the last commit. **Looks good** says so, **Send back** has the agent ask you what to change, and **Close** answers nothing. None of them commits or changes a file.
- **What changed.** When an agent is done, a bar says which documents it made, changed or deleted. **Show changes** lists them, each beside what it was before your message, with the words and cells that differ marked. Changes you haven't looked at add up until you do. **Undo** puts the open file back as it was, **Undo all** every one, and **Redo** takes that back, until you press **Close**. A file the agent made goes to the Recycle Bin. The agent isn't told.
- **Comments** are listed in a panel on the right. What they're about is highlighted on the file, or has a box around it. Click a comment to go to its place, or a mark to find its comment. Esc closes the panel. Comments are kept by Paperview, never in the file, and follow what they're about when the file changes.
- **Boxes.** Ask an agent to point something out, such as "box the clause about the deposit", and it draws a box around that part. Without a comment, the box goes with your next click on the file.
- **Out of the way.** The button with the number of comments, at the top right, hides and shows the panel. **Save comments into a PDF…** under **⋯** makes a copy with them as notes that other PDF readers show too.

To show what changed, Paperview copies the documents in the agent's folder when you send it a message: Word, PDF, slides, spreadsheets, pictures, web pages, text and Markdown. The copies stay on this PC, and go once they're no longer needed, or when Paperview closes.

- Every change made while the agent worked counts, also your own.
- Code isn't listed, nor is what Git ignores. The button for Git changes shows code.
- Only text is marked. A new font or margin shows, but nothing points at it.
- A file over 50 MB is listed, without the version before.
- Nothing is tracked in a very large folder, such as your whole home folder on Windows.

What an agent can't do: change, save, move, delete or sign anything through Paperview. It reaches Paperview through a private channel on this PC, not over the network. It says so when an agent looks at what you have open. Keep in mind that what an agent reads goes to the service it runs on, and that a document can hold text meant to mislead it.

## Browsing folders

Click a folder in the list and what's in it fills the window, like large icons in Explorer. **Ctrl+G** does the same for the open file's folder, and goes back to the file when pressed again. So does Esc. The folder's name at the top of the list shows the whole opened folder.

- Folders show how many files they hold. Click one, or press Enter, to go into it. **Alt+↑** or Backspace goes up, and so do the arrow and the path in the top bar. From a file, Alt+↑ goes to its folder. It also goes above the folder you opened. The path shows the nearest folders up there in grey, and a click goes to one. The list on the left stays on the folder you opened; **Open this folder** (Ctrl+Shift+O) puts the one you're looking at in it.
- Pictures and PDFs show a preview: the picture, or a PDF's first page.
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

Pick **Add signature** under **⋯**, then draw with the mouse or a pen, or press **Load image…** to use a scan of your signature. Press **Add signature** and it lands in the middle of the page you're looking at. Drag it into position and drag the blue corner to resize it.

"Save for next time" keeps it on this computer. Saved signatures show at the top the next time you press Signature; click one to place it as it was saved. Up to eight are kept, so initials and a company stamp can sit next to your signature. Hover one and press × to forget it.

**Add today's date** adds it as text, written out in full.

**On every page**, in the bar that appears while an item is selected, puts a copy at the same spot on every other page. That's useful for initials on each page of a contract.

## Highlights and notes (PDF)

Select text in a PDF and press **Highlight**, **Underline** or **Strike out** beside the selection. **Add note** under **⋯** adds a sticky note to the page you're looking at; drag it into place. With a highlight or note selected, type its note in the bar that appears. Delete removes it.

**Save** writes them into the PDF as standard highlights and notes, so Edge, Acrobat and other readers show them too. Notes already in a PDF show when you rest the pointer on them.

## Filling in forms (PDF)

Fields that a PDF has for filling in are tinted blue. Click one and type, tick or pick; Tab goes to the next. Ctrl+Z takes back the last change, one field at a time once you've left it, and Ctrl+Y makes it again. A field that is on several pages is filled in on all of them.

**Save** writes `name (filled).pdf`, and the original stays as it is. The fields stay fields, so you or others can change them later, in other programs too. You can also sign and fill in a form at once; the copy is then `name (signed).pdf`. Export PDF and Print put what you filled in on the page.

Letters that the form's own font doesn't have, such as Arabic or Chinese in many forms, are saved with a picture of them, so that every program shows them. In a PDF that is locked but may be filled in, that picture can't be added, and some programs show those fields empty.

Paperview doesn't run a form's scripts, so totals aren't added up and dates aren't checked. Buttons do nothing. New fields are made by [editing the PDF](#editing-a-pdf). If a PDF is locked against filling in, its fields only show what they hold.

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

## Editing a PDF

Press **Edit** (Ctrl+E) on an open PDF. A bar of tools comes up over the page, and **Done** or Esc goes back to reading.

- **Change text**: with **Text** picked, point at the page and a frame shows what a click would change: a line or a paragraph. Click it and type. It keeps its font, size and colour, or gets those you pick in the bar.
- **Add text**: click an empty spot and type, in any language. Arabic, Urdu and Hebrew run from right to left by themselves. The bar has the font, size, bold, italic, alignment and colour; the next text starts with the same. Drag the text to move it, and double-click it to change it again. Drag the handle on its side to make its lines shorter.
- **White out**: drag over a part of the page to cover it. The text under it is also taken out of the saved copy, both the PDF's own and any you added before. A picture under it is only covered, and so stays in the file: don't rely on this to hide something in a scan. Form fields, notes and links under it stay too.
- **Picture** and **Sign** put one on the page. Drag the corner to change its size.
- **Highlight, underline, strike out**: pick one, then select text.
- **Draw, line, arrow, box, circle**: drag on the page. The bar has the colour and the thickness, and for a box or circle also the fill. Switch **Outline** off for one without a border.
- **Write on a box**: click inside a selected box, circle or white-out and type. That's how to change text in a scan: cover it, then write on top.
- **Link**: drag over what should be a link, and type a web address, an email address or a page number.
- **Form field**: drag where it should be, then pick the kind: a line of text, several lines, a tick box or a list to pick from.
- **Find and replace** (Ctrl+H) changes a word everywhere in the PDF, in the font it was in.

**Undo** (Ctrl+Z) takes back one change at a time, and **Redo** (Ctrl+Y or Ctrl+Shift+Z) makes it again. Delete removes the selected item, and the arrow keys nudge it. **Save** writes `name (edited).pdf`; the original stays as it is. What you typed is real text in it, which can be searched and copied.

Some limits come from how PDFs are made:

- Text that gets longer doesn't push what's below it down, and never moves on to the next page.
- A line with a word in bold or italics gets one look when you change it.
- Many PDFs hold only the letters they use. When one you type is missing, the text is shown in the nearest font on your computer.
- The text in a scan is part of the picture, so it can't be changed. Cover it and write on top.
- A PDF that is locked against changes can't be edited. A digital signature in the PDF no longer counts in the copy.

## Adding text to other files

Pick **Add text** under **⋯** and type. Drag the text into position. Double-click it to edit it again. While it's selected, a bar at the bottom sets how it looks.

Click an item to select it, and press Delete or the × on it to remove it.

## Saving

| File type | Save | Export PDF |
| --- | --- | --- |
| Word document | **Save** writes `name (signed).docx`. The items go in as pictures that float over the page, so they stay put when the file is opened in Word. | Yes |
| PDF | **Save** writes `name (edited).pdf`: the original PDF with your changes in it, so its text stays selectable and searchable. With only a signature added it's `name (signed).pdf`, and with only its fields filled in, `name (filled).pdf`. | Yes |
| Image | **Save** writes `name (signed).png` (or .jpg/.webp to match the original) at the picture's full size. SVG drawings are saved as PNG at twice the size shown. | Yes |
| Slides | No save of their own. Use Export PDF to keep a signed copy. | Yes |

Saving never changes the original file. In a Word document or an image, text you add is saved as a picture, so it can't be edited as text afterwards. In a PDF it's real text.

**Export PDF** (under **⋯**, or Ctrl+E for documents other than PDFs) saves the pages exactly as you see them, items included. For a PDF, Save is better: Export PDF prints the pages as pictures. Use it only for a PDF that is locked against changes, which Save can't write to.

## Editing text, code and Markdown

**Edit** (Ctrl+E) turns a text file into an editor. **Save** (Ctrl+S) writes it, and **Done** (Ctrl+E again) goes back to reading. It works on code, JSON, logs, settings, .txt, .md and .html files up to 2 MB. PDFs have [an editor of their own](#editing-a-pdf). Word documents, slides and sheets can't be edited.

- A dot beside a file's name, in the top bar and the sidebar, means it has changes you haven't saved. You can open other files meanwhile: each keeps its changes, its undo history and its place. Ctrl+P lists unsaved files first. Closing the file or Paperview asks first.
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

Paperview's other shortcuts work from the editor too, such as Ctrl+P and Ctrl+B.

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

A zip shows what's in it. Click a file to open it; nothing else is unpacked. The arrow at the top left, or Alt+↑, goes back to the zip. Files locked with a password can't be opened.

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

Press F1, or choose **Keyboard shortcuts** under **⋯**, for the list. The menus show them too.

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
- **Print** (Ctrl+Shift+P) opens Windows' print dialog, with the pages laid out as Export PDF lays them out.

## Light and dark

Paperview follows Windows' light or dark setting. **Theme** in Settings (Ctrl+,) switches between that, light and dark. Word documents, PDFs and slides keep their own white pages; the pages Paperview draws itself, for text, Markdown and spreadsheets, go dark with the rest.

## If something goes wrong

If the window stops, Paperview starts it again with the same folder and file. If it stops again within a minute, the file it stopped on stays closed. Text you were editing comes back; a signature or text you had placed but not saved doesn't.

What went wrong is written to a small log on your PC, which goes nowhere by itself. **Show problem log** in **About and updates** opens its folder, once there is one. It can hold names of files and folders.

## New versions

See [Update](installing.md#update).
