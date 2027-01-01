# Making a release

The maintainer says when. Releases are few, with several changes in each.

## Before

1. Set the version in `app/news.blood` and `app/package.blood`, and write what's new in `app/news.blood`. That list is what users see in the app: at most four lines, about what they'd notice.
2. Bring the docs, the site and the README's pictures in line. The files on the site are made by hand in `site/index.html` and `site/site.js`.
3. Test everything: `for p in app pkg/*; do blood test $p; done`. Every line has to start with `ok`.
4. Commit, so that what you build is what's in Git.

## Build

In this order, as each step uses the one before:

```bash
build/build-win.sh
build/installer.sh
build/build-linux.sh
python3 build/feeds.py
version=X.Y.Z; mkdir -p ~/paperview-maps/$version && cp dist/symbols/* ~/paperview-maps/$version/
```

`feeds.py` comes last. It writes the checksums that `site/install.sh` and versions before 0.11 look at, so building anything after it breaks both. After any fix, commit it and do all of this again.

## Try

1. Use the builds as in [Testing](testing.md), on Windows and on Linux.
2. Rehearse the update from the version before, and run `tools/folder-free.sh`: a folder whose files were opened has to be free to delete.
3. Ask to have the finished `dist/Paperview-Setup.exe` checked by Windows' virus scanner. This only looks. The scanner is `C:\ProgramData\Microsoft\Windows Defender\Platform\` with the newest folder in there: `MpCmdRun.exe -Scan -ScanType 3 -File FILE -DisableRemediation`. If it finds something, don't release. Microsoft takes reports of false alarms at <https://www.microsoft.com/wdsi/filesubmission>.
4. Let the maintainer use it for a while: installed on their PC, after a yes.

## Publish

After the maintainer's yes:

1. Merge into `main` through a pull request. If the site changed, this also publishes it, a few minutes before the release is there.
2. Check that `main` has what you built: `git diff COMMIT-YOU-BUILT origin/main -- app pkg build` shows nothing.
3. Make the release as a draft, with these seven files. `notes.md` is what the release page says: that it's an alpha, how to get it, what's new, and what someone has to do when they update. The last release is a good example. Their names stay the same, as the site and the updater ask for them:

   ```bash
   gh release create vX.Y.Z --draft --target main --title "Paperview X.Y.Z" --notes-file notes.md \
     dist/Paperview-Setup.exe dist/Paperview-portable.zip dist/latest.yml \
     dist/linux/Paperview-amd64.deb dist/linux/Paperview-x86_64.rpm dist/linux/Paperview-x86_64.AppImage dist/linux/latest-linux.yml
   ```

4. Compare the checksums GitHub shows with those of your files, then `gh release edit vX.Y.Z --draft=false --latest`.
5. Run the command for Linux from the site, download the installer from the site, and compare it once more.

Installed copies with automatic updates get it within six hours. If it turns out to harm people, mark the version before as the latest one (`gh release edit vOLD --latest`), so that no one else gets it, and make a new version. Those who have it already don't go back. Never replace a file of a release that's out.

## The site's address

The site is at <https://paperview.tanvirahmedanas.com/>. GitHub Pages serves it. The maintainer's Cloudflare has a CNAME record `paperview` to `taanviir.github.io`, as **DNS only**: through Cloudflare's proxy, they'd see the visitors too. GitHub sends the address from before, `taanviir.github.io/paperview`, on to this one. Versions up to 0.12.2 and older guides use that one, so the record has to stay.

## Keep the map

A crash report says where in the program it happened, as numbers. Only the map made by the very same build turns those into names, and building again can move things. The step above keeps it in `~/paperview-maps/`, where `build/where.py` looks. Without it, crash reports of that version can't be read any more, so the maintainer keeps a copy of that folder elsewhere too. Ask them for it if yours is missing.
