# Using Paperview

F1 shows every shortcut in the app. This page covers what the shortcuts don't explain.

## What it opens

| Type | Files | Sign and save |
| --- | --- | --- |
| Word documents | .docx | Yes |
| PDFs | .pdf | Yes |
| Slides | .pptx | As a PDF |
| Pictures | .png, .jpg, .gif, .webp, .bmp, .avif, .heic, .heif, .svg, .ico | Yes |
| Spreadsheets | .xlsx, .xlsm, .xls, .ods, .csv, .tsv | No |
| Text and Markdown | .txt, .md | No, but you can edit them |
| Web pages | .html, .htm | No, but you can edit them |
| Emails | .eml, .msg | No |
| Zip files | .zip | No |
| Videos | .mp4, .m4v, .mov, .webm, .mkv, .ogv | No |
| Music | .mp3, .m4a, .aac, .wav, .flac, .ogg, .opus | No |
| Code, logs, settings | anything that holds text | No, but you can edit them |

Old .doc and .ppt files don't open.

Of a very large file, only the start shows: 100 MB of text or code, 5 MB of Markdown, and 2 MB of a type Paperview doesn't know. Files over 1 GB don't open, except videos and music.

## Finding files

Ctrl+O, or a click on the panel in the middle of the top bar, opens the search. Before you type, it lists the files and folders you opened last.

- **By name.** Type a few letters of a file or folder. Files come from the open folder. Folders can be anywhere in your home folder, or near a folder you've opened before, in WSL too.
- **By path.** Type a Windows path such as `C:\Users\me`, or a Linux one such as `/home/me` or `~`. The list shows what's in there. Tab goes into the folder you're on.
- **Inside files.** Type at least two letters and pick **Search inside files**. It looks in Word documents, slides, sheets, PDFs and text under the open folder. Headers, footnotes and notes to slides count too. Pick a line to open the file at that place.
- **With the system's own window.** **Browse files** and **Browse folders** are at the bottom.

You can also drop a file or folder on the window.

Ctrl+F searches the open file. Enter or F3 goes to the next match, and Shift+F3 to the one before.

Arabic words are found with or without their vowel signs, and however their alef, yeh or teh marbuta is written. That goes for the search inside files too.

## Quick look from File Explorer

This is only on Windows.

Switch on **Quick look** in Settings (Ctrl+,). Then select a file in File Explorer or on the desktop and press Space. It shows in a small window, even while Paperview is closed.

- The arrow keys still move in File Explorer, and the window follows.
- Space or Esc closes it, and so does going to another program. After a click in the window, Enter or **Open** opens the file in Paperview.
- With a folder or several files selected, or while you type a name, Space does what it always does.
- A web page shows as its code.

For this, a part of Paperview starts with Windows and stays running. It can't see what you type: Windows tells it only about Space and Esc, and only while a list of files has the keyboard. Switching Quick look off ends it.

## Going between files

One file is open at a time. Each of the last 300 opens again at the page and zoom you left it at.

- Alt+↑ and Alt+↓ go to the previous and next file in the folder.
- Alt+← and Alt+→, or the mouse's side buttons, go back and forward.
- ← and → go to the previous and next page, or picture. When the page is wider than the window, they move it sideways. In a video they skip five seconds.
- Ctrl+Tab goes between your last two files.

If another program saves the open file, Paperview shows the new version within a couple of seconds.

## The sidebar

Ctrl+B shows or hides it. Drag its edge to make it wider.

Click a folder to open or close it in the list, and double-click it to see what's in it as large icons. The panel in the middle of the top bar says what's open. Click it to search, or right-click it for the file's menu. A file's own headings are in its details (Ctrl+I).

Click the folder's name at the top to sort by newest or show hidden folders. The button beside it collapses every folder.

- **Pin** a folder from its right-click menu to keep it at the top of the sidebar. Drag pinned folders to change their order.
- **Hide** a folder with the eye at the end of its row, or with Ctrl+H. Ctrl+Shift+H hides every folder with that name. Ctrl+Alt+H shows hidden folders, and the eye or Ctrl+H puts one back.

## Browsing folders

Ctrl+G shows the open file's folder as large icons, with previews of pictures, PDFs, documents, slides and text. Press it again to go back to the file. Alt+↑ goes up a folder. **Open this folder** at the top puts the folder you're looking at in the sidebar.

## Moving, renaming and deleting

These work in the sidebar and among the large icons. Ctrl+click and Shift+click pick several files.

- **Move** by dragging onto a folder, with Ctrl+X and Ctrl+V, or with Ctrl+M and the folder's name. Ctrl+Z moves them back. Nothing is ever replaced.
- **Rename** with F2, and make a **new folder** with Ctrl+Shift+N.
- **Delete** with the Delete key. Files go to the Recycle Bin, or the Trash on Linux. WSL and network folders have none, so there Paperview asks first, and then they're gone for good.

Drag files out of Paperview to drop them in an email or a folder.

## Git

In a Git repository, the sidebar colours what changed since the last commit. Each file has a letter: **M** edited, **A** new and added, **U** new and not added, **D** deleted, **R** renamed or moved, **!** in conflict. The button beside the folder's name lists only those files.

**Show changes** at the top puts a text file beside how it was, with the unchanged parts folded. Documents, PDFs and slides open in the [comparison](#comparing-two-files) instead.

Paperview only looks. It never changes a repository. For repositories in WSL it uses the Git in there. For those on a Windows drive you need Git for Windows. A repository there that names files on another computer shows no changes, since only looking at them would send that computer your Windows sign-in.

## Comparing two files

Ctrl+D asks for a second file and suggests ones with nearly the same name. It works for documents, PDFs, slides, spreadsheets, pictures and text.

The older file is on the left. Words only it has are red, and words only the newer one has are green. F7 and Shift+F7 go through the changes. Only text is compared, so a changed picture isn't marked.

Two workbooks show the same sheet side by side, starting with the first one that differs. A dot marks each sheet that isn't the same in both.

## Earlier versions of a file

Switch on **File history** in Settings (Ctrl+,) and Paperview keeps earlier versions of your documents. It's off until you do. Then **Earlier versions** in the ... menu shows the open file beside the version before, with what changed marked. The date in the bar at the bottom lists the others.

- **Restore** makes the file that version again. The one it replaces is kept first, so you can go back.
- The bin deletes the earlier versions of this file and leaves the file.
- A version is kept when Paperview finds a file changed: when you open it, while it's open, and in your pinned folders, which it checks every ten minutes at most when you come back to its window. It can't bring back a version it never saw.
- It keeps documents, PDFs, slides, spreadsheets, web pages, text, Markdown and pictures you opened, up to 50 MB each. It doesn't keep code, which Git does better.
- Every version stays for a day after it's replaced, then the last one of each day for 30 days, in 2 GB at most.
- They're on this PC, in `%APPDATA%\Paperview Blood\history`. Switching history off deletes all of them.

## Signing and marking up

Pick **Add signature**, **Add text** or **Add today's date** in the ... menu. The other tools are then in a bar at the bottom. While something you added is selected, the bar shows what you can change about it.

- **Sign.** Draw your signature or load a picture of it. **Keep for next time** saves it on this PC, up to eight of them.
- **Text** and **Date** add words. The bar changes the text, its size and its colour.
- **Note** and **Highlight** are for PDFs. Other PDF readers show them too. You can also select text and right-click it to highlight.

Drag anything you added to move it, and drag a signature's corner to resize it. **On every page** copies a signature or text to the other pages. Delete removes it.

## Changing the pages of a PDF

Pick **Edit pages** in the ... menu to see the pages as small pictures. Click one to select it, Ctrl+click for more, or Shift+click for all up to there. Ctrl+A selects them all.

- **Move** them by dragging. A line shows where they'll go. Alt+← and Alt+→ move them one place at a time.
- **Turn** them with the two arrows, or Ctrl+R and Ctrl+Shift+R.
- **Delete** them with the bin or the Delete key. One page always stays.
- **Add PDF** puts all pages of another PDF after the selected ones, or at the end. You can also drop a PDF on the pages, from the sidebar or from another program.
- **Extract** saves the selected pages as a PDF of their own. The pages here stay as they are.
- **Undo** with Ctrl+Z, and **redo** with Ctrl+Y.

**Save** makes a copy named `name (edited).pdf`. The original stays as it is. Links and bookmarks still lead to the pages they did. What was on a deleted page is gone from the copy too: its text, notes, form fields and bookmark. A digital signature in the PDF no longer counts in the copy.

Added pages bring their links and form fields, but not their PDF's bookmarks. A PDF that is locked or needs a password can't be changed or added.

## Saving, exporting and printing

**Save** (Ctrl+S) writes a copy named `name (signed)` where you choose. The original stays as it was.

**Export PDF** works on documents, slides, the sheet you're on, pictures, text and web pages. It's Ctrl+Shift+S, and **Print** is Ctrl+P. Both are in the ... menu.

Ctrl+R turns a picture or PDF, and saving then keeps the turn.

## Editing text

**Edit** (Ctrl+E) opens text, code, Markdown and web pages up to 2 MB. **Save** writes the file, and **Done** goes back to reading.

- Markdown and web pages show the result beside the text, when the window is wide enough.
- You can open other files before saving. A dot marks the ones with changes, and Paperview asks before it closes them.
- Older files in Arabic, Hebrew, Russian, Chinese, Japanese or Korean often don't say how their letters are stored. Paperview works it out from the text, and saves the file the same way. If a very short file shows the wrong letters, that guess was wrong.
- Unsaved changes are kept on disk while you type, so they come back after a crash.
- If another program changed the file too, a bar at the top lets you choose **Keep mine** or **Use theirs** for each place, or for all of them.

| Keys | In the editor |
| --- | --- |
| Ctrl+D | A cursor at the next same word |
| Alt+↑ Alt+↓ | Move the line |
| Ctrl+/ | Comment the line out, or back in |
| Tab, Shift+Tab | Indent, and back |
| Alt+Z | Wrap long lines |

## Code

Code fills the window, with line numbers. Click a number to select its line. Alt+Z wraps long lines while you read, too.

## Spreadsheets

Each sheet has a tab at the bottom. Ctrl+Page Up and Ctrl+Page Down go through them, each keeps its place, and the file opens again on the one you left. Drag the edge of a column's letter to change its width, and double-click it to go back. That doesn't change the file. Select cells and press Ctrl+C to paste them into Excel.

Click a cell, and the bar at the bottom says what you can do with it. A double-click does it at once, and a right-click lists everything. The file itself never changes.

- **Only** and the cell's value, such as **Only Open**, leaves the rows with that value in the column. Do it again in another column to narrow it further. Click the tag in the bar, or press Esc, to bring the other rows back.
- **Where from?** says in words how a total is worked out, such as "Adds up Price in Bookings where Status is Open", and lights up the cells it reads. **Show them** goes to those on another sheet. A formula that's hard to put in words shows as it is.
- **Several cells** picked together show their sum, average and count.
- **A row by itself.** Click its number and it opens at the side, each value under its column's heading. ↑ and ↓ go to the next row, and Esc closes it.

Leaving only some rows needs column headings. Where Paperview finds none, it isn't offered.

Charts and pictures in a sheet don't show.

## Emails and zip files

An email shows who wrote it, when, the message and what's attached. Click an attachment to open it. Pictures that would load from the internet are left out, since they tell the sender you read it.

A zip shows what's in it. Click a file to open it. Nothing else is unpacked, and files locked with a password can't be opened.

A file opened from either is a copy that goes when Paperview closes, so it can't be edited. **Open in its usual app** first asks where to save a copy, and opens that one. Alt+↑ goes back to the email or zip. **Save** and **Export PDF** suggest your Downloads folder.

## Markdown

Paperview draws tables, task lists, footnotes, coloured code, pictures on your PC and Mermaid diagrams. Pictures from the web show as their description.

## Web pages

An HTML file shows as a page. Ctrl+Shift+V shows its code instead.

The page can use only the files in its own folder. The internet is off until you click **Allow internet**. It's off again once the page, or a script or style of it, changes. A page from an email or a zip never gets it.

## Reading aloud

**Read aloud** in the ... menu, or Ctrl+Shift+U, reads the file in English, from what's in view. If you selected text, it starts there. The first time, it downloads a voice. After that it works without the internet, and nothing you read leaves your PC.

Ctrl+← and Ctrl+→ go a sentence back or on. The bar at the bottom has the speed, from 0.5× to 3×, and three voices. A scanned PDF can't be read aloud, since its words are part of the picture.

## Videos and music

They go on from where you stopped. Space or a click pauses, and a double-click or F fills the screen. Ctrl+↑ and Ctrl+↓ change the speed, M mutes and C turns subtitles on or off. Subtitles come from a .srt or .vtt file with the same name as the video.

Paperview plays what Windows can, or GStreamer on Linux. If it can't play one, it says so.

## Presenting

Shift+F5 shows one page at a time on the whole screen. Arrow keys or Space move, and Esc ends it.

## From WSL

Link the `paperview` command once:

```bash
ln -s "/mnt/c/Users/<you>/AppData/Local/Programs/Paperview Blood/wsl/paperview" ~/.local/bin/paperview
```

Then `paperview .` opens the current folder, and `paperview contract.docx` opens a file. `paperview app.js:120` opens one at a line.

## If it crashes

Paperview starts again by itself with the same file open. If it stops again within a minute, it leaves that file closed. **Problem log** in Settings shows what happened. The log stays on your PC, but it can contain file names.

A signature, text or highlight you hadn't saved is lost.

## What looks different from Office

Paperview draws documents itself, so a long Word document can break its pages in other places than Word does, and a complex slide can look a little different. When a file asks for a font that isn't on your PC, another stands in for it. **Details** (Ctrl+I) says which are missing.
