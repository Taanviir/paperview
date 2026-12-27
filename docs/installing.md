# Installing, updating and removing

## Install

1. [Download Paperview](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-Setup.exe) and open the file.
2. If Windows says it "protected your PC", click **More info**, then **Run anyway**. Paperview has no paid certificate, so Windows doesn't know it yet.
3. Wait for it to open by itself. That takes about a minute, most of it Windows checking the new files.

The first time, Paperview asks which folders to keep in the sidebar, whether to open your files with it, light or dark, and whether to update by itself.

It installs only for you, without admin rights. You get shortcuts in the Start menu and on the desktop, **Open with Paperview** when you right-click a Word document, PDF or slide deck, and **Open folder in Paperview** on a folder.

Files that open in Paperview get an icon for their type in File Explorer: red for PDFs, blue for Word, green for spreadsheets and so on. If yours shows Paperview's own icon, it was set with **Open with**. Choose Paperview for that type in Windows Settings, under **Apps > Default apps > Paperview**, and it gets its own.

### Open PDFs and other files with Paperview

Windows lets only you decide this. Open **⋯ → About and updates → Open files with Paperview…**, click a type such as .pdf in the list, and pick Paperview.

## Update

Paperview looks for a new version when you ask: **⋯ → About and updates → Check for updates**. Look now and then, as new versions also fix problems.

Or say yes to automatic updates when Paperview first asks, or later in Settings (Ctrl+,). It then looks when it starts and every few hours, downloads a new version in the background, and updates the next time you close it.

To update right away, click **Update ready** in the top bar, then **Restart to update**. Paperview closes, updates, and opens again where you were.

**About and updates** also shows your version and what's new in it. Paperview asks GitHub for the newest version, and sends nothing about you or your files. [What Paperview sends and keeps](https://taanviir.github.io/paperview/privacy.html) has the rest.

## Remove

If you switched on **Agents**, switch it off first. That takes away what Paperview added to Claude Code, Codex and Pi.

1. Open Windows **Settings → Apps → Installed apps**, find Paperview, and choose **Uninstall**.
2. Paperview asks once. Your documents always stay where they are.
3. Tick **Also delete my signatures, pinned folders and settings** if you want those gone too. Leave it unticked if you might come back.

## The portable version

[The portable version](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-portable.zip) runs without installing, for example from a USB stick. Right-click the zip, choose **Extract All**, and open `Paperview.exe` in the Paperview folder. Keep the folder together.

It can't update itself. It looks for a new version when you press **Check for updates**, or by itself if you allowed that. If there is one, a button in the top bar opens About, which has the download page. To remove it, delete the folder. Its settings are in `%APPDATA%\Paperview`.

## Linux

It's for 64-bit Intel and AMD PCs. Download the file for yours, and install it from the folder it's in:

| System | File | Install |
| --- | --- | --- |
| Debian, Ubuntu | [Paperview-amd64.deb](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-amd64.deb) | `sudo apt install ./Paperview-amd64.deb` |
| Red Hat, Fedora | [Paperview-x86_64.rpm](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-x86_64.rpm) | `sudo dnf install ./Paperview-x86_64.rpm` |
| Others | [Paperview-x86_64.AppImage](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-x86_64.AppImage) | `chmod +x Paperview-x86_64.AppImage`, then open it |

Quick look and agents only work on Windows. Paperview can tell you when a new version is out, but doesn't install it: download the new file and install it the same way.

To remove it, run `sudo apt remove paperview` or `sudo dnf remove paperview`, or delete the AppImage. Your settings stay in `~/.config/Paperview` until you delete that folder.

## Building it yourself

See [development.md](development.md). `pnpm build:win` makes the installer and `pnpm install:win` runs it.
