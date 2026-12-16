# Portable or installed

## Portable exe

Download `Paperview.exe` from the [latest release](https://github.com/Taanviir/paperview/releases/latest) and double-click it. Nothing gets installed, and you can keep it anywhere, a USB stick included.

Windows SmartScreen warns the first time, because the exe isn't code-signed. Click "More info", then "Run anyway".

The portable exe unpacks itself to a temporary folder on every start, so it takes a few seconds to open. To make it open .docx files, right-click one, choose Open with → Choose another app → More apps → Look for another app on this PC, and pick `Paperview.exe`.

## Installed

The installed version starts faster and adds itself to Windows. There's no installer download yet, so you build it from source on the Windows machine that will run it. See [development.md](development.md) for the setup. Then run:

```bash
pnpm build:win
pnpm install:win
```

It installs for your Windows user only, so it needs no admin rights. It copies the app to `%LOCALAPPDATA%\Programs\Paperview` and adds:

- Open with → Paperview in the right-click menu of every file type it opens
- "Open with Paperview" under "Show more options" for .docx and .pptx files
- "Open folder in Paperview" under "Show more options" when you right-click a folder, or empty space inside one
- Start menu and Desktop shortcuts
- an entry in Settings → Apps

Windows doesn't let apps make themselves the default. To open a file type in Paperview on double-click, right-click a file of that type, then Open with → Choose another app → Paperview → Always.

Run `pnpm install:win` again after a new build to update it. Close Paperview first.

## Uninstalling

Uninstall it from Settings → Apps like any other app. That removes the menu entries, shortcuts and program folder. Your remembered signature stays in `%APPDATA%\Paperview`; delete that folder too if you want it gone.

The portable exe has nothing to uninstall: delete the file. It keeps the remembered signature in the same `%APPDATA%\Paperview` folder.
