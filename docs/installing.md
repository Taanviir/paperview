# Installing

## The installer

1. Download `Paperview-Setup-<version>.exe` from the [latest release](https://github.com/Taanviir/paperview/releases/latest).
2. Run it. Windows SmartScreen warns the first time, because the app isn't code-signed. Click "More info", then "Run anyway".

It installs for your Windows user only, so it needs no admin rights, into `%LOCALAPPDATA%\Programs\Paperview`. It adds:

- Open with → Paperview in the right-click menu of every file type it opens
- "Open with Paperview" under "Show more options" for .docx, .pdf and .pptx files
- "Open folder in Paperview" under "Show more options" when you right-click a folder, or empty space inside one
- Start menu and Desktop shortcuts
- an entry in Settings → Apps

Windows doesn't let apps make themselves the default. To open a file type in Paperview on double-click, right-click a file of that type, then Open with → Choose another app → Paperview → Always.

## Updates

An installed Paperview checks GitHub for a new release when it starts and every few hours. It downloads only the parts that changed, in the background. When it's ready, a button in the toolbar says **Restart to update**; otherwise it updates the next time you close Paperview. Nothing is sent besides the requests for the release files.

## The zip

`Paperview-win-x64.zip` runs without installing, for example from a USB stick. Extract it, open the `Paperview` folder and double-click `Paperview.exe`. Keep the whole folder together, since `Paperview.exe` needs the files next to it.

The zip version can't update itself. When a new release is out, a button in the toolbar says so and opens the download page.

## Removing it

Uninstall it from Settings → Apps like any other app. That removes the menu entries, shortcuts and program folder, and asks whether to delete your saved signatures and settings too.

For the zip version, delete the `Paperview` folder. Your saved signatures and settings stay in `%APPDATA%\Paperview`; delete that folder too if you want them gone.

## Building it yourself

See [development.md](development.md). `pnpm build:win` makes the installer and `pnpm install:win` runs it.
