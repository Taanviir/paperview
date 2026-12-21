//! The Open panel's paths and places: Windows paths as they are, WSL ones as Linux writes them
//! (/home/me) next to the distribution's name, and the folders and drives to start from.

use std::time::Duration;

use crate::kinds::is_supported;

/// What's typed, as a path to read, or None if it isn't a path. `distro` is used for Linux
/// paths; /mnt/c is the C: drive whichever way it's reached. Off Windows, a Linux path is read
/// as it is.
pub fn to_windows(text: &str, distro: Option<&str>) -> Option<String> {
    if let Some(rest) = text.strip_prefix("/mnt/") {
        let (letter, tail) = rest.split_once('/').unwrap_or((rest, ""));
        if letter.len() == 1 && letter.chars().all(|c| c.is_ascii_alphabetic()) {
            return Some(format!("{}:\\{}", letter.to_ascii_uppercase(), tail.replace('/', "\\")));
        }
    }
    if text.starts_with('/') {
        return match distro {
            Some(d) => Some(format!(r"\\wsl.localhost\{d}{}", text.replace('/', "\\"))),
            None if !cfg!(windows) => Some(text.to_string()),
            None => None,
        };
    }
    if is_drive(text) {
        let p = text.replace('/', "\\");
        return Some(if p.len() == 2 { p + "\\" } else { p });
    }
    text.starts_with(r"\\").then(|| text.to_string())
}

fn is_drive(text: &str) -> bool {
    let b = text.as_bytes();
    b.len() >= 2 && b[0].is_ascii_alphabetic() && b[1] == b':'
}

/// A path read from disk, as the panel shows it: (distribution, text).
pub fn from_windows(p: &str) -> (Option<String>, String) {
    let lower = p.to_lowercase();
    for prefix in [r"\\wsl.localhost\", r"\\wsl$\"] {
        if lower.starts_with(prefix) {
            let rest = &p[prefix.len()..];
            let (name, tail) = rest.split_once('\\').map(|(n, t)| (n, format!("\\{t}"))).unwrap_or((rest, String::new()));
            let text = tail.replace('\\', "/");
            return (Some(name.to_string()), if text.is_empty() { "/".into() } else { text });
        }
    }
    (None, p.to_string())
}

/// The folder to list, and the start of a name in it. In a Linux path a backslash is part of
/// a name.
pub fn split(text: &str) -> (&str, &str) {
    let slash = text.rfind('/');
    let back = if text.starts_with('/') { None } else { text.rfind('\\') };
    let cut = slash.max(back).map_or(0, |i| i + 1);
    (&text[..cut], &text[cut..])
}

pub fn as_folder(text: &str) -> String {
    if text.ends_with(['/', '\\']) {
        text.to_string()
    } else {
        format!("{text}{}", if text.starts_with('/') { '/' } else { '\\' })
    }
}

/// The folder above, or None at the top of a drive, share or distribution.
pub fn parent(text: &str) -> Option<String> {
    let bare = text.trim_end_matches(['/', '\\']);
    let share = bare.strip_prefix(r"\\").is_some_and(|rest| rest.split('\\').count() <= 2);
    if bare.is_empty() || (bare.len() == 2 && is_drive(bare)) || share {
        return None;
    }
    Some(split(bare).0.to_string())
}

/// The folders and the files Paperview opens in one folder.
#[derive(Clone, Default)]
pub struct Found {
    pub dirs: Vec<String>,
    pub files: Vec<String>,
}

/// None if `dir` can't be read. Links count as what they lead to.
pub fn list(dir: &str) -> Option<Found> {
    let mut out = Found::default();
    for e in std::fs::read_dir(dir).ok()?.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with('$') || name == "System Volume Information" {
            continue;
        }
        let Ok(meta) = std::fs::metadata(e.path()) else { continue };
        if meta.is_dir() {
            out.dirs.push(name);
        } else if meta.is_file() && is_supported(&name) {
            out.files.push(name);
        }
    }
    Some(out)
}

/// Where the panel starts from when nothing is typed.
#[derive(Clone, Default)]
pub struct Places {
    pub home: String,
    pub folders: Vec<String>,
    pub drives: Vec<String>,
    pub distros: Vec<String>,
}

pub fn places() -> Places {
    let home = std::env::var(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap_or_else(|_| "/".into());
    let folders = ["Desktop", "Documents", "Downloads"]
        .iter()
        .map(|f| crate::kinds::join(&home, f))
        .filter(|p| std::path::Path::new(p).is_dir())
        .collect();
    Places { home, folders, drives: drives(), distros: crate::scan::wsl_distros().into_iter().map(|d| d.name).collect() }
}

/// A drive that doesn't answer within a second, such as a lost network drive, is left out.
fn drives() -> Vec<String> {
    if !cfg!(windows) {
        return vec!["/".into()];
    }
    let (tx, rx) = std::sync::mpsc::channel();
    for c in 'A'..='Z' {
        let tx = tx.clone();
        std::thread::spawn(move || {
            let d = format!("{c}:\\");
            let _ = tx.send((c, std::fs::metadata(&d).is_ok()));
        });
    }
    drop(tx);
    let deadline = std::time::Instant::now() + Duration::from_secs(1);
    let mut there = Vec::new();
    while let Some(left) = deadline.checked_duration_since(std::time::Instant::now()) {
        match rx.recv_timeout(left) {
            Ok((c, true)) => there.push(c),
            Ok(_) => {}
            Err(_) => break,
        }
    }
    there.sort();
    there.into_iter().map(|c| format!("{c}:\\")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn typed_paths_lead_to_the_right_folders() {
        let w = |text: &str, want: Option<&str>, distro: Option<&str>| assert_eq!(to_windows(text, distro).as_deref(), want, "{text}");
        let ubuntu = Some("Ubuntu");
        w("/home/me/", Some(r"\\wsl.localhost\Ubuntu\home\me\"), ubuntu);
        w("/", Some(r"\\wsl.localhost\Ubuntu\"), ubuntu);
        w("/mnt/c/Users/", Some(r"C:\Users\"), ubuntu);
        w("/mnt/c", Some(r"C:\"), ubuntu);
        w("/mnt/cache/", Some(r"\\wsl.localhost\Ubuntu\mnt\cache\"), ubuntu);
        w("c:", Some(r"c:\"), ubuntu);
        w("C:/Users/me", Some(r"C:\Users\me"), ubuntu);
        w(r"\\server\share\", Some(r"\\server\share\"), ubuntu);
        w("downloads", None, ubuntu);
        if cfg!(windows) {
            w("/home", None, None);
        }

        assert_eq!(from_windows(r"\\wsl.localhost\Ubuntu\home\me"), (Some("Ubuntu".into()), "/home/me".into()));
        assert_eq!(from_windows(r"\\wsl$\Debian"), (Some("Debian".into()), "/".into()));
        assert_eq!(from_windows(r"C:\Docs"), (None, r"C:\Docs".into()));

        assert_eq!(split(r"/home/me/a\b"), ("/home/me/", r"a\b"), "a backslash is part of a Linux name");
        assert_eq!(split(r"C:\Docs/x"), (r"C:\Docs/", "x"));
        assert_eq!(split("docs"), ("", "docs"));
        assert_eq!(as_folder(r"C:\Docs"), r"C:\Docs\");
        assert_eq!(as_folder("/home/"), "/home/");

        for (at, up) in [
            (r"C:\Docs\", Some(r"C:\")),
            (r"C:\", None),
            ("/home/me/", Some("/home/")),
            ("/home/", Some("/")),
            ("/", None),
            (r"\\server\share\a\", Some(r"\\server\share\")),
            (r"\\server\share\", None),
        ] {
            assert_eq!(parent(at).as_deref(), up, "{at}");
        }
    }
}
