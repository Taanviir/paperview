# Paperview

A small Windows app for reading Word documents, PDFs, slides, spreadsheets, images and text files, and signing them. No ads, no account, no cloud.

Website: https://taanviir.github.io/paperview/

![A Word document open in Paperview with a signature and a date placed on it](docs/images/document.png)

## Download

Get `Paperview-win-x64.zip` from the [latest release](https://github.com/Taanviir/paperview/releases/latest), extract it, and run `Paperview.exe` from the `Paperview` folder. Nothing gets installed.

Windows SmartScreen warns the first time because the exe isn't code-signed. Click "More info", then "Run anyway".

## What it does

- Opens .docx, .pdf, .pptx, .xlsx/.xls/.ods/.csv, images (PNG, JPG, GIF, WebP, BMP, AVIF, SVG, ICO), .txt and .md files, and .html as source with a button to open it in your browser, one at a time or a whole folder with its subfolders.
- Finds files and folders from one Open panel (Ctrl+O), on Windows and inside WSL. In a WSL shell, `paperview .` opens the current folder.
- Finds text in the open document, opens any file by name with Ctrl+P, and goes back to your place in each file.
- Lets you draw or load a signature, or type a line of text, and drag it onto a page.
- Saves a signed copy of a Word document, a PDF or an image, and exports documents, slides and images to PDF. Spreadsheets and text files are for reading.

| Slides | Your signature |
| --- | --- |
| ![A slide deck open in Paperview](docs/images/slides.png) | ![The signature pad](docs/images/signature.png) |

## Docs

- [Using Paperview](docs/using.md): opening files, signing, saving, shortcuts
- [Zip or installed](docs/installing.md): running it from the release zip, or installing it with right-click menu entries
- [Development](docs/development.md): building from source, how it's put together

## License

MIT. See [LICENSE](LICENSE).
