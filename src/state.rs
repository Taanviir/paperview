//! Everything the window shows, and the actions that change it. Views only read this; handlers
//! and background work change it.

use std::collections::{HashMap, HashSet};
use std::rc::Rc;
use std::cell::Cell;
use std::sync::Arc;
use std::sync::atomic::AtomicU64;

use rune::{AppHandle, Pixels, TextEdit, Tx};

use crate::doc::image::Rgba;
use crate::doc::{Body, Loaded};
use crate::kinds::{Kind, base_name, dir_name, is_inside, trim_sep};
use crate::settings::{Place, Settings, now_ms};
use crate::tree::{Row, TreeCache};

pub const MIN_ZOOM: f32 = 0.3;
pub const MAX_ZOOM: f32 = 4.0;
/// Space around the pages in the viewer, and between them.
pub const PAGE_GAP: f32 = 24.0;
pub const PAGE_PAD: f32 = 24.0;
pub const PAGE_PAD_BOTTOM: f32 = 40.0;

pub struct OpenDoc {
    pub loaded: Loaded,
    pub rotation: u32,
    pub sheet: usize,
    /// Drawn pages: page index -> (scale drawn at, pixels).
    pub rasters: HashMap<usize, (f32, Pixels)>,
    pub rendering: HashSet<usize>,
    pub image: Option<Pixels>,
}

impl OpenDoc {
    pub fn kind(&self) -> Kind {
        self.loaded.kind
    }
    pub fn path(&self) -> &str {
        &self.loaded.path
    }
    pub fn pages(&self) -> Vec<(f32, f32)> {
        self.loaded.page_sizes()
    }
}

#[derive(Clone)]
pub enum StampKind {
    Image { png: Arc<Rgba>, pixels: Pixels },
    Text { text: String, size: f32, color: [u8; 3] },
}

#[derive(Clone)]
pub struct Stamp {
    pub id: u64,
    pub page: usize,
    pub x: f32,
    pub y: f32,
    /// For pictures, the size shown at 100%; for text, measured when drawn.
    pub w: f32,
    pub h: f32,
    pub kind: StampKind,
}

pub struct SignPad {
    pub strokes: Vec<Vec<[f32; 2]>>,
    /// A loaded picture of a signature, drawn on the pad instead of strokes.
    pub loaded: Option<(Arc<Rgba>, Pixels)>,
    pub saved: Vec<(String, Arc<Rgba>, Pixels)>,
}

/// The Open panel: one box to find any file or folder, on Windows or in WSL.
pub struct OpenPanel {
    /// The WSL distribution typed Linux paths are in.
    pub distro: Option<String>,
    pub input: TextEdit,
    pub places: Option<crate::picker::Places>,
    /// Folders read so far, by path; None while reading, Some(None) if unreadable.
    pub lists: HashMap<String, Option<Option<crate::picker::Found>>>,
    pub homes: HashMap<String, Option<String>>,
    pub choices: Vec<OpenChoice>,
    pub more: usize,
    pub empty: String,
    pub pick: usize,
    pub starting: Option<String>,
}

#[derive(Clone, Copy, PartialEq)]
pub enum OpenIcon {
    Folder,
    Recent,
    Drive,
    File(Option<crate::kinds::Kind>),
}

#[derive(Clone)]
pub struct OpenChoice {
    pub label: String,
    pub place: String,
    pub icon: OpenIcon,
    /// Opened by Enter.
    pub open: Option<String>,
    /// Typed into the box by Tab, a click on a folder, or Enter where there's nothing to open.
    pub into: Option<String>,
    /// A folder shown by Tab, as a path read from disk.
    pub go_to: Option<String>,
    pub distro: Option<String>,
    pub here: bool,
}

pub struct QuickOpen {
    pub input: TextEdit,
    pub items: Vec<(String, bool)>,
    pub pick: usize,
}

pub struct Cards {
    /// The folder shown, relative to the root: "a/b".
    pub key: String,
    pub search: TextEdit,
    pub focus: usize,
    /// The folder card under the pointer, which shows its hide button.
    pub hover: Option<usize>,
}

pub enum Modal {
    Signature(SignPad),
    Open(OpenPanel),
    Quick(QuickOpen),
    Cards(Cards),
    Rename { path: String, input: TextEdit, error: String },
    Hidden,
    Keys,
    /// Unsaved items: what to do once the user agrees to drop them.
    Discard(Box<dyn FnOnce(&mut State, &mut Tx)>),
    /// A link from a document: open it?
    Link(String),
}

pub enum Menu {
    /// `anchor` hangs the menu under an element instead of at a point.
    Folder { name: String, key: String, x: f32, y: f32, anchor: Option<String> },
    File { path: String, x: f32, y: f32 },
}

pub struct Find {
    pub input: TextEdit,
    /// Every match: page (or 0), and its boxes on the page in CSS px.
    pub matches: Vec<FindMatch>,
    pub index: Option<usize>,
}

#[derive(Clone)]
pub struct FindMatch {
    pub page: usize,
    pub boxes: Vec<[f32; 4]>,
    /// For sheets and text: the byte range in the source.
    pub range: Option<(usize, usize)>,
}

#[derive(Default)]
pub struct History {
    pub stack: Vec<String>,
    pub index: usize,
    pub moving: bool,
}

pub struct State {
    pub app: Option<AppHandle<State>>,
    pub settings: Settings,
    pub doc: Option<OpenDoc>,
    pub open_seq: u64,
    pub list_seq: u64,
    pub busy: u32,
    pub empty_msg: String,

    pub root: Option<String>,
    pub files: Arc<Vec<String>>,
    pub collapsed: HashSet<String>,
    pub filter: TextEdit,
    pub times: Arc<HashMap<String, f64>>,
    pub tree: TreeCache,
    pub rows: Vec<Row>,
    pub list_focus: Option<usize>,
    /// The folder row under the pointer, which shows its hide button.
    pub list_hover: Option<usize>,

    pub zoom: f32,
    pub fit: bool,
    /// The viewer's scroll offset and size, written by the scroll view as it moves.
    pub scroll: Rc<Cell<[f32; 4]>>,
    pub pending_scroll: Option<(f32, f32)>,
    pub zoom_settled_at: f64,

    pub stamps: Vec<Stamp>,
    pub next_stamp: u64,
    pub selected: Option<u64>,
    pub editing: Option<(u64, TextEdit)>,

    pub modal: Option<Modal>,
    /// The selected text item's size, as typed in the item bar.
    pub size_edit: TextEdit,
    pub color_open: bool,
    pub dragging_over: bool,
    pub menu: Option<Menu>,
    pub toast: Option<(String, f64)>,
    pub find: Option<Find>,
    pub info: Option<InfoPanel>,
    pub presenting: bool,
    pub page_input: Option<TextEdit>,
    pub history: History,
    pub release: Option<String>,
    pub thumbs: HashMap<String, Option<Pixels>>,
    pub thumbs_wanted: Vec<String>,
    pub thumbs_running: usize,
    pub watch_gen: Arc<AtomicU64>,
    pub now: f64,
}

pub struct InfoPanel {
    pub rows: Vec<(String, String)>,
    pub doc_rows: Vec<(String, String)>,
}

impl State {
    pub fn new(settings: Settings) -> State {
        State {
            app: None,
            settings,
            doc: None,
            open_seq: 0,
            list_seq: 0,
            busy: 0,
            empty_msg: EMPTY_MSG.into(),
            root: None,
            files: Arc::new(Vec::new()),
            collapsed: HashSet::new(),
            filter: TextEdit::new(""),
            times: Arc::new(HashMap::new()),
            tree: TreeCache::default(),
            rows: Vec::new(),
            list_focus: None,
            list_hover: None,
            zoom: 1.0,
            fit: true,
            scroll: Rc::new(Cell::new([0.0; 4])),
            pending_scroll: None,
            zoom_settled_at: 0.0,
            stamps: Vec::new(),
            next_stamp: 1,
            selected: None,
            editing: None,
            modal: None,
            size_edit: TextEdit::new("12"),
            color_open: false,
            dragging_over: false,
            menu: None,
            toast: None,
            find: None,
            info: None,
            presenting: false,
            page_input: None,
            history: History::default(),
            release: None,
            thumbs: HashMap::new(),
            thumbs_wanted: Vec::new(),
            thumbs_running: 0,
            watch_gen: Arc::new(AtomicU64::new(0)),
            now: 0.0,
        }
    }

    pub fn path(&self) -> Option<&str> {
        self.doc.as_ref().map(|d| d.path())
    }

    pub fn kind(&self) -> Option<Kind> {
        self.doc.as_ref().map(|d| d.kind())
    }

    pub fn toast(&mut self, msg: impl Into<String>, tx: &mut Tx) {
        self.toast_for(msg, 2.6, tx);
    }

    pub fn toast_for(&mut self, msg: impl Into<String>, secs: f64, tx: &mut Tx) {
        let until = self.now + secs;
        self.toast = Some((msg.into(), until));
        tx.wake_after(std::time::Duration::from_secs_f64(secs + 0.05));
    }

    /// The folder the list shows: the opened folder, else the open file's own.
    pub fn list_root(&self) -> String {
        match (&self.root, self.path()) {
            (Some(r), _) => trim_sep(r).to_string(),
            (None, Some(p)) => trim_sep(&dir_name(p)).to_string(),
            _ => String::new(),
        }
    }

    pub fn save_session(&mut self) {
        self.remember_place();
        self.settings.session = crate::settings::Session {
            root: self.root.clone(),
            path: self.path().map(String::from),
            collapsed: self.collapsed.iter().cloned().collect(),
        };
        self.settings.save();
    }

    /// Where the open file was left: how far down, and its zoom.
    pub fn remember_place(&mut self) {
        let Some(path) = self.path().map(String::from) else { return };
        let [_, top, _, _] = self.scroll.get();
        let height = self.content_height();
        if height <= 0.0 {
            return;
        }
        self.settings.remember_place(&path, Place { at: top / height, zoom: self.z(), fit: self.fit, t: now_ms() });
    }

    // ---------- pages and zoom ----------

    /// The zoom in effect: a fitted file follows the window.
    pub fn z(&self) -> f32 {
        if self.fit && self.doc.is_some() { self.fit_zoom() } else { self.zoom }
    }

    /// Each page's top-left in the viewer's content, at the current zoom, and the content size.
    pub fn page_layout(&self) -> (Vec<[f32; 4]>, f32, f32) {
        let Some(doc) = &self.doc else { return (Vec::new(), 0.0, 0.0) };
        if !doc.kind().paged() {
            return (Vec::new(), 0.0, 0.0);
        }
        let z = self.z();
        let pages = doc.pages();
        let [_, _, vw, vh] = self.scroll.get();
        let widest = pages.iter().map(|p| p.0).fold(0.0, f32::max) * z;
        let content_w = (widest + 2.0 * PAGE_PAD).max(vw);
        let mut y = PAGE_PAD;
        let total: f32 = pages.iter().map(|p| p.1 * z).sum::<f32>() + PAGE_GAP * (pages.len().saturating_sub(1)) as f32 + PAGE_PAD + PAGE_PAD_BOTTOM;
        // A file shorter than the window sits in its middle instead of at the top.
        if total < vh {
            y += (vh - total) / 2.0;
        }
        let rects = pages
            .iter()
            .map(|&(w, h)| {
                let r = [((content_w - w * z) / 2.0).max(PAGE_PAD), y, w * z, h * z];
                y += h * z + PAGE_GAP;
                r
            })
            .collect();
        (rects, content_w, (y - PAGE_GAP + PAGE_PAD_BOTTOM).max(vh))
    }

    pub fn content_height(&self) -> f32 {
        self.page_layout().2
    }

    /// A single page of paper-like shape fits whole in the window; anything longer fits its
    /// width. Fitting stops at 150% for documents, and never enlarges a picture past its pixels.
    pub fn fit_zoom(&self) -> f32 {
        let Some(doc) = &self.doc else { return 1.0 };
        let [_, _, vw, vh] = self.scroll.get();
        if vw <= 0.0 {
            return 1.0;
        }
        match doc.kind() {
            Kind::Sheet | Kind::Text | Kind::Html => {
                if doc.kind() == Kind::Sheet { 1.0 } else { ((vw - 48.0) / 820.0).clamp(MIN_ZOOM, 1.0) }
            }
            kind => {
                let pages = doc.pages();
                let widest = pages.iter().map(|p| p.0).fold(1.0, f32::max);
                let mut z = (vw - 48.0) / widest;
                if pages.len() == 1 && pages[0].1 <= pages[0].0 * 1.6 {
                    z = z.min((vh - 64.0) / pages[0].1);
                }
                let limit = match (&doc.loaded.body, kind) {
                    (Body::Image(i), _) => i.max_zoom,
                    (_, Kind::Pptx) => 2.0,
                    _ => 1.5,
                };
                z.clamp(MIN_ZOOM, limit.max(MIN_ZOOM))
            }
        }
    }

    /// Zooms to z, keeping the content under (x, y) in the viewer where it was.
    pub fn zoom_to(&mut self, z: f32, at: Option<(f32, f32)>, tx: &mut Tx) {
        let [left, top, vw, _] = self.scroll.get();
        let (x, y) = at.unwrap_or((vw / 2.0, 0.0));
        let old = self.z();
        let (rects, _, _) = self.page_layout();
        let pad_old = rects.first().map(|r| r[1]).unwrap_or(0.0);
        let cx = (left + x) / old;
        let cy = (top + y - pad_old) / old;
        self.zoom = z.clamp(MIN_ZOOM, MAX_ZOOM);
        let (rects, _, _) = self.page_layout();
        let pad_new = rects.first().map(|r| r[1]).unwrap_or(0.0);
        let nl = (cx * self.zoom - x).max(0.0);
        let nt = (cy * self.zoom + pad_new - y).max(0.0);
        self.pending_scroll = Some((nl, nt));
        tx.scroll_to_instant("viewer", nl, nt);
        self.zoom_settled_at = self.now + 0.15;
        tx.wake_after(std::time::Duration::from_millis(160));
    }

    pub fn zoom_by_hand(&mut self, z: f32, at: Option<(f32, f32)>, tx: &mut Tx) {
        self.fit = false;
        self.zoom_to(z, at, tx);
    }

    /// Buttons and keys step by 10%, landing on round numbers.
    pub fn zoom_step(&mut self, step: f32, tx: &mut Tx) {
        let z = ((self.z() + step) * 10.0).round() / 10.0;
        self.zoom_by_hand(z, None, tx);
    }

    pub fn fit(&mut self, tx: &mut Tx) {
        self.fit = true;
        self.zoom = self.fit_zoom();
        self.pending_scroll = Some((0.0, 0.0));
        tx.scroll_to_instant("viewer", 0.0, 0.0);
        self.zoom_settled_at = self.now;
    }

    /// The page in the middle of the window.
    pub fn visible_page(&self) -> usize {
        let [_, top, _, vh] = self.scroll.get();
        let mid = top + vh / 2.0;
        let (rects, _, _) = self.page_layout();
        rects.iter().position(|r| r[1] + r[3] > mid).unwrap_or(rects.len().saturating_sub(1))
    }

    pub fn go_to_page(&mut self, n: usize, tx: &mut Tx) {
        let (rects, _, _) = self.page_layout();
        let Some(r) = rects.get(n) else { return };
        let left = self.scroll.get()[0];
        tx.scroll_to_instant("viewer", left, (r[1] - 12.0).max(0.0));
    }

    /// The whole page, as large as the window allows, in the middle. For presenting.
    pub fn show_whole(&mut self, n: usize, tx: &mut Tx) {
        let Some(doc) = &self.doc else { return };
        let pages = doc.pages();
        let Some(&(w, h)) = pages.get(n) else { return };
        let [_, _, vw, vh] = self.scroll.get();
        self.fit = false;
        self.zoom = ((vw - 32.0) / w).min((vh - 32.0) / h).clamp(MIN_ZOOM, MAX_ZOOM);
        let (rects, _, _) = self.page_layout();
        let r = rects[n];
        let top = (r[1] - (vh - r[3]) / 2.0).max(0.0);
        let left = (r[0] - (vw - r[2]) / 2.0).max(0.0);
        tx.scroll_to_instant("viewer", left, top);
        self.zoom_settled_at = self.now;
    }

    // ---------- stamps ----------

    pub fn add_stamp(&mut self, kind: StampKind, w: f32, h: f32, page: Option<usize>, at: Option<(f32, f32)>) -> u64 {
        let page = page.unwrap_or_else(|| self.visible_page());
        let (rects, _, _) = self.page_layout();
        let (x, y) = at.unwrap_or_else(|| {
            let Some(r) = rects.get(page) else { return (0.0, 0.0) };
            let [_, top, _, vh] = self.scroll.get();
            let vis_top = r[1].max(top);
            let vis_bottom = (r[1] + r[3]).min(top + vh);
            let z = self.z();
            ((r[2] / z / 2.0 - w / 2.0).round(), (((vis_top + vis_bottom) / 2.0 - r[1]) / z - h / 2.0).round())
        });
        let id = self.next_stamp;
        self.next_stamp += 1;
        self.stamps.push(Stamp { id, page, x, y, w, h, kind });
        self.select(Some(id));
        id
    }

    pub fn stamp(&self, id: u64) -> Option<&Stamp> {
        self.stamps.iter().find(|s| s.id == id)
    }

    pub fn stamp_mut(&mut self, id: u64) -> Option<&mut Stamp> {
        self.stamps.iter_mut().find(|s| s.id == id)
    }

    pub fn remove_stamp(&mut self, id: u64) {
        self.stamps.retain(|s| s.id != id);
        if self.selected == Some(id) {
            self.selected = None;
        }
        if self.editing.as_ref().is_some_and(|(e, _)| *e == id) {
            self.editing = None;
        }
    }

    /// Ends editing a text item; an empty one goes.
    pub fn stop_editing(&mut self) {
        let Some((id, edit)) = self.editing.take() else { return };
        let text = edit.text.trim_end_matches('\n').to_string();
        if text.trim().is_empty() {
            self.remove_stamp(id);
        } else if let Some(s) = self.stamp_mut(id)
            && let StampKind::Text { text: t, .. } = &mut s.kind
        {
            *t = text;
        }
    }

    pub fn select(&mut self, id: Option<u64>) {
        if self.editing.as_ref().map(|(e, _)| Some(*e)) != Some(id) {
            self.stop_editing();
        }
        if self.selected != id {
            self.color_open = false;
        }
        self.selected = id;
        if let Some(StampKind::Text { size, .. }) = id.and_then(|i| self.stamp(i)).map(|s| &s.kind) {
            self.size_edit = TextEdit::new(format!("{size}"));
        }
    }

    /// Asks before dropping unsaved items; `then` runs once that's settled.
    pub fn confirm_discard(&mut self, tx: &mut Tx, then: impl FnOnce(&mut State, &mut Tx) + 'static) {
        self.stop_editing();
        if self.stamps.is_empty() {
            then(self, tx);
        } else {
            self.modal = Some(Modal::Discard(Box::new(then)));
        }
    }

    // ---------- the file list ----------

    pub fn rebuild_rows(&mut self) {
        let root = self.list_root();
        let query = if self.root.is_some() { self.filter.text.trim().to_lowercase() } else { String::new() };
        self.tree.update(&self.files, &root, &query, self.settings.sort, &self.times);
        self.rows = self.tree.rows(&self.collapsed, !query.is_empty());
    }

    /// The files before and after the open one, in the order the list shows them (filter
    /// included). Files in folded folders are skipped.
    pub fn neighbours(&self) -> (Option<String>, Option<String>) {
        let Some(path) = self.path() else { return (None, None) };
        let shown: HashSet<&str> = self.rows.iter().filter_map(|r| r.path.as_deref()).collect();
        let order = &self.tree.order;
        let Some(i) = order.iter().position(|p| p == path) else { return (None, None) };
        let prev = order[..i].iter().rev().find(|p| shown.contains(p.as_str())).cloned();
        let next = order[i + 1..].iter().find(|p| shown.contains(p.as_str())).cloned();
        (prev, next)
    }

    /// Unfolds the folders above a file, so opening it shows it in the list.
    pub fn reveal(&mut self, path: &str) {
        let Some(root) = &self.root else { return };
        if !is_inside(path, root) {
            return;
        }
        let rel = &path[trim_sep(root).len() + 1..];
        let parts: Vec<&str> = rel.split(['/', '\\']).collect();
        for n in 1..parts.len() {
            self.collapsed.remove(&parts[..n].join("/"));
        }
    }

    pub fn hidden(&self) -> crate::scan::Hidden {
        crate::scan::Hidden::new(&self.settings.hidden.names, &self.settings.hidden.paths)
    }

    pub fn is_hidden_file(&self, f: &str) -> bool {
        let lower = f.to_lowercase();
        let h = &self.settings.hidden;
        if h.paths.iter().any(|p| lower.starts_with(&format!("{}{}", p.to_lowercase(), crate::kinds::sep_of(p)))) {
            return true;
        }
        let root = self.root.as_deref().map(trim_sep).unwrap_or("");
        if f.len() <= root.len() + 1 {
            return false;
        }
        let rel = &f[root.len() + 1..];
        let dirs: Vec<&str> = rel.split(['/', '\\']).collect();
        dirs[..dirs.len() - 1].iter().any(|d| h.names.iter().any(|n| n.eq_ignore_ascii_case(d)))
    }

    pub fn folder_path(&self, key: &str) -> String {
        let root = self.root.as_deref().map(trim_sep).unwrap_or("");
        let sep = crate::kinds::sep_of(root);
        format!("{root}{sep}{}", key.replace('/', &sep.to_string()))
    }

}

pub const EMPTY_MSG: &str = "Open a document, slides, an image or a folder, or drop one here.";

pub fn page_label(kind: Option<Kind>) -> &'static str {
    if kind == Some(Kind::Pptx) { "Slide" } else { "Page" }
}

pub fn file_title(p: &str) -> String {
    format!("{} — Paperview RS", base_name(p))
}
