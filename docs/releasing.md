# Making a release

The maintainer says when. Releases are few, with several changes in each.

## Before

1. Set the version in `app/news.blood` and `app/package.blood`, and write what's new in `app/news.blood`. That list is what users see in the app: at most four lines, about what they'd notice.
2. Bring the docs, the site and its pictures in `site/shots/` in line.
3. Test everything: `for p in app pkg/*; do blood test $p; done`. Every line has to start with `ok`.
4. Commit, so that what you build is what's in Git.

## Build

In this order, as each step uses the one before:

```bash
build/build-win.sh
build/installer.sh
build/build-linux.sh
python3 build/feeds.py
```

`feeds.py` comes last. It writes the checksums that `site/install.sh` and versions before 0.11 look at, so building anything after it breaks both.

## Try

1. Use the builds as in [Testing](testing.md), on Windows and on Linux.
2. Rehearse the update from the version before.
3. Ask to have the finished `dist/Paperview-Setup.exe` checked by Windows' virus scanner. This only looks: `MpCmdRun.exe -Scan -ScanType 3 -File FILE -DisableRemediation`. If it finds something, don't release. Microsoft takes reports of false alarms at <https://www.microsoft.com/wdsi/filesubmission>.
4. Let the maintainer use it for a while: installed on their PC, after a yes.

## Publish

After the maintainer's yes:

1. Merge into `main` through a pull request. That also publishes the site.
2. Make the release as a draft, with these seven files and no others. Their names stay the same, as the site and the updater ask for them:

   ```bash
   gh release create vX.Y.Z --draft --target main --title "Paperview X.Y.Z" --notes-file notes.md \
     dist/Paperview-Setup.exe dist/Paperview-portable.zip dist/latest.yml \
     dist/linux/Paperview-amd64.deb dist/linux/Paperview-x86_64.rpm dist/linux/Paperview-x86_64.AppImage dist/linux/latest-linux.yml
   ```

3. Compare the checksums GitHub shows with those of your files, then `gh release edit vX.Y.Z --draft=false --latest`.
4. Run the command for Linux from the site, download the installer from the site, and compare it once more.

Installed copies with automatic updates get it within six hours. There's no taking it back: a mistake needs a new version. Never replace a file of a release that's out.

## Keep the map

A crash report says where in the program it happened, as numbers. Only the map made by the very same build turns those into names, and building again can move things. So copy `dist/symbols/` to somewhere safe, one folder for each version, before the next build overwrites it. The maintainer's are in `~/paperview-maps/VERSION/`. To read a report of an older version, put its files back in `dist/symbols/`.
