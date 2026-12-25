# Paperview

A small Windows app for reading Word documents, PDFs, slides, spreadsheets, pictures, text and code, signing them, and playing videos. No ads, no account, no cloud.

![A Word document open in Paperview with a signature and a date on it](docs/images/document.png)

## Status

This branch is Paperview rewritten in [Blood](https://blood-lang.org), and it isn't released. The [latest release](https://github.com/Taanviir/paperview/releases/latest) is still the older app, built on Electron. Until this one replaces it, it calls itself Paperview Blood and keeps its own folder and settings, so both can be installed.

It's one 12 MB program without a browser inside. Web pages are the exception: they use the WebView2 that comes with Windows.

## What it does

- Opens .docx, .pdf, .pptx, .xlsx, .xls, .ods, .csv, pictures, videos, music, Markdown and web pages. Any other text file opens too, with its code coloured.
- Finds files and folders by name, and words inside files, from one search (Ctrl+P). It searches folders in WSL too.
- Adds a signature, text or a date to a document, and saves a signed copy. PDFs also take highlights and notes that other PDF readers show.
- Edits text, code and Markdown, with the result beside the text.
- Compares two versions of a file side by side, and shows what changed since the last Git commit.
- Reads documents aloud in English, on your PC.
- Exports documents, slides, sheets, pictures and web pages as PDF.
- Moves, renames, hides and deletes files, and pins the folders you use most.

| Markdown with a diagram | Your signature |
| --- | --- |
| ![A Markdown file with a flowchart, a table and a task list](docs/images/markdown.png) | ![The box where you draw a signature](docs/images/signature.png) |

## Docs

- [Using Paperview](docs/using.md)
- [Installing](docs/installing.md)
- [Development](docs/development.md)

## License

MIT. See [LICENSE](LICENSE).
