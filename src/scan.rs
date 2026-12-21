//! Reading folders: every supported file under a folder, the WSL distributions and their home
//! folders, and file times for sorting by date.

use std::collections::HashSet;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, SystemTime};

use crate::kinds::{is_supported, join};

/// Folders the user hid: by name anywhere ("dist") or one by its full path. Lower case, since
/// Windows paths ignore case.
#[derive(Clone, Default, Debug)]
pub struct Hidden {
    pub names: HashSet<String>,
    pub paths: HashSet<String>,
}

impl Hidden {
    pub fn new(names: &[String], paths: &[String]) -> Self {
        Hidden {
            names: names.iter().map(|s| s.to_lowercase()).collect(),
            paths: paths.iter().map(|s| s.to_lowercase()).collect(),
        }
    }
}

pub struct Listing {
    pub files: Vec<String>,
    pub truncated: bool,
}

const MAX_DIRS: usize = 20_000;

// "~$" files are the lock files Office leaves next to open documents.
fn is_doc(name: &str) -> bool {
    is_supported(name) && !name.starts_with("~$")
}

// Hidden, system ($Recycle.Bin) and package folders never hold documents worth listing.
fn skip_dir(name: &str) -> bool {
    name.starts_with('.') || name.starts_with('$') || name == "node_modules"
}

/// Every supported file in dir, and in its subfolders when deep. None if dir is not a folder.
/// Subfolders are read on a few threads at once: over a WSL share each read waits on the
/// network more than the disk.
pub fn list_docs(dir: &str, deep: bool, hidden: &Hidden) -> Option<Listing> {
    if !Path::new(dir).is_dir() {
        return None;
    }
    // Opening a whole distribution shouldn't read all of C: through it.
    let into_drives = is_wsl_drive(dir);
    let seen = AtomicUsize::new(0);
    let mut files = Vec::new();
    let mut level = vec![dir.to_string()];
    while !level.is_empty() {
        let results: Vec<(Vec<String>, Vec<String>)> = std::thread::scope(|scope| {
            let chunks: Vec<_> = level.chunks(level.len().div_ceil(8).max(1)).collect();
            let handles: Vec<_> = chunks
                .into_iter()
                .map(|chunk| {
                    let seen = &seen;
                    scope.spawn(move || {
                        let mut out = (Vec::new(), Vec::new());
                        for d in chunk {
                            if seen.fetch_add(1, Ordering::Relaxed) >= MAX_DIRS {
                                break;
                            }
                            read_one(d, deep, hidden, into_drives, &mut out.0, &mut out.1);
                        }
                        out
                    })
                })
                .collect();
            handles.into_iter().map(|h| h.join().unwrap_or_default()).collect()
        });
        level = Vec::new();
        for (f, d) in results {
            files.extend(f);
            level.extend(d);
        }
        if seen.load(Ordering::Relaxed) >= MAX_DIRS {
            return Some(Listing { files, truncated: true });
        }
    }
    Some(Listing { files, truncated: false })
}

/// A Windows drive as WSL mounts it: \\wsl.localhost\Ubuntu\mnt\c. Windows drops dots and
/// spaces ending a name, so "mnt." is mnt too.
pub fn is_wsl_drive(p: &str) -> bool {
    let lower = p.to_lowercase().replace('/', "\\");
    let Some(rest) = lower.strip_prefix(r"\\wsl.localhost\").or_else(|| lower.strip_prefix(r"\\wsl$\")) else { return false };
    let mut parts = rest.split('\\').skip(1).map(|x| x.trim_end_matches(['.', ' ']));
    parts.next() == Some("mnt") && parts.next().is_some_and(|d| d.len() == 1 && d.chars().all(|c| c.is_ascii_alphabetic()))
}

fn read_one(dir: &str, deep: bool, hidden: &Hidden, into_drives: bool, files: &mut Vec<String>, dirs: &mut Vec<String>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for e in entries.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        let Ok(ft) = e.file_type() else { continue };
        let p = join(dir, &name);
        if ft.is_file() && is_doc(&name) {
            files.push(p);
        } else if deep
            && ft.is_dir()
            && !skip_dir(&name)
            && !hidden.names.contains(&name.to_lowercase())
            && !hidden.paths.contains(&p.to_lowercase())
            && (into_drives || !is_wsl_drive(&p))
        {
            dirs.push(p);
        }
    }
}

/// Subfolder names, for the WSL picker. None if dir can't be read.
pub fn modified_ms(p: &str) -> Option<f64> {
    let m = std::fs::metadata(p).ok()?.modified().ok()?;
    Some(m.duration_since(SystemTime::UNIX_EPOCH).ok()?.as_secs_f64() * 1000.0)
}

pub struct FileInfo {
    pub size: u64,
    pub modified: Option<SystemTime>,
    pub created: Option<SystemTime>,
}

pub fn file_info(p: &str) -> Option<FileInfo> {
    let m = std::fs::metadata(p).ok()?;
    Some(FileInfo { size: m.len(), modified: m.modified().ok(), created: m.created().ok() })
}

// ---------- WSL ----------

pub struct Distro {
    pub name: String,
    pub uid: u32,
}

/// Installed WSL distributions from the registry, so none has to start just to be listed.
/// The default one comes first; Docker Desktop's own ones are left out.
pub fn wsl_distros() -> Vec<Distro> {
    if !cfg!(windows) {
        return Vec::new();
    }
    let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss";
    let mut cmd = std::process::Command::new("reg.exe");
    cmd.args(["query", key, "/s"]);
    hide_window(&mut cmd);
    let Ok(out) = cmd.output() else { return Vec::new() };
    parse_lxss(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(windows)]
pub fn hide_window(cmd: &mut std::process::Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
pub fn hide_window(_: &mut std::process::Command) {}

pub fn parse_lxss(out: &str) -> Vec<Distro> {
    let value = |block: &str, name: &str| -> Option<String> {
        block.lines().find_map(|l| {
            let t = l.trim_start();
            let rest = t.strip_prefix(name)?;
            let rest = rest.trim_start();
            let rest = rest.strip_prefix("REG_")?;
            let (_, v) = rest.split_once(char::is_whitespace)?;
            Some(v.trim().to_string())
        })
    };
    let mut blocks: Vec<String> = Vec::new();
    for line in out.lines() {
        if line.starts_with("HKEY_") || blocks.is_empty() {
            blocks.push(String::new());
        }
        let last = blocks.last_mut().unwrap();
        last.push_str(line);
        last.push('\n');
    }
    let fallback = blocks.iter().find_map(|b| value(b, "DefaultDistribution"));
    let mut distros: Vec<(bool, Distro)> = blocks
        .iter()
        .filter_map(|b| {
            let name = value(b, "DistributionName")?;
            if name.starts_with("docker-desktop") {
                return None;
            }
            let uid = value(b, "DefaultUid")
                .and_then(|v| u32::from_str_radix(v.trim_start_matches("0x"), 16).ok())
                .unwrap_or(1000);
            let first = fallback.as_ref().is_some_and(|f| b.contains(f.as_str()));
            Some((first, Distro { name, uid }))
        })
        .collect();
    distros.sort_by_key(|(first, _)| !*first);
    distros.into_iter().map(|(_, d)| d).collect()
}

/// The home folder of a distribution's default user, as a Linux path. Reading /etc/passwd
/// starts the distribution if it isn't running, so it gets 15 seconds.
pub fn wsl_home(distro: &Distro) -> String {
    let path = format!(r"\\wsl.localhost\{}\etc\passwd", distro.name);
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(std::fs::read_to_string(path).unwrap_or_default());
    });
    let passwd = rx.recv_timeout(Duration::from_secs(15)).unwrap_or_default();
    passwd
        .lines()
        .map(|l| l.split(':').collect::<Vec<_>>())
        .find(|f| f.get(2).and_then(|u| u.parse::<u32>().ok()) == Some(distro.uid))
        .and_then(|f| f.get(5).map(|s| s.to_string()))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "/".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lxss() {
        let out = "\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\r\n    DefaultDistribution    REG_SZ    {b}\r\n\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\\{a}\r\n    DistributionName    REG_SZ    docker-desktop\r\n\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\\{c}\r\n    DistributionName    REG_SZ    Debian\r\n    DefaultUid    REG_DWORD    0x3e8\r\n\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\\{b}\r\n    DistributionName    REG_SZ    Ubuntu\r\n    DefaultUid    REG_DWORD    0x3e9\r\n";
        let d = parse_lxss(out);
        assert_eq!(d.iter().map(|d| d.name.as_str()).collect::<Vec<_>>(), ["Ubuntu", "Debian"]);
        assert_eq!(d[0].uid, 1001);
    }

    #[test]
    fn wsl_drives() {
        for p in [r"\\wsl.localhost\Ubuntu\mnt\c", r"\\wsl$\Ubuntu\mnt\D\work", r"\\wsl.localhost\Ubuntu\mnt.\c "] {
            assert!(is_wsl_drive(p), "{p}");
        }
        for p in [r"\\wsl.localhost\Ubuntu\mnt\cache", r"\\wsl.localhost\Ubuntu\home\me", r"C:\mnt\c", r"\\wsl.localhost\Ubuntu\mnt"] {
            assert!(!is_wsl_drive(p), "{p}");
        }
    }
}
