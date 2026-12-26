# Installing

This version isn't released yet, so you [build it yourself](development.md). `build/installer.sh` makes both files below in `dist/`.

## The installer

Run `Paperview-Blood-Setup.exe`. Windows warns the first time, because the app isn't signed. Click "More info", then "Run anyway".

It installs for your Windows user, without admin rights, into `%LOCALAPPDATA%\Programs\Paperview Blood`. It adds:

- Paperview Blood under "Open with" for the file types it opens
- "Open with Paperview Blood" in the right-click menu of .docx, .pdf and .pptx files
- "Open folder in Paperview Blood" when you right-click a folder, or empty space inside one. On Windows 11 that's under "Show more options".
- Start menu and desktop shortcuts
- an entry in Windows Settings, under Apps

Windows doesn't let an app make itself the default. **Settings** in Paperview has **Choose in Windows Settings**, where you can pick it for each file type.

## The zip

`Paperview-Blood-portable.zip` runs without installing. Extract it and open `Paperview Blood.exe`.

## Updates

Paperview looks for a new release when you click **Check for updates** in Settings. It only takes a release that has this version's installer, and there is none yet.

In an installed copy you can switch on **Update automatically**. It then asks GitHub when it starts and every six hours.

An installed copy downloads the update, checks that it arrived whole, and shows **Update** at the top. A copy from the zip shows **New version**, and you download that one yourself.

## Your settings

Settings, signatures, earlier versions and unsaved edits are in `%APPDATA%\Paperview Blood`.

## Removing it

Uninstall it in Windows Settings, under Apps. Tick "My signatures, earlier versions and settings" to delete those too. If you used the zip, switch off **Quick look** first, then delete its folder and `%APPDATA%\Paperview Blood`.
