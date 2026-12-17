# Paperview

A small Windows app for reading Word documents, PowerPoint slides and images, and signing them. No ads, no account, no cloud.

Website: https://taanviir.github.io/paperview/

![A Word document open in Paperview with a signature and a date placed on it](docs/images/document.png)

## Download

Get `Paperview-win-x64.zip` from the [latest release](https://github.com/Taanviir/paperview/releases/latest), extract it, and run `Paperview.exe` from the `Paperview` folder. Nothing gets installed.

Windows SmartScreen warns the first time because the exe isn't code-signed. Click "More info", then "Run anyway".

## What it does

- Opens .docx, .pptx, PNG, JPG, GIF, WebP and BMP files, one at a time or a whole folder with its subfolders.
- Opens folders inside WSL, from the WSL button or by running `paperview .` in a WSL shell.
- Lets you draw or load a signature, or type a line of text, and drag it onto a page.
- Saves a signed copy of a Word document or an image, and exports any of them to PDF.

| Slides | Your signature |
| --- | --- |
| ![A slide deck open in Paperview](docs/images/slides.png) | ![The signature pad](docs/images/signature.png) |

## Docs

- [Using Paperview](docs/using.md): opening files, signing, saving, shortcuts
- [Zip or installed](docs/installing.md): running it from the release zip, or installing it with right-click menu entries
- [Development](docs/development.md): building from source, how it's put together

## License

MIT. See [LICENSE](LICENSE).
