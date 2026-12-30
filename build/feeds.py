"""Writes dist/latest.yml and dist/linux/latest-linux.yml, where versions before 0.11 look for a new one. Run it on the
finished downloads: they check what they fetch against the hashes in here."""
import base64, datetime, hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
version = re.search(r'VERSION: str = "(.*)"', (root / "app/news.blood").read_text())[1]
now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")

def feed(to, files):
    lines = [f"version: {version}", "files:"]
    hashes = [base64.b64encode(hashlib.sha512(f.read_bytes()).digest()).decode() for f in files]
    for f, h in zip(files, hashes): lines += [f"  - url: {f.name}", f"    sha512: {h}", f"    size: {f.stat().st_size}"]
    (root / to).write_text("\n".join(lines + [f"path: {files[0].name}", f"sha512: {hashes[0]}", f"releaseDate: '{now}'"]) + "\n")

dist = root / "dist"
feed("dist/latest.yml", [dist / "Paperview-Setup.exe"])
linux = dist / "linux"
if (linux / "Paperview-x86_64.AppImage").exists(): feed("dist/linux/latest-linux.yml", [linux / n for n in ("Paperview-x86_64.AppImage", "Paperview-amd64.deb", "Paperview-x86_64.rpm")])
