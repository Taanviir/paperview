# Paperview

A small Windows app for reading Word documents, PDFs, slides, spreadsheets, images and text files, signing them, and playing videos. No ads, no account, no cloud.

Website: https://taanviir.github.io/paperview/

![A Word document open in Paperview with a signature and a date placed on it](docs/images/document.png)

## Download

Get `Paperview-Setup-<version>.exe` from the [latest release](https://github.com/Taanviir/paperview/releases/latest) and run it. It installs for your Windows user, without admin rights, and updates itself from then on. To run it without installing, take `Paperview-win-x64.zip` instead, extract it, and run `Paperview.exe` from the `Paperview` folder.

Windows SmartScreen warns the first time because the app isn't code-signed. Click "More info", then "Run anyway".

## What it does

- Opens .docx, .pdf, .pptx, .xlsx/.xls/.ods/.csv, images (PNG, JPG, GIF, WebP, BMP, AVIF, SVG, ICO), .txt and .md files, and .html as a page or its code, one at a time or a whole folder with its subfolders.
- Opens any other file as text, with code coloured, and edits text, code and Markdown with a live preview.
- Finds files and folders from one Open panel (Ctrl+O), on Windows and inside WSL. In a WSL shell, `paperview .` opens the current folder.
- Finds text in the open document, opens any file by name with Ctrl+P, searches inside every file in a folder, and goes back to your place in each file.
- Compares two versions of a file side by side, with the changed words marked.
- Highlights text and adds notes on PDFs, saved so other PDF readers show them too.
- Plays videos and music (MP4, WebM, MOV, MP3 and more) at up to 3× speed, with subtitles, and goes on where you stopped.
- Shows Markdown with its pictures, diagrams, task lists, links between files and coloured code.
- Reads Word documents, PDFs, Markdown and text files aloud in English, at the speed you like, without sending them anywhere.
- Flips between your last two files with Ctrl+Tab, and follows Windows' light or dark theme.
- Lets you draw or load a signature, or type a line of text, and drag it onto a page.
- Saves a signed copy of a Word document, a PDF or an image, and exports documents, slides and images to PDF. Spreadsheets and text files are for reading.

| Slides | Your signature |
| --- | --- |
| ![A slide deck open in Paperview](docs/images/slides.png) | ![The signature pad](docs/images/signature.png) |

## Docs

- [Using Paperview](docs/using.md): opening files, signing, saving, shortcuts
- [Installing](docs/installing.md): the installer and updates, or running it from the zip
- [Development](docs/development.md): building from source, how it's put together

## License

MIT. See [LICENSE](LICENSE).
