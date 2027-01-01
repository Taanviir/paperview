# Using Paperview

F1 shows the shortcuts that work with what's open, and **Show all** lists the rest. This page covers what the shortcuts don't explain.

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

Old .doc and .ppt files don't open. A web page saved under a .csv or .xls name, as some banks export them, opens as its table.

A Word document with tracked changes shows as if they were all accepted, and a line above it says so. **Show changes** in that line marks them: removed words are red and struck through, added ones are green and underlined.

Words with a comment are marked in yellow. Hold the mouse over them to read it, or click **Show comments** in the line above for all of them. Comments aren't printed.

Equations in Word documents and slides show as they do on paper. Ctrl+F finds the letters and numbers in them.

Slides use the fonts that came inside the file. A font with many weights in one file shows at the weight the document asks for.

Videos and sounds in slides have a play sign. Click one and it plays right there. Space pauses it and Esc stops it. A double-click, or the arrows in its corner, opens it by itself, and **Back to** at the left leads to the slides again.

Paperview colours code in about 45 languages, LaTeX, Pug, Clojure and Erlang among them, both while you read and while you edit. Web pages, style sheets, settings files and makefiles count too.

Moving GIF, WebP and PNG pictures play. In an SVG, lighting, tile and sharpening effects are left out. Pictures and PDFs with a colour profile, such as iPhone photos, show the colours they were saved with.

Of a very large file, only the start shows: 100 MB of text or code, 5 MB of Markdown, and 2 MB of a type Paperview doesn't know. Files over 1 GB don't open, except videos and music.

## Finding files

Ctrl+O, or a click on the panel in the middle of the top bar, opens the search. Before you type, it lists the files and folders you opened last, and what's in the open folder.

- **By name.** Type a few letters of a file or folder. Files come from the open folder. Folders can be anywhere in your home folder, or near a folder you've opened before, in WSL too.
- **By path.** Type a Windows path such as `C:\Users\me`, or a Linux one such as `/home/me` or `~`. The list shows what's in there. Tab goes into the folder you're on.
- **Inside files.** Type at least two letters and pick **Search inside files**. It looks in Word documents, slides, sheets, PDFs and text under the open folder. Headers, footnotes and notes to slides count too. Pick a line to open the file at that place.
- **Beside the open file.** Press Ctrl+Enter instead of Enter to show what you picked [next to it](#two-files-side-by-side).
- **With the system's own window.** **Browse files** and **Browse folders** are at the bottom.

You can also drop a file or folder on the window.

Ctrl+F searches the open file. Enter or F3 goes to the next match, and Shift+F3 to the one before.

Arabic words are found with or without their vowel signs, and however their alef, yeh or teh marbuta is written. That goes for the search inside files too.

In a PDF, a word that a hyphen splits over two lines is found whole, and so is a phrase that goes on in the next line, also inside files.

## Quick look from File Explorer

This is only on Windows.

Switch on **Quick look** in Settings (Ctrl+,). Then select a file in File Explorer or on the desktop and press Space. It shows in a window of its own, even while Paperview is closed, with the same tools for reading as Paperview has: Find (Ctrl+F), the outline and the pages, comments, details, Read aloud and the zoom. **Edit** and **Sign** open the file in Paperview and start there.

- The up and down arrows still move in File Explorer, and the window follows. The left and right arrows turn the pages when File Explorer shows its files as a list with details. In its other views they go to the next file. After a click in the window they always turn pages.
- Space or Esc closes it. Esc first closes what's open in it, such as Find. When you go to another app, it stays open behind that one, and it's in front again when you're back in the folder. After a click in the window, Enter or **Open** opens the file in Paperview.
- Double-click it, press F11 or click the arrows at its top to fill the screen, and again to go back. It opens the next file the same way.
- With a folder or several files selected, or while you type a name, Space does what it always does.
- A web page shows as its code.
- PowerToys' Peek, QuickLook and Seer can open on Space too. Then both windows show, or only the other app's. Paperview says so once, and in Settings until one of them is off.

For this, a part of Paperview starts with Windows and stays running. It can't see what you type: While you're in a list of files, Windows tells it about Space and Esc, and about the left and right arrows when the file has pages. While a file shows, it also gets Ctrl+F, to look in that file. It gets no other keys. Switching Quick look off ends it, and takes it out of what starts with Windows.

## The window

The panel in the middle of the top bar says what's open. Click it to search, or right-click it for the file's menu.

The bar under it has what you can do with the file. On the left are tools such as **Edit**, **Sign** and **Read aloud**. In the middle are the page and the zoom: click the page number to go to a page, or to choose one by its heading or its look, and the percentage to fit the window. On the right are **Save**, once there's something to save, two files side by side, Find, and ... for the rest. In a narrow window the words go first, then the page and zoom.

Click the mouse's middle button to scroll long files and lists quickly. A mark appears there, and the view moves the way you take the mouse from it, faster further away. Another click, the wheel or Esc ends it. You can also hold the button and let go when you're there.

## Going between files

Each of the last 300 files opens again at the page and zoom you left it at.

- Alt+↑ and Alt+↓ go to the previous and next file in the folder.
- Alt+← and Alt+→, or the mouse's side buttons, go back and forward.
- ← and → go to the previous and next page, or picture. When the page is wider than the window, they move it sideways. In a video they skip five seconds.

A file you open from outside Paperview, such as from File Explorer or by dropping it on the window, opens by itself, without the sidebar. **Back to** at the left takes you to where you were.

If another app saves the open file, Paperview shows the new version within a couple of seconds.

## The sidebar

Ctrl+B shows or hides it. Drag its edge to make it wider.

Click a folder to open or close it in the list, and double-click it to see what's in it.

The folder you opened is the first row. Click it to fold the list away. Right-click it to sort by newest, show hidden folders or collapse every folder.

Click the page number, or press Ctrl+Shift+O, for the file's **Outline**: its headings, or its pages as small pictures. It follows along as you read. **Details** (Ctrl+I) says what's known about the file: click any of it to copy it, or the button beside the folder to open that. A photo also says when it was taken and with what camera.

**Pin** a folder from its right-click menu to keep it at the top of the sidebar.

- Click a pinned folder to list its files. The open file stays. Click it again to see what's in it as large icons.
- Drag pinned folders to change their order, or press Ctrl and an arrow key on one.
- Drop files on one to move them there.

**Hide** a folder from its right-click menu to leave it out of the list and the search. To put it back, show hidden folders, right-click it and pick **Stop hiding**.

## Browsing folders

Ctrl+G shows the open file's folder as large icons, with previews of pictures, PDFs, documents, slides, spreadsheets and text. Folders come first. Press it again to go back to the file. Alt+↑ goes up a folder. **Open in the sidebar** puts the folder you're looking at in the sidebar.

Right-click any folder, in the list, among the icons or pinned, to open it in a code editor. The menu has the ones you have installed: VS Code, Cursor, Windsurf, Zed, VSCodium or Sublime Text, and Kate on Linux. VS Code, Cursor, Windsurf and Zed open folders in WSL over their own connection to it. VS Code and Cursor need their WSL extension for that.

## Moving, renaming and deleting

These work in the sidebar and among the large icons. Ctrl+click and Shift+click pick several files.

- **Move** by dragging onto a folder, with Ctrl+X and Ctrl+V, or with Ctrl+M and the folder's name. Ctrl+Z moves them back. Nothing is ever replaced.
- **Rename** with F2, and make a **new folder** with Ctrl+Shift+N.
- **Delete** with the Delete key. Files go to the Recycle Bin, or the Trash on Linux. WSL and network folders have none, so there Paperview asks first, and then they're gone for good.

Drag files out of Paperview to drop them in an email or a folder.

## Git

In a Git repository, the sidebar colours what changed since the last commit. Each file has a letter: **M** edited, **A** new and added, **U** new and not added, **D** deleted, **R** renamed or moved, **!** in conflict. The number beside the repository's folder is how many there are. Click it to list only those files, and click **All files** at the top to go back.

**Compare with the last commit**, under the button with two halves, puts a text file beside how it was, with the unchanged parts folded. Documents, PDFs and slides open in the [comparison](#comparing-two-files) instead.

Paperview only looks. It never changes a repository. For repositories in WSL it uses the Git in there. For those on a Windows drive you need Git for Windows. If a repository there points to files on another computer, Paperview shows no changes. Reading those files would send that computer your Windows sign-in.

## Two files side by side

Right-click a file and pick **Open beside**, or use the button with two halves in the bar over the file. Each scrolls and zooms by itself, and they can be of different kinds. The arrows swap the two, and × closes the one on the right, which you can't edit. If that one is a zip or an email, a file you click in it opens in its place.

## Comparing two files

Ctrl+D asks for a second file and suggests ones with nearly the same name. It works for documents, PDFs, slides, spreadsheets, pictures and text.

The older file is on the left. Words only it has are red, and words only the newer one has are green. F7 and Shift+F7 go through the changes. Only text is compared, so a changed picture isn't marked. Long PDFs show at once, and the bar at the top says **Comparing…** until their words have been read.

Two spreadsheets show the same sheet side by side, starting with the first one that differs. A dot marks each sheet that isn't the same in both. Sheets that only the other spreadsheet has come last. Long sheets are compared to their last row.

## Earlier versions of a file

Switch on **File history** in Settings (Ctrl+,) and Paperview keeps earlier versions of your documents. It's off until you do. Then **Compare with an earlier version**, under the button with two halves, shows the open file beside its last version and marks what changed. Click the date in the bar at the top to pick another.

- **Restore** makes the file that version again. The one it replaces is kept first, so you can go back.
- The bin deletes the earlier versions of this file and leaves the file.
- A version is kept when Paperview finds a file changed: when you open it, while it's open, and in your pinned folders, which it checks every ten minutes at most when you come back to its window. It can't bring back a version it never saw.
- It keeps documents, PDFs, slides, spreadsheets, web pages, text, Markdown and pictures you opened, up to 50 MB each. It doesn't keep code, which Git does better.
- Every version stays for a day after it's replaced, then the last one of each day for 30 days, in 2 GB at most.
- They're on this computer, in `%LOCALAPPDATA%\Paperview\history`, or `~/.local/share/Paperview/history` on Linux. Switching File history off deletes all of them.

## Signing and marking up

Press **Sign** in a PDF, a Word document, PowerPoint slides or a picture, and a bar with the tools shows at the bottom. **Done** at the right puts it away, and asks what to do with changes you haven't saved.

- **Signature.** Draw it, or use a picture of it. **Save for next time** keeps it on your computer. It can keep eight.
- **Text** and **Date** add words. Type right on the page.

Drag anything you added to move it, and drag a corner to resize it. While it's selected, the bar at the bottom changes how it looks. **On every page** copies a signature or text to the other pages. Delete removes it, and Ctrl+Z takes back a change.

## Editing a PDF

Press **Edit** (Ctrl+E). The bar over the page then has the tools, and the one at the bottom sets how things look: any font on your computer, and any colour under the coloured wheel. **Done** goes back to reading, and asks about changes you haven't saved. Esc goes back without asking, and your changes stay on the page.

- **Text.** Point at the page, and a frame shows the line or paragraph a click would change. Click it and type. It keeps its font, size and colour. Click an empty spot to add text. From the keyboard, go to the tool with Tab and press Enter: the text starts in the middle of the page, and the arrows move it once you've pressed Esc.
- **Picture**, the date and a note go in the middle of the page. Drag them into place.
- **White out.** Drag over a part of the page to cover it. What's under it is taken out of the saved copy too: text, pictures, form fields, notes and links. If a picture is only partly covered, as in a scan, the whole page is saved as a picture.
- **Highlight, underline and strike out** share a button. Pick one, then select text. Without editing, the same three show beside text you select.
- **Draw** by hand, or drag out a **line, arrow, box or circle**. To write on a box, click inside it once it's selected.
- **Link.** Drag over what should be a link, then type a web address, an email address or a page number.
- **Form field.** Drag where it should be, then pick its kind: a line of text, several lines, a tick box or a list.
- **Find and replace** (Ctrl+H) changes a word everywhere in the PDF.
- **Undo** with Ctrl+Z, and **redo** with Ctrl+Y. The arrow keys move what's selected.

Some things to know:

- Text that gets longer doesn't push what's below it down.
- If the PDF's own font lacks a letter you type, the text shows in the nearest font on your computer. In Arabic that goes for a letter's shape too: one the PDF never uses at the start of a word, say, isn't in it.
- A paragraph set to fill its lines from edge to edge becomes left-aligned when you change it.
- The text in a scan is part of the picture. Cover it and write on top.
- A PDF that's locked against changes can't be edited. You can still sign it.

## Filling in forms

Fields you can fill in are tinted blue. Click one and type, tick or pick. Tab goes to the next field you can type in, and Ctrl+Z takes back the last change.

**Save** writes a copy in which the fields stay fields, so you or others can change them later. Paperview doesn't run a form's scripts, so totals aren't added up.

## Changing the pages of a PDF

Press **Edit**, then **Pages**, to see the pages as small pictures. Click one to select it, Ctrl+click for more, or Shift+click for all up to there. Ctrl+A selects them all.

- **Move** them by dragging. A line shows where they'll go. Alt+← and Alt+→ move them one place at a time.
- **Turn** them with the two arrows, or Ctrl+R and Ctrl+Shift+R.
- **Delete** them with the bin or the Delete key. One page always stays.
- **Add PDF** puts all pages of another PDF after the selected ones, or at the end. You can also drop a PDF on the pages, from the sidebar or from another app.
- **Extract** saves the selected pages as a PDF of their own. The pages here stay as they are.
- **Undo** with Ctrl+Z, and **redo** with Ctrl+Y.

**Save** makes a copy named `name (edited).pdf`. The original stays as it is. Links and bookmarks still lead to the pages they did. What was on a deleted page is gone from the copy too: its text, notes, form fields and bookmark. A digital signature in the PDF no longer counts in the copy.

Added pages bring their links and form fields, but not their PDF's bookmarks. A PDF that is locked or needs a password can't be changed or added.

## Saving, exporting and printing

**Save a copy** (Ctrl+S) writes a new file, and the original stays as it was. Only text is saved in its own file, and there the button says **Save**. For slides it's **Save as PDF**. Paperview asks where a copy goes. Press Enter to save it beside the original, or type another name. Pick a folder to save it there, find one with **Browse folders**, or type a new folder's name in the path to have it made. If the name is taken you get one that's free, with **Replace** below it. The copy of a PDF is called `name (edited)`, or `(signed)`, `(filled)` or `(turned)` when that's all you did.

**Export PDF** makes a PDF of a document, slides, the sheet you're on, a picture, text or a web page. In a PDF it's **Save a copy** instead. It's Ctrl+Shift+S, and **Print** is Ctrl+P. Both are in the ⋯ menu.

Ctrl+R turns a picture or PDF, and saving then keeps the turn.

You can open other files before you save. What you added or typed is kept, a dot marks those files in the sidebar and the search, and Paperview asks about them when you close it. Only a password you typed in a form isn't kept, so it asks about that file first.

## Editing text

**Edit** (Ctrl+E) opens text, code, Markdown and web pages up to 2 MB. **Save** writes the file, and **Done** goes back to reading.

- Markdown and web pages show the result beside the text, when the window is wide enough.
- Older files in Arabic, Hebrew, Russian, Chinese, Japanese or Korean often don't say how their letters are stored. Paperview works it out from the text, and saves the file the same way. If a very short file shows the wrong letters, that guess was wrong.
- Unsaved changes are kept on disk while you type, so they come back after a crash.
- If another app changed the file too, a bar at the top lets you choose **Keep mine** or **Take theirs** for each place, or for all of them.

| Keys | In the editor |
| --- | --- |
| Ctrl+D | A cursor at the next same word |
| Alt+↑ Alt+↓ | Move the line |
| Ctrl+/ | Comment the line out, or back in |
| Shift+Alt+↑ Shift+Alt+↓ | Copy the line |
| Ctrl+Shift+K | Delete the line |
| Ctrl+Alt+G | Go to a line |
| Ctrl+click | One more cursor |
| Alt+drag | Select a column |
| Tab, Shift+Tab | Indent, and back |
| Enter | New line with the same indent. In code, one step more after an opening bracket |
| Alt+Z | Wrap long lines |

To fold a block or what's under a heading, point at the line numbers and click the arrow. Find (Ctrl+F) can match case, whole words or a regular expression. After a regular expression, `$1` in the replacement stands for its first group.

In code, a bracket or quote you open is closed for you, and typing the closing one goes past it. With something selected, it goes around that.

## Code

Code fills the window, with line numbers. Click a number to select its line. Alt+Z wraps long lines while you read, too.

## Spreadsheets

Each sheet has a tab at the bottom. Ctrl+Page Up and Ctrl+Page Down go through them, each keeps its place, and the file opens again on the one you left. Drag the edge of a column's letter to change its width, and double-click it to go back. That doesn't change the file. Select cells and press Ctrl+C to paste them into Excel.

Click a cell, and the bar at the bottom says what you can do with it. A double-click does it at once, and a right-click lists everything. The file itself never changes.

- **Show only** and the cell's value, such as **Show only Open**, leaves the rows with that value in the column. Do it again in another column to narrow it further. Click the tag in the bar, or press Esc, to bring the other rows back.
- **Where from?** says in words how a total is worked out, such as "Adds up Price in Bookings where Status is Open", and lights up the cells it reads. **Go to the cells** goes to those on another sheet. A formula that's hard to put in words shows as it is. It works in .xlsx, .xls and .ods files. A few rare formulas in an .xls can't be read and don't offer it.
- **Several cells** picked together show their sum, average and count.
- **With the keyboard.** The arrow keys go from cell to cell, as in Excel. Ctrl with an arrow jumps to the end of the filled cells, Home and End go to the ends of the row, and Ctrl+Home and Ctrl+End to the first and last cell. Tab and Enter go right and down. With Shift, the arrows pick several cells. Esc lets go.
- **A row by itself.** Click its number and it opens at the side, each value under its column's heading. ↑ and ↓ go to the next row, and Esc closes it.

An .xls file that is really a web page, as banks and other sites export them, opens with each of its tables as a sheet. The XML files Excel 2003 saved open the same way.

In a CSV file, Paperview works out for each column whether a comma or a point starts the decimals, so 1.234,56 and 1,234.56 both add up right. If a column has both, there's no sum. Cells that look like an amount but can't be read as one are counted as not added. Dates and times stand at the right, as in Excel, and aren't added up.

**Show only** needs column headings. If Paperview finds none, it doesn't offer it.

A sheet shows only the cells that are used. Long text wraps, and columns and rows are as large as that needs. The headings stay in view as you scroll: the rows frozen in Excel, or the first row that looks like headings.

Rows and columns that the file hides, such as those a filter left out, show in grey, with a line above the sheet that says how many there are. They aren't in a sum, as in Excel. A hidden sheet has its name in italics on Windows, and paler on Linux.

Charts and pictures in a sheet don't show.

## Emails and zip files

An email shows who wrote it, when, the message and what's attached. Click an attachment to open it. Pictures that would load from the internet are left out, since they tell the sender you read it.

A zip shows what's in it, up to 20,000 files. Click a file to open it. Nothing else is unpacked, and files locked with a password can't be opened.

A file opened from either is a copy that goes when Paperview closes, so it can't be edited. **Open in its usual app** first asks where to save a copy, and opens that one. Alt+↑ goes back to the email or zip. **Save** and **Export PDF** suggest your Downloads folder.

## Markdown

Paperview draws tables, task lists, footnotes, coloured code, pictures on your computer and Mermaid diagrams. Under a diagram it can't read, it says which line is wrong. Pictures from the web show as their description.

## Web pages

An HTML file shows as a page. Ctrl+Shift+V shows its code instead.

The page can use only the files in its own folder. The internet is off until you click **Allow**. It's off again once the page, or a script or style of it, changes. A page from an email or a zip never gets it.

## Reading aloud

**Read aloud** in the bar over the file, or Ctrl+Shift+U, reads the file in English, from the first sentence in view. It also reads web pages and emails. If you selected text, it starts there. In a PDF it leaves out code, page numbers and repeated headers. The first time, it downloads a voice. After that it works without the internet, and nothing you read leaves your computer.

Ctrl+← and Ctrl+→ go a sentence back or on. The bar at the bottom has the speed, from 0.5× to 3×, and three voices. A scanned PDF can't be read aloud, since its words are part of the picture.

## Videos and music

They wait for you to press play, and go on from where you stopped. Space or a click plays and pauses, and a double-click or F fills the screen. Ctrl+↑ and Ctrl+↓ change the speed, M mutes and C turns subtitles on or off. Subtitles come from a .srt or .vtt file with the same name as the video. If the PC can't show a video's picture, the page says so and plays the sound.

Paperview plays what Windows can, or GStreamer on Linux. If it can't play one, it says so.

## Presenting

Shift+F5 shows one page at a time on the whole screen. Arrow keys or Space move, and Esc ends it.

## From WSL

Link the `paperview` command once:

```bash
ln -s "/mnt/c/Users/<you>/AppData/Local/Programs/Paperview/wsl/paperview" ~/.local/bin/paperview
```

Then `paperview .` opens the current folder, and `paperview contract.docx` opens a file. `paperview app.js:120` opens one at a line.

## Working with agents

Claude Code, Codex and Pi can show you files in Paperview, comment on them, and see what you have open when you say "this". It's off until you switch on **Agents** in Settings (Ctrl+,). That connects the ones you have, on Windows and in WSL. Restart the sessions you have open.

Paperview adds a plugin to Claude Code (`skills/paperview` in its folder), an extension to Pi (`extensions/paperview.js`), and a marked part at the end of Codex's `config.toml`. Switching it off takes them away again, so do that before you uninstall Paperview. Other agents in WSL that speak the Model Context Protocol, version 2026-07-28, can start `paperview mcp`. Paperview on Linux has no agents.

Then talk to the agent as usual: "show me the contract", "show me where the bug is", "show me what you changed", "fix what I selected".

- **Showing a file.** It opens at the place the agent means, with its comment beside it, if you're in another window. Lines of code are tinted, with a bar at their left. Paperview comes to the front, and the keyboard stays where you were typing. While you're using Paperview it waits in the panel at the right instead, and the button with the speech bubble turns blue. If Paperview is closed, it opens.
- **Several files** come as a list with a word about them. It stays in the panel until you press ×. Click one to open it. One that changed since the last commit opens beside what it was. The agent doesn't wait, so tell it what you think in the chat.
- **Comments** are listed in the same panel, numbered in the order the agent gave them, also when they're about several files. F7 goes to the next one and Shift+F7 to the one before, as the arrows at the top of the panel do, and each opens its file at the right place. What they're about is highlighted on the file, or has a box around it. Click a comment to go to its place, or a mark to find its comment. Paperview keeps comments in its own folder, never in the file, and they follow what they're about when the file changes. To remove one, rest the mouse on it and press the bin. The bin beside the agent's name removes all it explained there, and Ctrl+Z brings them back while the file is open.
- **A place without a comment** stays marked until your next click on the file.
- **A copy with the comments.** For a PDF, **Save comments into a PDF…** under **⋯** makes a copy with them as notes, which other PDF readers show too.

An agent can't change, save, move, delete or sign anything through Paperview. It reaches Paperview over a private channel on this computer, not over the network, and Paperview says so when one looks at what you have open. What an agent reads goes to the service it runs on, and a document can hold text meant to mislead it.

## If it crashes

Paperview starts again by itself with the same file open. If it stops again within a minute, it leaves that file closed. To tell us about it, press **Report** in the message, or **Report a problem** in Settings at any time. That shows what would be sent: the version, whether it's Windows or Linux, and the last problems in the log, without file names. **Open the form** puts it in a bug report on GitHub, where you add what happened and send it yourself. It's public, and you need a GitHub account. Without one, **Copy** gives you the text to send another way.

**Show the log** opens the folder with the whole problem log, which also says why a file wouldn't open or save. It stays on your computer, and does contain file names.

What you hadn't saved comes back when you open the file again: text you typed, signatures, what you filled in, and changes to a PDF's pages. At most the last few seconds are missing. This doesn't work for a file from a zip or an email.

## What looks different from Office

Paperview is written in [Blood](https://blood-lang.org) and draws documents itself, so a long Word document can break its pages in other places than Word does, and a complex slide can look a little different. When a file asks for a font that isn't on your computer, another stands in for it. **Details** (Ctrl+I) says which are missing.
