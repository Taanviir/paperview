#!/usr/bin/env python3
"""rehearse-update.py OLD-SETUP NEW-SETUP: installs one version and puts the next over it, on a Windows desktop nobody sees, and checks that
settings, a signature and a file's earlier version stay. Then it takes everything away again.

Both have to be installers for the update test, which install as "Paperview Trial" beside the real one: build/installer.sh FOLDER makes
FOLDER/Trial-Setup.exe from dist/Paperview.exe. For the old one, do that in a worktree of its tag. Windows may warn about these installers,
so ask before running this on someone's PC."""
import json, os, pathlib, shutil, subprocess, sys, time

root = pathlib.Path(__file__).resolve().parent.parent
old, new = map(os.path.abspath, sys.argv[1:3])
run = lambda *a: subprocess.run(a, cwd="/mnt/c", stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60).stdout.decode(errors="replace").replace("\r", "")
path = lambda p: subprocess.check_output(["wslpath", p], text=True).strip()
win = lambda p: subprocess.check_output(["wslpath", "-w", str(p)], text=True).strip()
system = "/mnt/c/Windows/System32/"
local = pathlib.Path(path(run(system + "cmd.exe", "/c", "echo %LOCALAPPDATA%").split("\n")[0].strip()))
exe, app, data, temp = "Paperview Trial.exe", local / "Programs/paperview-trial", local / "Paperview Trial", local / "Temp/paperview-rehearsal"
pids = lambda name: [l.split('","')[1] for l in run(system + "tasklist.exe", "/fi", f"IMAGENAME eq {name}", "/fo", "csv", "/nh").splitlines() if name in l]

def until(what, seconds, done):
    end = time.time() + seconds
    while time.time() < end:
        # A file that's being replaced can't be read for a moment.
        try:
            if done(): return print("ok", what, flush=True)
        except OSError: pass
        time.sleep(0.3)
    sys.exit(f"NOT OK: {what}")

if app.exists() or pids(exe): sys.exit(f"There's a trial already: {app}")
for d in (data, temp): shutil.rmtree(d, ignore_errors=True)
(temp / "docs").mkdir(parents=True)
(temp / "docs/notes.txt").write_text("First line\r\n")
subprocess.run(["sh", str(root / "tools/windows/build.sh"), "stage", str(temp)], check=True)
shutil.copy(old, temp / "old.exe"); shutil.copy(new, temp / "new.exe")
stage = subprocess.Popen([str(temp / "stage.exe")], cwd=temp, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

def do(line):
    stage.stdin.write(line + "\n"); stage.stdin.flush()
    out = []
    while (l := stage.stdout.readline().strip()) != ".":
        if not l and stage.poll() is not None: break
        out.append(l)
    return "\n".join(out)

try:
    do(f'run "{win(temp)}\\old.exe" /S')
    until("the old one installs", 60, lambda: (app / "Uninstall.exe").exists() and not pids("old.exe"))
    was = (app / exe).read_bytes()
    (data / "signatures").mkdir(parents=True); (data / "signatures/1.png").write_bytes(b"ink")
    (data / "history/blobs").mkdir(parents=True); (data / "history/blobs/aa").write_bytes(b"one")
    kept = dict(set_up=True, brought=True, theme="dark", pins=[win(temp / "docs")])
    (data / "settings.json").write_text(json.dumps(kept))
    (data / "history/index.json").write_text(json.dumps(dict(files=[dict(path=win(temp / "docs/notes.txt"), all=[dict(time=1, seen=int(time.time() * 1000), size=3, blob="aa")])])))
    do(f'run "{win(app)}\\{exe}" "{win(temp)}\\docs"')
    until("it opens", 20, lambda: "BloodUiWindowClass" in do("list"))
    time.sleep(2); do(f"close x|{exe}")
    until("it closes", 20, lambda: not pids(exe))
    do(f'run "{win(temp)}\\new.exe" /S --update --stay-closed')
    until("the new one installs over it", 60, lambda: (app / exe).exists() and (app / exe).read_bytes() != was and not pids("new.exe"))
    do(f'run "{win(app)}\\{exe}"')
    until("it opens", 20, lambda: "BloodUiWindowClass" in do("list"))
    time.sleep(2); do(f"close x|{exe}")
    until("it closes", 20, lambda: not pids(exe))
    now = json.loads((data / "settings.json").read_text())
    until("theme and pins stayed", 1, lambda: now["theme"] == "dark" and now["pins"] == kept["pins"])
    until("the signature and the earlier version stayed", 1, lambda: (data / "signatures/1.png").read_bytes() == b"ink" and (data / "history/blobs/aa").exists())
    do(f'run "{win(app)}\\Uninstall.exe" /S')
    until("it's gone after uninstalling", 60, lambda: not app.exists())
finally:
    for p in pids(exe): run(system + "taskkill.exe", "/f", "/pid", p)
    try: stage.stdin.write("end\n"); stage.stdin.flush()
    except OSError: pass
    time.sleep(1)
    if app.exists(): print(f"left: {app}. Run its Uninstall.exe.")
    for d in (data, temp): shutil.rmtree(d, ignore_errors=True)
