# Paperview

A small app for Windows and Linux that reads Word documents, PDFs, slides, spreadsheets, images and text files, signs them, and plays videos. No ads, no account, no cloud.

Website: https://taanviir.github.io/paperview/

![A PDF of train tickets open in Paperview, with the rest of the folder in the sidebar](site/shots/pdf.webp)

## Download

**[Download Paperview for Windows](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-Setup.exe)**, then open the file. It takes about a minute and needs no admin rights.

If Windows says it "protected your PC", click **More info**, then **Run anyway**. It says so because Paperview has no paid certificate.

There's also a [portable version](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-portable.zip) that runs from a folder. More in [Installing](docs/installing.md).

### Linux

For 64-bit Intel and AMD PCs:

- Debian and Ubuntu: [Paperview-amd64.deb](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-amd64.deb)
- Red Hat and Fedora: [Paperview-x86_64.rpm](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-x86_64.rpm)
- Others: [Paperview-x86_64.AppImage](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-x86_64.AppImage)

There's no Quick look or agents on Linux. [How to install it](docs/installing.md#linux).

## What it does

- Opens .docx, .pdf, .pptx, .xlsx/.xls/.ods/.csv, images (PNG, JPG, GIF, WebP, BMP, AVIF, SVG, ICO, HEIC from iPhones), emails (.eml, .msg), what's in a .zip, .txt and .md files, and .html as a page or its code, one at a time or a whole folder with its subfolders.
- Opens any other file as text, with code coloured, and edits text, code and Markdown with a live preview.
- Keeps earlier versions of your documents, if you switch that on, to compare with and go back to.
- Shows a file from File Explorer when you press Space, and puts it away when you press it again.
- Finds files and folders from one box (Ctrl+O), on Windows and inside WSL. In a WSL shell, `paperview .` opens the current folder.
- Finds text in the open document, opens any file by name with Ctrl+O, searches inside every file in a folder, and goes back to your place in each file.
- Works with agents such as Claude Code: they show you files, and see what you selected, with comments right on the lines, words or cells they're about.
- Makes spreadsheets easy to read: click a value for only the rows with it, a row's number to read it like a page, or a total to see where it comes from.
- Compares two versions of a file side by side, with the changed words marked.
- Shows two files side by side, of any two kinds.
- Shows what changed in a Git folder since the last commit, each file beside what it was.
- Highlights text and adds notes on PDFs, saved so other PDF readers show them too.
- Edits PDFs: change their text or add some in any language, find and replace, add pictures, shapes, drawings, links and form fields, and white parts out. Everything happens on your computer.
- Fills in the forms in PDFs, in any script, and saves a copy that others can still fill in.
- Moves, turns and deletes the pages of a PDF, adds those of other PDFs, and saves the result as a copy, or some pages as a PDF of their own.
- Plays videos and music (MP4, WebM, MOV, MP3 and more) at up to 3× speed, with subtitles, and goes on where you stopped.
- Shows Markdown with its pictures, diagrams, task lists, links between files and coloured code.
- Reads Word documents, PDFs, Markdown and text files aloud in English, at the speed you like, without sending them anywhere.
- Flips between your last two files with Ctrl+Tab, and follows Windows' light or dark theme.
- Lets you draw or load a signature, or type a line of text, and drag it onto a page.
- Saves a signed copy of a Word document, a PDF or an image, and exports documents, slides and images to PDF. Spreadsheets and text files can't be signed or exported.

| Slides | Pictures |
| --- | --- |
| ![A slide deck open in Paperview](site/shots/slides.webp) | ![A picture of a lake open in Paperview](site/shots/picture.webp) |
| **Videos** | **Folders** |
| ![A video playing in Paperview](site/shots/video.webp) | ![A folder shown as cards](site/shots/folder.webp) |

## Docs

- [Using Paperview](docs/using.md): a guide to all of it, in short pages
- [Installing](docs/installing.md): the installer and updates, or running it from the zip
- [Privacy](https://taanviir.github.io/paperview/privacy.html): what Paperview sends and what it keeps
- [Development](docs/development.md): building from source, how it's put together
- [Contributing](CONTRIBUTING.md): reporting a problem, or changing the code

## License

MIT. See [LICENSE](LICENSE).
