# Installing

This version isn't released yet, so you [build it yourself](development.md). `build/installer.sh` makes the files for Windows in `dist/`, and `build/build-linux.sh` those for Linux in `dist/linux/`.

## Windows: the installer

Run `Paperview-Blood-Setup.exe`. Windows warns the first time, because the app isn't signed. Click "More info", then "Run anyway".

It installs for your Windows user, without admin rights, into `%LOCALAPPDATA%\Programs\Paperview Blood`. It adds:

- Paperview Blood under "Open with" for the file types it opens
- "Open with Paperview Blood" in the right-click menu of .docx, .pdf and .pptx files
- "Open folder in Paperview Blood" when you right-click a folder, or empty space inside one. On Windows 11 that's under "Show more options".
- Start menu and desktop shortcuts
- an entry in Windows Settings, under Apps

Windows doesn't let an app make itself the default. **Settings** in Paperview has **Choose in Windows Settings**, where you can pick it for each file type.

## Windows: the zip

`Paperview-Blood-portable.zip` runs without installing. Extract it and open `Paperview Blood.exe`.

## Linux

There are three files, for Ubuntu 24.04, Debian 13, Fedora 39 or anything newer:

- **.deb**, for Ubuntu, Debian and Mint: `sudo apt install ./Paperview-Blood-amd64.deb`
- **.rpm**, for Fedora: `sudo dnf install ./Paperview-Blood-x86_64.rpm`
- **AppImage**, for the rest. Make it executable and open it.

The first two also install what plays videos (GStreamer) and shows web pages and emails (WebKitGTK). The AppImage uses the ones you have. Without them everything else still works.

Word and Excel files look closest to the original with the Carlito font, `fonts-crosextra-carlito` on Ubuntu. Chinese, Japanese and Korean need a font too, such as `fonts-noto-cjk`.

Some things work only on Windows: Quick look, updating by itself, and choosing file types in Settings.

## Updates

Paperview looks for a new release when you click **Check for updates** in Settings. It only takes a release that has this version's installer, and there is none yet.

In an installed copy you can switch on **Update automatically**. It then asks GitHub when it starts and every six hours, and puts a new version in when you close Paperview.

An installed copy downloads the update, checks that it arrived whole, and shows **Update** at the top. It's kept until it's installed, so it isn't downloaded again. A copy from the zip shows **New version**, and you download that one yourself.

## Your settings

Settings, signatures, earlier versions and unsaved edits are in `%APPDATA%\Paperview Blood`, or `~/.config/Paperview Blood` on Linux.

## Removing it

If you switched on **Agents**, switch it off in Settings first: uninstalling leaves Claude Code, Codex and Pi set up to start Paperview.

On Windows, uninstall it in Windows Settings, under Apps. Tick "My signatures, earlier versions and settings" to delete those too. If you used the zip, switch off **Quick look** first, then delete its folder and `%APPDATA%\Paperview Blood`.
