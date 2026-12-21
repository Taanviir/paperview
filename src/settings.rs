//! What Paperview remembers between runs: the window, the file list, hidden folders, the
//! place in each file, the last session and the WSL picker's folders. One JSON file in the
//! app's config folder, written whole through a temporary file so a crash never leaves half.

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// Its own name everywhere it keeps things, so it never touches the Electron Paperview's.
pub const APP_ID: &str = "Paperview RS";

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct Place {
    /// How far down, as a share of the file's height, so a different window size still
    /// lands close.
    pub at: f32,
    pub zoom: f32,
    pub fit: bool,
    /// When it was saved, in ms since 1970, so the oldest can go.
    pub t: f64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct Session {
    pub root: Option<String>,
    pub path: Option<String>,
    pub collapsed: Vec<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct HiddenFolders {
    pub names: Vec<String>,
    pub paths: Vec<String>,
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct SavedPlacement {
    pub position: (i32, i32),
    pub content_size: (u32, u32),
    pub scale: f64,
    pub maximized: bool,
    pub full_screen: bool,
    pub restore: Option<((i32, i32), (u32, u32))>,
}

impl SavedPlacement {
    pub fn from(p: &rune::WindowPlacement) -> Self {
        SavedPlacement {
            position: p.position,
            content_size: p.content_size,
            scale: p.scale,
            maximized: p.maximized,
            full_screen: false,
            restore: p.restore,
        }
    }

    pub fn to_placement(self) -> rune::WindowPlacement {
        rune::WindowPlacement {
            position: self.position,
            content_size: self.content_size,
            scale: self.scale,
            maximized: self.maximized,
            full_screen: self.full_screen,
            restore: self.restore,
            ..rune::WindowPlacement::default()
        }
    }
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Sort {
    #[default]
    Name,
    Date,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct ReleaseCheck {
    pub at: f64,
    pub latest: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Settings {
    pub window: Option<SavedPlacement>,
    pub sidebar_hidden: bool,
    pub sidebar_width: f32,
    pub info_shown: bool,
    pub sort: Sort,
    pub hidden: HiddenFolders,
    pub places: BTreeMap<String, Place>,
    pub session: Session,
    /// Folders opened, newest first, for the Open panel.
    pub recent_folders: Vec<String>,
    /// Where the Open panel was last left.
    pub open_last: Option<String>,
    pub release: ReleaseCheck,
    /// Text items' last size and colour, so the next one matches.
    pub text_size: f32,
    pub text_color: [u8; 3],
    pub remember_signature: bool,
}

pub const SIDEBAR_WIDTH: f32 = 250.0;
const MAX_PLACES: usize = 300;

impl Default for Settings {
    fn default() -> Self {
        Settings {
            window: None,
            sidebar_hidden: false,
            sidebar_width: SIDEBAR_WIDTH,
            info_shown: false,
            sort: Sort::Name,
            hidden: HiddenFolders::default(),
            places: BTreeMap::new(),
            session: Session::default(),
            recent_folders: Vec::new(),
            open_last: None,
            release: ReleaseCheck::default(),
            text_size: 12.0,
            text_color: [0x11, 0x11, 0x11],
            remember_signature: true,
        }
    }
}

/// Where settings and saved signatures live: %APPDATA%\Paperview RS on Windows. A headless run
/// and the tests keep nothing, so they never read or change the real ones.
pub fn config_dir() -> Option<PathBuf> {
    if rune::is_headless() || cfg!(test) {
        return None;
    }
    rune::dirs::AppDirs::new(APP_ID).map(|d| d.config().to_path_buf())
}

pub fn signatures_dir() -> Option<PathBuf> {
    config_dir().map(|d| d.join("signatures"))
}

impl Settings {
    pub fn load() -> Settings {
        let Some(dir) = config_dir() else { return Settings::default() };
        std::fs::read(dir.join("settings.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }

    pub fn save(&self) {
        let Some(dir) = config_dir() else { return };
        let _ = std::fs::create_dir_all(&dir);
        let Ok(json) = serde_json::to_vec_pretty(self) else { return };
        let tmp = dir.join("settings.json.tmp");
        if std::fs::write(&tmp, json).is_ok() {
            let _ = std::fs::rename(tmp, dir.join("settings.json"));
        }
    }

    pub fn remember_place(&mut self, path: &str, place: Place) {
        self.places.insert(path.to_string(), place);
        if self.places.len() > MAX_PLACES {
            let mut by_age: Vec<(String, f64)> = self.places.iter().map(|(k, v)| (k.clone(), v.t)).collect();
            by_age.sort_by(|a, b| a.1.total_cmp(&b.1));
            for (k, _) in by_age.into_iter().take(self.places.len() - MAX_PLACES) {
                self.places.remove(&k);
            }
        }
    }
}

pub fn now_ms() -> f64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs_f64() * 1000.0)
        .unwrap_or(0.0)
}

// ---------- saved signatures ----------

/// Saved signatures, initials and stamps: PNG files named by the time they were saved,
/// newest first. At most eight are kept.
pub const MAX_SIGNATURES: usize = 8;

pub fn list_signatures() -> Vec<(String, Vec<u8>)> {
    let Some(dir) = signatures_dir() else { return Vec::new() };
    let mut names: Vec<String> = std::fs::read_dir(&dir)
        .map(|r| r.flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect())
        .unwrap_or_default();
    names.retain(|n| is_signature_name(n));
    names.sort();
    names.reverse();
    names.into_iter().filter_map(|n| std::fs::read(dir.join(&n)).ok().map(|b| (n, b))).collect()
}

fn is_signature_name(n: &str) -> bool {
    n.strip_suffix(".png").is_some_and(|s| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()))
}

pub fn add_signature(png: &[u8]) -> Option<String> {
    let dir = signatures_dir()?;
    std::fs::create_dir_all(&dir).ok()?;
    let id = format!("{}.png", now_ms() as u64);
    std::fs::write(dir.join(&id), png).ok()?;
    for (old, _) in list_signatures().into_iter().skip(MAX_SIGNATURES) {
        let _ = std::fs::remove_file(dir.join(old));
    }
    Some(id)
}

pub fn remove_signature(id: &str) {
    if !is_signature_name(id) {
        return;
    }
    if let Some(dir) = signatures_dir() {
        let _ = std::fs::remove_file(dir.join(id));
    }
}
