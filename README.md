<a href="https://paperview.tanvirahmedanas.com/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-black.png">
  <img src="docs/images/banner-paper.png" alt="Paperview opens files… faster than you can blink">
</picture></a>

One free app for Word documents, PDFs, Excel spreadsheets, PowerPoint slides, photos and videos, on Windows and Linux. You don't need Microsoft Office or an account.

**This is an alpha version.** Expect bugs, and keep a copy of any file you edit with it. If something goes wrong, [report it](https://github.com/Taanviir/paperview/issues/new/choose).

[Try it on the website](https://paperview.tanvirahmedanas.com/), or install it.

## Install

**Windows:** [download the installer](https://paperview.tanvirahmedanas.com/#windows) and open it.

**Linux:** open a terminal and run:

```sh
curl -fsSL https://paperview.tanvirahmedanas.com/install.sh | sh
```

That gets the newest version from GitHub, checks that the download is complete, and installs it. You can [read it first](site/install.sh). [Installing](docs/installing.md) has the other ways, and how to remove it.

## What it does

![A Word document open in Paperview with a signature on it](docs/images/document.png)

- Opens .docx, .pdf, .pptx, .xlsx, .xls, .ods, .csv, pictures (iPhone photos too), videos, music, emails, zip files, Markdown and web pages. Any other text file opens too, with its code coloured.
- Finds files and folders by name, and words inside files, from one search (Ctrl+O). It searches folders in WSL too.
- Shows a file when you press Space on it in File Explorer on Windows, if you switch that on.
- In a spreadsheet, shows only the rows with a value you pick, adds up the cells you select, and says where a total comes from.
- Adds a signature, text or a date to a document, and saves a signed copy.
- Edits PDFs: change the text on the page, white things out, draw, highlight, and add links and form fields. It fills in forms too.
- Edits text, code and Markdown, with the result beside the text.
- Shows any two files side by side. It compares two versions of one, and shows what changed since the last Git commit. It can also keep earlier versions of your documents.
- Reads documents aloud in English, on your computer.
- Moves, turns, deletes and adds the pages of a PDF, and puts PDFs together. The original stays as it is.
- Exports documents, slides, sheets, pictures and web pages as PDF.
- Shows the comments and tracked changes in Word documents.
- Moves, renames, hides and deletes files, and pins the folders you use most.
- Lets Claude Code, Codex and Pi show you files and comment on them, on Windows, if you switch that on.

| Markdown with a diagram | Your signature |
| --- | --- |
| ![A Markdown file with a flowchart, a table and a task list](docs/images/markdown.png) | ![The box where you draw your signature](docs/images/signature.png) |

## What it doesn't do

It doesn't edit Word or Excel files, and it doesn't open the old .doc and .ppt ones. Your files stay on your computer: [when it goes online](https://paperview.tanvirahmedanas.com/privacy.html).

## How it's made

It's written in [Blood](https://blood-lang.org), and draws your files itself. Web pages and emails are the exception: they use the WebView2 that comes with Windows, or WebKitGTK on Linux.

Up to 0.10 it was built on Electron, which puts a whole browser in every app. Without that, the download went from 128 MB to 6.7 MB on Windows, and a PDF of 756 pages opens in 0.29 seconds instead of 0.71.

## Docs

- [Using Paperview](docs/using.md)
- [Installing](docs/installing.md)
- [Development](docs/development.md)

## License

MIT. See [LICENSE](LICENSE).
