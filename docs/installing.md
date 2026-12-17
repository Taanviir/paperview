# Zip or installed

## From the zip

1. Download `Paperview-win-x64.zip` from the [latest release](https://github.com/Taanviir/paperview/releases/latest).
2. Right-click it, choose Extract All, and pick where to keep it, for example your Documents folder or a USB stick.
3. Open the `Paperview` folder and double-click `Paperview.exe`.

Nothing gets installed. Keep the whole folder together, since `Paperview.exe` needs the files next to it. To start it from the Start menu, right-click `Paperview.exe` and choose Pin to Start.

Windows SmartScreen warns the first time, because the exe isn't code-signed. Click "More info", then "Run anyway".

To open .docx files with it, right-click one and choose Open with → Choose another app → More apps → Look for another app on this PC, then pick `Paperview.exe`.

## Installed

The installed version adds itself to Windows. There's no installer download yet, so you build it from source on the Windows machine that will run it. See [development.md](development.md) for the setup. Then run:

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

Run `pnpm install:win` again after a new build to update it. If Paperview is open, the installer closes it, installs, and starts it again, and it reopens where you were. If you have unsaved signatures or text, Paperview asks first, and the install stops if you keep them.

## Removing it

Uninstall the installed version from Settings → Apps like any other app. That removes the menu entries, shortcuts and program folder.

For the zip version, delete the `Paperview` folder.

Either way, your remembered signature and window size stay in `%APPDATA%\Paperview`. Delete that folder too if you want it gone.
