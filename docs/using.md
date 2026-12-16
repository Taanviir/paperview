# Using Paperview

## Opening files

Paperview opens Word documents (.docx), PowerPoint slides (.pptx) and images (PNG, JPG, GIF, WebP, BMP). Old .doc and .ppt files aren't supported.

- **Open** (Ctrl+O) picks one file. You can also drop a file on the window, or use the right-click menu if you [installed it](installing.md).
- **Open folder** (Ctrl+Shift+O) lists every supported file in a folder and all its subfolders, grouped by subfolder. Type in the filter box to narrow the list. Hidden and system folders are skipped. Dropping a folder on the window does the same.

With a single file open, the sidebar lists the other files in its folder. Click one to switch to it, or step through the list with the ← and → buttons or the arrow keys.

Files wider than the window are zoomed out to fit. Ctrl+wheel, Ctrl+= and Ctrl+- zoom; Ctrl+0 goes back to 100%.

## Adding a signature

Press **Signature**, then draw with the mouse or a pen, or press **Load image…** to use a scan of your signature. Press **Place** and it lands in the middle of the page you're looking at. Drag it into position and drag the blue corner to resize it.

"Remember for next time" keeps the signature on this computer for the next time you press Signature. Untick it to forget it.

## Adding text

Press **Text** and type. Drag the text into position. Double-click it to edit it again. While it's selected, a bar at the bottom sets the size and colour.

Click an item to select it, and press Delete or the × on it to remove it.

## Saving

| File type | Save | Export PDF |
| --- | --- | --- |
| Word document | **Save DOCX** writes `name (signed).docx`. The items go in as pictures that float over the page, so they stay put when the file is opened in Word. | Yes |
| Image | **Save image** writes `name (signed).png` (or .jpg/.webp to match the original) at the picture's full size. | Yes |
| Slides | No save of their own. Use Export PDF to keep a signed copy. | Yes |

Saving never changes the original file. Text you add is saved as a picture, so it can't be edited as text in Word afterwards.

**Export PDF** (Ctrl+P) saves the pages exactly as you see them, items included.

If you close Paperview or open another file with unsaved items, it asks first.

## Shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+O | Open a file |
| Ctrl+Shift+O | Open a folder |
| Left and Right arrows, or ← → in the toolbar | Previous and next file in the sidebar list |
| Ctrl+S | Save |
| Ctrl+P | Export PDF |
| Ctrl+wheel, Ctrl+=, Ctrl+- | Zoom |
| Ctrl+0 | Zoom to 100% |
| Delete | Remove the selected item |
| Esc | Deselect |

## What looks different from Office

Pages are drawn by [docx-preview](https://github.com/VolodymyrBaydalka/docxjs) and [pptx-renderer](https://github.com/aiden0z/pptx-renderer), not by Office. Most files look the same, but:

- Page breaks in long Word documents can land in different places.
- A landscape section in a portrait document is shown on a portrait page.
- Complex slides can differ. Charts may miss their axis labels and legends.

## Links in documents

Clicking a web or email link in a document opens it in your browser or mail app. Any other kind of link does nothing. A document can't load files from your computer or the network.
