# Paperview

A small Windows and Linux app for reading Word documents, PDFs, slides, spreadsheets, pictures, text and code, signing them, and playing videos. No ads, no account, no cloud.

![A Word document open in Paperview with a signature and a date on it](docs/images/document.png)

## Status

This branch is Paperview rewritten in [Blood](https://blood-lang.org), and it isn't released. The [latest release](https://github.com/Taanviir/paperview/releases/latest) is still the older app, built on Electron. Until this one replaces it, it calls itself Paperview Blood and keeps its own folder and settings, so both can be installed.

It's one 16 MB program without a browser inside. Web pages and emails are the exception: they use the WebView2 that comes with Windows, or WebKitGTK on Linux.

## What it does

- Opens .docx, .pdf, .pptx, .xlsx, .xls, .ods, .csv, pictures (iPhone photos too), videos, music, emails, zip files, Markdown and web pages. Any other text file opens too, with its code coloured.
- Finds files and folders by name, and words inside files, from one search (Ctrl+O). It searches folders in WSL too.
- Shows a file when you press Space on it in File Explorer on Windows, if you switch that on.
- Works with spreadsheets as you read them: only the rows with a value, the sum of a selection, and where a total comes from.
- Adds a signature, text or a date to a document, and saves a signed copy.
- Edits PDFs: change the text on the page, white things out, draw, highlight, and add links and form fields. It fills in forms too.
- Edits text, code and Markdown, with the result beside the text.
- Shows any two files side by side. It compares two versions of one, and shows what changed since the last Git commit. It can also keep earlier versions of your documents.
- Reads documents aloud in English, on your PC.
- Moves, turns, deletes and adds the pages of a PDF, and puts PDFs together. The original stays as it is.
- Exports documents, slides, sheets, pictures and web pages as PDF.
- Moves, renames, hides and deletes files, and pins the folders you use most.
- Lets Claude Code, Codex and Pi show you files and comment on them, on Windows, if you switch that on.

| Markdown with a diagram | Your signature |
| --- | --- |
| ![A Markdown file with a flowchart, a table and a task list](docs/images/markdown.png) | ![The box where you draw a signature](docs/images/signature.png) |

## Docs

- [Using Paperview](docs/using.md)
- [Installing](docs/installing.md)
- [Development](docs/development.md)

## License

MIT. See [LICENSE](LICENSE).
