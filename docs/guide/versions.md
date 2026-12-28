# Comparing, and earlier versions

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
