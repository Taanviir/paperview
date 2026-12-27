# Signing, and changing PDFs

## Adding a signature

Press **Mark up** in the bar over the file, then **Signature** in the bar at the bottom. Draw with the mouse or a pen, or press **Use a picture…** to use a scan of your signature. Press **Add signature** and it lands in the middle of the page you're looking at. Drag it into position and drag the blue corner to resize it.

"Save for next time" keeps it on this computer. Saved signatures show at the top the next time you press Signature; click one to place it as it was saved. Up to eight are kept, so initials and a company stamp can sit next to your signature. Hover one and press × to forget it.

**Date**, in the same bar, adds today's as text, written out in full.

**On every page**, in the bar that appears while an item is selected, puts a copy at the same spot on every other page. That's useful for initials on each page of a contract.

## Adding text

Press **Mark up** in the bar over the file, then **Text**, and type. Drag the text into position. Double-click it to edit it again. While it's selected, a second bar at the bottom sets the size and colour.

Click an item to select it, and press Delete or the × on it to remove it.

## Highlights and notes (PDF)

Select text in a PDF and press **Highlight** beside the selection. **Note**, under **Mark up**, adds a sticky note to the page you're looking at; drag it into place. With a highlight or note selected, type its note in the bar that appears. Delete removes it.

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

## Saving

| File type | Save | Export PDF |
| --- | --- | --- |
| Word document | **Save** writes `name (signed).docx`. The items go in as pictures that float over the page, so they stay put when the file is opened in Word. | Yes |
| PDF | **Save** writes `name (signed).pdf`: the original PDF with the items drawn on, so its text stays selectable and searchable. With its pages edited, it writes `name (edited).pdf`. | Yes |
| Image | **Save** writes `name (signed).png` (or .jpg/.webp to match the original) at the picture's full size. SVG drawings are saved as PNG at twice the size shown. | Yes |
| Slides | No save of their own. Use Export PDF to keep a signed copy. | Yes |

Saving never changes the original file. Text you add is saved as a picture, so it can't be edited as text in Word afterwards.

**Export PDF** (Ctrl+Shift+S, or **⋯**) saves the pages exactly as you see them, items included. For a PDF, Save is better: Export PDF prints the pages as pictures. Use it only for a PDF that is locked against changes, which Save can't write to.

If you close Paperview or open another file with unsaved items, it asks first.
