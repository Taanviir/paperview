# Using Paperview

F1 shows every shortcut in the app. This page covers what the shortcuts don't explain.

## What it opens

| Type | Files | Sign and save |
| --- | --- | --- |
| Word documents | .docx | Yes |
| PDFs | .pdf | Yes |
| Slides | .pptx | As a PDF |
| Pictures | .png, .jpg, .gif, .webp, .bmp, .avif, .svg, .ico | Yes |
| Spreadsheets | .xlsx, .xlsm, .xls, .ods, .csv, .tsv | No |
| Text and Markdown | .txt, .md | No, but you can edit them |
| Web pages | .html, .htm | No, but you can edit them |
| Videos | .mp4, .m4v, .mov, .webm, .mkv, .ogv | No |
| Music | .mp3, .m4a, .aac, .wav, .flac, .ogg, .opus | No |
| Code, logs, settings | anything that holds text | No, but you can edit them |

Old .doc and .ppt files don't open.

Of a very large file, only the start shows: 100 MB of text or code, 5 MB of Markdown, and 2 MB of a type Paperview doesn't know. Files over 1 GB don't open, except videos and music.

## Finding files

Ctrl+P, Ctrl+O or the magnifier opens the search. Before you type, it lists the files and folders you opened last.

- **By name.** Type a few letters of a file or folder. Files come from the open folder. Folders can be anywhere in your Windows home folder, or near a folder you've opened before, in WSL too.
- **By path.** Type a Windows path such as `C:\Users\me`, or a Linux one such as `/home/me` or `~`. The list shows what's in there. Tab goes into the folder you're on.
- **Inside files.** Type at least two letters and pick **Search inside files**. It looks in Word documents, slides, sheets, PDFs and text under the open folder. Pick a line to open the file at that place.
- **With Windows' own window.** **Browse files** and **Browse folders** are at the bottom.

You can also drop a file or folder on the window.

Ctrl+F searches the open file. Enter or F3 goes to the next match, and Shift+F3 to the one before.

## Going between files

One file is open at a time. Each of the last 300 opens again at the page and zoom you left it at.

- ← and → go to the previous and next file in the folder. When the page is wider than the window, they move it sideways. In a video they skip five seconds.
- Alt+← and Alt+→, or the mouse's side buttons, go back and forward.
- Ctrl+Tab goes between your last two files.

If another program saves the open file, Paperview shows the new version within a couple of seconds.

## The sidebar

Ctrl+B shows or hides it. Drag its edge to make it wider.

Click a folder to open or close it in the list, and double-click it to see what's in it as large icons. A file's own headings are under **Outline**.

Click the folder's name at the top to sort by newest, collapse every folder or show hidden ones.

- **Pin** a folder from its right-click menu to keep it at the top of the sidebar. Drag pinned folders to change their order.
- **Hide** a folder with the eye at the end of its row, or with Ctrl+H. Ctrl+Shift+H hides every folder with that name. Ctrl+Alt+H shows hidden folders, and the eye or Ctrl+H puts one back.

## Browsing folders

Ctrl+G shows the open file's folder as large icons, with previews of pictures, PDFs, documents, slides and text. Press it again to go back to the file. Alt+↑ goes up a folder. **Open this folder** at the top puts the folder you're looking at in the sidebar.

## Moving, renaming and deleting

These work in the sidebar and among the large icons. Ctrl+click and Shift+click pick several files.

- **Move** by dragging onto a folder, with Ctrl+X and Ctrl+V, or with Ctrl+M and the folder's name. Ctrl+Z moves them back. Nothing is ever replaced.
- **Rename** with F2, and make a **new folder** with Ctrl+Shift+N.
- **Delete** with the Delete key. Files go to the Recycle Bin. WSL and network folders have none, so there Paperview asks first, and then they're gone for good.

Drag files out of Paperview to drop them in an email or in Explorer.

## Git

In a Git repository, the sidebar colours what changed since the last commit. Each file has a letter: **M** edited, **A** new and added, **U** new and not added, **D** deleted, **R** renamed or moved, **!** in conflict. The button beside the folder's name lists only those files.

**Show changes** at the top puts a text file beside how it was, with the unchanged parts folded. Documents, PDFs and slides open in the [comparison](#comparing-two-files) instead.

Paperview only looks. It never changes a repository. For repositories in WSL it uses the Git in there. For those on a Windows drive you need Git for Windows.

## Comparing two files

Ctrl+D asks for a second file and suggests ones with nearly the same name. It works for documents, PDFs, slides and text.

The older file is on the left. Words only it has are red, and words only the newer one has are green. F7 and Shift+F7 go through the changes. Only text is compared, so a changed picture doesn't show.

## Signing and marking up

The pen at the top opens the tools.

- **Sign.** Draw your signature or load a picture of it. **Keep for next time** saves it on this PC, up to eight of them.
- **Text** and **Date** add words. The bar at the bottom changes the text, its size and its colour.
- **Note** and **Highlight** are for PDFs. Other PDF readers show them too. You can also select text and right-click it to highlight.

Drag anything you added to move it, and drag a signature's corner to resize it. **On every page** copies a signature or text to the other pages. Delete removes it.

## Saving, exporting and printing

**Save** (Ctrl+S) writes a copy named `name (signed)` where you choose. The original stays as it was.

**Export PDF** works on documents, slides, the sheet you're on, pictures, text and web pages. **Print** is Ctrl+Shift+P. Both are behind the three dots.

Ctrl+R turns a picture or PDF, and saving then keeps the turn.

## Editing text

**Edit** (Ctrl+E) opens text, code, Markdown and web pages up to 2 MB. **Save** writes the file, and **Done** goes back to reading.

- Markdown and web pages show the result beside the text, when the window is wide enough.
- You can open other files before saving. A dot marks the ones with changes, and Paperview asks before it closes them.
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

Each sheet has a tab at the bottom. Drag the edge of a column's letter to change its width, and double-click it to go back. That doesn't change the file. Select cells and press Ctrl+C to paste them into Excel.

Charts and pictures in a sheet don't show.

## Markdown

Paperview draws tables, task lists, footnotes, coloured code, pictures on your PC and Mermaid diagrams. Pictures from the web show as their description.

## Web pages

An HTML file shows as a page. Ctrl+Shift+V shows its code instead.

The page can use only the files in its own folder. The internet is off until you click **Allow internet**.

## Reading aloud

The speaker at the top, or Ctrl+Shift+U, reads the file from what's in view, in English. If you selected text, it starts there. The first time, it downloads a voice. After that it works without the internet, and nothing you read leaves your PC.

Ctrl+← and Ctrl+→ go a sentence back or on. The bar at the bottom has the speed, from 0.5× to 3×, and three voices. A scanned PDF can't be read aloud, since its words are part of the picture.

## Videos and music

They go on from where you stopped. Space or a click pauses, and a double-click or F fills the screen. Ctrl+↑ and Ctrl+↓ change the speed, M mutes and C turns subtitles on or off. Subtitles come from a .srt or .vtt file with the same name as the video.

Paperview plays what Windows can. If it can't play one, it says so.

## Presenting

Shift+F5 shows one page at a time on the whole screen. Arrow keys or Space move, and Esc ends it.

## From WSL

Link the `paperview` command once:

```bash
ln -s "/mnt/c/Users/<you>/AppData/Local/Programs/Paperview Blood/wsl/paperview" ~/.local/bin/paperview
```

Then `paperview .` opens the current folder, and `paperview contract.docx` opens a file.

## If it crashes

Paperview starts again by itself with the same file open. If it stops again within a minute, it leaves that file closed. **Problem log** in Settings shows what happened. The log stays on your PC, but it can contain file names.

A signature, text or highlight you hadn't saved is lost.

## What looks different from Office

Paperview draws documents itself, so a long Word document can break its pages in other places than Word does, and a complex slide can look a little different.
