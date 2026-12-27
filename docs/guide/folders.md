# Folders and finding things

## Getting around

- **Quick open** (Ctrl+P): type a few letters of a file name, in order but not necessarily together, and press Enter. With nothing typed, it lists the files you opened most recently.
- **Back and forward** (Alt+← and Alt+→, or the mouse's side buttons) go through the files and folders you've been to, as in a browser. Files you only passed with the arrow keys count as one stop.
- **Search inside files**: in Quick open, type at least two letters and pick **Search inside files** at the end of the list. It searches Word documents, slides, spreadsheets, PDFs, Markdown and text files under the opened folder, and lists each line with a match. Pick one to open the file with Find already on that text. PDFs take longest, so they join the list as they're read.
- **Find** (Ctrl+F) searches the open document. Enter and Shift+Enter, or F3 and Shift+F3, go to the next and previous match. Esc closes it.
- **The page number** in the page's corner shows where you are while you scroll. Click it, or press Ctrl+Shift+G, and type a page number to go there.
- **Each file remembers its place.** Going back to a file opens it at the page and zoom you left it at. The last 300 files are remembered.
- **Opened files** appear in the jump list of Paperview's taskbar button, if you [installed it](../installing.md).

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

## Browsing folders

Click a folder in the list and what's in it fills the window, like large icons in Explorer. **Ctrl+G** does the same for the open file's folder, and goes back to the file when pressed again. So does Esc. The folder's name at the top of the list shows the whole opened folder.

- Folders show how many files they hold. Click one, or press Enter, to go into it. **Alt+↑** or Backspace goes up, and so do the arrow and the path in the top bar. From a file, Alt+↑ goes to its folder. It also goes above the folder you opened. The path shows the nearest folders up there in grey, and a click goes to one. The list on the left stays on the folder you opened; **Open this folder** (Ctrl+Shift+O) puts the one you're looking at in it.
- Pictures and PDFs show a preview: the picture, or a PDF's first page.
- Click a file, or press Enter on it, to open it.
- Type, or press Ctrl+F, to find a file anywhere under the opened folder.
- Point at a folder card and click the eye to hide it, or press Ctrl+H on it.
- **Show hidden folders** under **⋯**, or Ctrl+Alt+H, also shows the folders you hid and the ones Paperview always skips, such as `.git` and `node_modules`. They have a dashed outline, and you can go into them and open what's there. The eye or Ctrl+H on one you hid puts it back in the list. Paperview remembers the setting. The sidebar stays as it is, and search doesn't look inside hidden folders.
- Arrow keys move between cards. Esc goes back to the file.

## Moving files

Any of these moves a file or a folder:

- **Drag** it onto a folder: a card, a row in the list, a [pinned folder](#pinned-folders), or a part of the path at the top.
- **Cut and paste**: Ctrl+X on it, go to the other folder, then Ctrl+V. The other folder can be anywhere, so Ctrl+O works in between.
- **Move to…** (Ctrl+M, or the right-click menu): type a few letters of the folder's name and press Enter.

**New folder** (Ctrl+Shift+N, or under **⋯** while browsing) makes one in the folder you're looking at.

To move several at once, select them while browsing: Ctrl+click or Ctrl+Space for one, Shift+click or Shift+arrows for a run, Ctrl+A for all.

**Ctrl+Z** puts back what the last move took, one move at a time, until you close Paperview. A move never replaces anything: if the folder has something with that name, the file stays where it is and Paperview says so. Files with unsaved changes stay too. Between drives, or between Windows and WSL, only files can be moved, not folders.
