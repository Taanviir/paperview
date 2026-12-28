# Reading, listening and watching

## Zoom

A file opens fitted to the window. A single page, such as a picture or a one-page letter, fits whole and sits in the middle. Longer files fit the window's width. Fitting never enlarges a picture past its own pixels, or a document past 150%.

Pinch on a touchpad, or hold Ctrl and scroll, to zoom around the pointer. Ctrl+= and Ctrl+- step by 10%. Ctrl+0 or a click on the percentage fits the file again; Ctrl+1 shows it at actual size.

## Presenting, turning and printing

- **Present** (Shift+F5) fills the screen with one page at a time, as PowerPoint's slide show does. Arrow keys, Space or a click move by page; past the last page they go on to the next file, so a folder of pictures plays as a slideshow. Esc ends it.
- **Turn** a picture or PDF with Ctrl+R (for a PDF also under **⋯**), or Ctrl+Shift+R the other way. **Save** (Ctrl+S) writes a turned copy, `name (turned)`. Signatures placed on a turned PDF are saved upright as you placed them.
- **Print** (Ctrl+P, or under **⋯**) opens Windows' print dialog, with the pages laid out as Export PDF lays them out.

## Reading aloud

**Read aloud** in the bar over the file, or Ctrl+Shift+U, reads a Word, PDF, Markdown or text file to you, in English. It starts at the top of what's in view. Select some text first to hear only that. The sentence and the word being said are marked, and the page follows.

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

## Copying text

You can select and copy text in spreadsheets, text files and PDFs.

## Links in documents

Clicking a web or email link in a document asks first, showing the address, then opens it in your browser or mail app. Any other kind of link does nothing. A document can't load files from your computer or the network. HTML files have [rules of their own](text.md#web-pages).

## What looks different from Office

Pages are drawn by [docx-preview](https://github.com/VolodymyrBaydalka/docxjs), [pptx-renderer](https://github.com/aiden0z/pptx-renderer) and [SheetJS](https://sheetjs.com), not by Office. PDFs are drawn by [PDF.js](https://mozilla.github.io/pdf.js/), the reader built into Firefox, so they look as they should. For Office files, most look the same, but:

- Page breaks in long Word documents can land in different places.
- A landscape section in a portrait document is shown on a portrait page.
- Page numbers count from the first page, also where a Word document starts them again or writes them as i, ii, iii.
- Complex slides can differ, such as a chart's legend or the placement of its labels.

Files show in their own fonts. One that isn't on your PC, such as Aptos without Office, is drawn in the nearest that is, so lines can break elsewhere than they did. **Details** (Ctrl+I) says which.
