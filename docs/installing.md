# Installing

The files are with the [latest release](https://github.com/Taanviir/paperview/releases/latest). To make them yourself, see [Development](development.md).

## Windows: the installer

Run `Paperview-Setup.exe`. Windows warns the first time, because the app isn't signed. Click "More info", then "Run anyway".

It installs for your Windows user, without admin rights, into `%LOCALAPPDATA%\Programs\Paperview`. It adds:

- Paperview under "Open with" for the file types it opens
- "Open with Paperview" in the right-click menu of .docx, .pdf and .pptx files
- "Open folder in Paperview" when you right-click a folder, or empty space inside one. On Windows 11 that's under "Show more options".
- Start menu and desktop shortcuts
- an entry in Windows Settings, under Apps

Windows doesn't let an app make itself the default. **Default app** in Paperview's Settings has **Choose files…**, where you can pick it for each file type.

## Windows: the zip

`Paperview-portable.zip` runs without installing. Extract it and open `Paperview.exe`.

## Linux

Open a terminal and run:

```sh
curl -fsSL https://paperview.tanvirahmedanas.com/install.sh | sh
```

It gets the newest version from GitHub, checks that the download is complete, and installs it. Run it again to update. It uses the .deb or the .rpm, which ask for your password. On other systems, and without `sudo`, it puts the AppImage in `~/.local/bin` and Paperview in your menu of apps. You can [read it first](../site/install.sh).

Or install it yourself. There are three files, for Ubuntu 24.04, Debian 13, Fedora 39 or anything newer:

- **.deb**, for Ubuntu, Debian and Mint: `sudo apt install ./Paperview-amd64.deb`
- **.rpm**, for Fedora: `sudo dnf install ./Paperview-x86_64.rpm`
- **AppImage**, for the rest. Make it executable and open it.

The first two also install what plays videos (GStreamer) and shows web pages and emails (WebKitGTK). The AppImage uses the ones you have. Without them everything else still works.

Word and Excel files look closest to the original with the Carlito font, `fonts-crosextra-carlito` on Ubuntu. Chinese, Japanese and Korean need a font too, such as `fonts-noto-cjk`.

Some things work only on Windows: Quick look, updating by itself, and choosing file types in Settings.

## Updates

Paperview looks for a new release when you click **Check for updates** in Settings.

In an installed copy you can switch on **Automatic updates**. Paperview then checks GitHub when it starts and every six hours, and installs a new version when you close it.

An installed copy downloads the update, checks that the download is complete, and shows **Update** at the top. It's kept until it's installed, so it isn't downloaded again. A copy from the zip shows **New version**, and you download that one yourself.

## Your settings

Settings, signatures, earlier versions and unsaved edits are in `%LOCALAPPDATA%\Paperview`, or `~/.local/share/Paperview` on Linux.

## Coming from 0.10 or older

Paperview was rebuilt for 0.11, to be smaller and faster. To move from 0.10 or older, update in the app or run the new installer. The first time the new version starts, it brings over your theme, signatures, pinned folders, earlier versions of files, unsaved text, agents and their comments, and whether Quick look and automatic updates were on.

These start over: hidden folders, the width of the sidebar, the speed and voice of Read aloud, and where you were in each file. What you'd put on a page or filled in and not saved when it crashed doesn't come along either, so open that file and save it before you update.

The older one's own copy stays in `%APPDATA%\Paperview`, or `~/.config/Paperview` on Linux, until you press **Delete…** beside **Older Paperview** in Settings. Changes you never saved stay in that folder. When you delete a file's earlier versions in the new Paperview, the old copies are deleted too. To go back, uninstall Paperview without ticking the box and install [0.10.0](https://github.com/Taanviir/paperview/releases/tag/v0.10.0). Then switch **Agents** off and on, if you use them. If you ran the older one from the zip, delete the folder you extracted yourself.

## Removing it

If you switched on **Agents**, switch it off in Settings first: uninstalling leaves Claude Code, Codex and Pi set up to start Paperview.

On Windows, uninstall it in Windows Settings, under Apps. Tick "My signatures, earlier versions and settings" to delete those too. If you used the zip, switch off **Quick look** first, then delete its folder and `%LOCALAPPDATA%\Paperview`.
