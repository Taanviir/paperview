# Installing, updating and removing

## Install

1. [Download Paperview](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-Setup.exe) and open the file.
2. If Windows says it "protected your PC", click **More info**, then **Run anyway**. Paperview has no paid certificate, so Windows doesn't know it yet.
3. Wait for it to open by itself. That takes about a minute, most of it Windows checking the new files.

The first time, Paperview asks which folders to keep in the sidebar, whether to open your files with it, and light or dark.

It installs only for you, without admin rights. You get shortcuts in the Start menu and on the desktop, and **Open with Paperview** when you right-click a document or a folder.

Files that open in Paperview get an icon for their type in File Explorer: red for PDFs, blue for Word, green for spreadsheets and so on. If yours shows Paperview's own icon, it was set with **Open with**. Choose Paperview for that type in Windows Settings, under **Apps > Default apps > Paperview**, and it gets its own.

### Open PDFs and other files with Paperview

Windows lets only you decide this. Open **⋯ → About and updates → Open files with Paperview…**, click a type such as .pdf in the list, and pick Paperview.

## Update

Paperview looks for a new version when it starts and every few hours, and downloads it in the background. You don't have to do anything: it updates the next time you close it.

To update right away, click **Update ready** in the top bar, then **Restart to update**. Paperview closes, updates, and opens again where you were.

**⋯ → About and updates** shows your version, what's new in it, and a button to check for updates. Paperview asks GitHub for the newest version and sends nothing else.

## Remove

1. Open Windows **Settings → Apps → Installed apps**, find Paperview, and choose **Uninstall**.
2. Paperview asks once. Your documents always stay where they are.
3. Tick **Also delete my signatures, pinned folders and settings** if you want those gone too. Leave it unticked if you might come back.

## The portable version

[The portable version](https://github.com/Taanviir/paperview/releases/latest/download/Paperview-portable.zip) runs without installing, for example from a USB stick. Right-click the zip, choose **Extract All**, and open `Paperview.exe` in the Paperview folder. Keep the folder together.

It can't update itself. When a new version is out, a button in the top bar says so and opens the download page. To remove it, delete the folder. Its settings are in `%APPDATA%\Paperview`.

## Building it yourself

See [development.md](development.md). `pnpm build:win` makes the installer and `pnpm install:win` runs it.
