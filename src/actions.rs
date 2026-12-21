//! What buttons, keys and background work do: opening files and folders, drawing pages,
//! watching the open file, saving, exporting, printing, finding and getting around.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Duration;

use rune::{FileDialogOptions, Pixels, TextEdit, Tx};

use crate::doc::image::Rgba;
use crate::doc::{self, Body, TextDoc};
use crate::kinds::{Kind, base_name, dir_name, ext_of, is_inside, kind_of, trim_sep, without_ext};
use crate::save::{self, Placed};
use crate::settings::{self, Sort};
use crate::state::*;

fn handle(s: &State) -> Option<rune::AppHandle<State>> {
    s.app.clone()
}

/// Runs `work` off the UI thread, then `done` back on it with the result.
fn background<T: Send + 'static>(
    s: &mut State,
    name: &'static str,
    work: impl FnOnce() -> T + Send + 'static,
    done: impl FnOnce(&mut State, T, &mut Tx) + Send + 'static,
) {
    s.busy += 1;
    let Some(app) = handle(s) else {
        // Only a bare test runtime has no handle; it drives state directly.
        s.busy -= 1;
        drop((work, done));
        return;
    };
    let spawned = rune::task::spawn(name, move || {
        let r = work();
        app.update(move |s: &mut State, tx: &mut Tx| {
            s.busy = s.busy.saturating_sub(1);
            done(s, r, tx);
        });
    });
    if spawned.is_err() {
        s.busy = s.busy.saturating_sub(1);
    }
}

// ---------- opening files ----------

pub fn open_any(s: &mut State, p: String, tx: &mut Tx) {
    if kind_of(&p).is_some() && !std::path::Path::new(&p).is_dir() {
        open_path(s, p, false, tx);
    } else {
        open_folder(s, p, tx);
    }
}

pub fn open_path(s: &mut State, path: String, reload: bool, tx: &mut Tx) {
    if reload {
        start_open(s, path, true, tx);
    } else {
        s.confirm_discard(tx, move |s, tx| start_open(s, path, false, tx));
    }
}

fn start_open(s: &mut State, path: String, reload: bool, tx: &mut Tx) {
    let Some(kind) = kind_of(&path) else {
        s.toast_for("Paperview opens documents, PDFs, slides, spreadsheets, images and text files.", 4.0, tx);
        return;
    };
    // A turn belongs to the file it was made on.
    let rotation = if s.path() == Some(path.as_str()) { s.doc.as_ref().map(|d| d.rotation).unwrap_or(0) } else { 0 };
    s.open_seq += 1;
    let seq = s.open_seq;
    let p = path.clone();
    background(
        s,
        "paperview open",
        move || {
            let bytes = std::fs::read(&p).map_err(|e| (true, e.to_string()))?;
            doc::load(&p, bytes, rotation).map_err(|e| (false, e))
        },
        move |s, result, tx| {
            if seq != s.open_seq {
                return;
            }
            match result {
                Ok(loaded) => finish_open(s, loaded, rotation, reload, tx),
                Err((true, e)) => {
                    if reload && e.to_lowercase().contains("no such file") || reload && e.contains("cannot find") {
                        s.toast_for("This file was moved or deleted.", 5.0, tx);
                    } else {
                        s.toast_for(format!("Could not read the file: {e}"), 4.0, tx);
                    }
                }
                Err((false, _)) => s.toast_for(kind.open_failed(), 5.0, tx),
            }
        },
    );
}

fn finish_open(s: &mut State, loaded: doc::Loaded, rotation: u32, reload: bool, tx: &mut Tx) {
    let path = loaded.path.clone();
    if !reload {
        s.remember_place();
    }
    let keep = (s.z(), s.fit, s.scroll.get());
    let image = match &loaded.body {
        Body::Image(i) => Some(Pixels::from_rgba(i.full.w, i.full.h, i.full.data.clone())),
        _ => None,
    };
    s.doc = Some(OpenDoc {
        loaded,
        rotation,
        sheet: 0,
        rasters: HashMap::new(),
        rendering: HashSet::new(),
        image,
    });
    s.stamps.clear();
    s.selected = None;
    s.editing = None;
    tx.set_title(file_title(&path));
    if reload {
        s.fit = keep.1;
        s.zoom = if keep.1 { s.fit_zoom() } else { keep.0 };
        s.pending_scroll = Some((keep.2[0], keep.2[1]));
        tx.scroll_to_instant("viewer", keep.2[0], keep.2[1]);
    } else if let Some(p) = s.settings.places.get(&path).cloned() {
        s.fit = p.fit;
        s.zoom = if p.fit { s.fit_zoom() } else { p.zoom.clamp(MIN_ZOOM, MAX_ZOOM) };
        let top = p.at * s.content_height();
        s.pending_scroll = Some((0.0, top));
        tx.scroll_to_instant("viewer", 0.0, top);
    } else {
        s.fit(tx);
    }
    s.zoom_settled_at = s.now;
    watch(s, &path);
    if !reload {
        s.reveal(&path);
        remember_visit(s, &path);
        remember_folder(s, &dir_name(&path));
        s.list_focus = None;
        // Only for a newly opened file: any other redraw leaves the list where it was put.
        if let Some(r) = s.rows.iter().find(|r| r.path.as_deref() == Some(path.as_str())) {
            tx.scroll_into_view_in("doc-list", r.key.clone());
        }
    }
    refresh_list(s, tx);
    update_info(s);
    if s.presenting {
        s.show_whole(0, tx);
    }
    if s.find.is_some() {
        run_find(s, tx);
    }
    tx.request_poll();
}

/// Reloads the open file within a second or two of another program saving it, keeping the
/// zoom and place. With unsaved items on it, it only says so.
fn watch(s: &mut State, path: &str) {
    let generation = s.watch_gen.fetch_add(1, Ordering::SeqCst) + 1;
    let gen_cell = s.watch_gen.clone();
    let Some(app) = handle(s) else { return };
    let path = path.to_string();
    let _ = std::thread::Builder::new().name("paperview watch".into()).spawn(move || {
        let stat = |p: &str| std::fs::metadata(p).ok().map(|m| (m.modified().ok(), m.len()));
        let mut last = stat(&path);
        loop {
            std::thread::sleep(Duration::from_secs(1));
            if gen_cell.load(Ordering::SeqCst) != generation {
                return;
            }
            let now = stat(&path);
            if now != last {
                // Editors often write a file in steps; wait for them to finish.
                std::thread::sleep(Duration::from_millis(400));
                let settled = stat(&path);
                last = settled;
                let gone = settled.is_none();
                let p = path.clone();
                app.update(move |s: &mut State, tx: &mut Tx| on_file_changed(s, p, gone, tx));
            }
        }
    });
}

fn on_file_changed(s: &mut State, path: String, gone: bool, tx: &mut Tx) {
    if s.path() != Some(path.as_str()) {
        return;
    }
    if gone {
        s.toast_for("This file was moved or deleted.", 5.0, tx);
    } else if !s.stamps.is_empty() {
        s.toast_for("This file changed on disk. Save your items, then press F5 to see the new version.", 7.0, tx);
    } else {
        open_path(s, path, true, tx);
    }
}

pub fn close_file(s: &mut State, tx: &mut Tx) {
    if s.doc.is_none() {
        return;
    }
    s.confirm_discard(tx, |s, tx| {
        s.remember_place();
        s.open_seq += 1;
        s.watch_gen.fetch_add(1, Ordering::SeqCst);
        s.doc = None;
        s.stamps.clear();
        s.selected = None;
        s.editing = None;
        s.find = None;
        s.page_input = None;
        tx.set_title("Paperview RS");
        s.empty_msg = if s.root.is_some() && !s.files.is_empty() { "Pick a file from the list on the left.".into() } else { EMPTY_MSG.into() };
        s.rebuild_rows();
        update_info(s);
    });
}

/// F5: read the open file and the folder again.
pub fn reread(s: &mut State, tx: &mut Tx) {
    if let Some(p) = s.path().map(String::from) {
        open_path(s, p, true, tx);
    }
    let dir = s.list_root();
    if !dir.is_empty() {
        let deep = s.root.is_some();
        load_files(s, dir, deep, tx, |s, ok, tx| {
            if ok {
                s.toast_for("Read again.", 1.5, tx);
            }
        });
    }
}

// ---------- folders ----------

/// Lists dir (deep under an opened folder), then `then` with whether it was a folder.
pub fn load_files(s: &mut State, dir: String, deep: bool, tx: &mut Tx, then: impl FnOnce(&mut State, bool, &mut Tx) + Send + 'static) {
    let _ = tx;
    s.list_seq += 1;
    let seq = s.list_seq;
    let hidden = s.hidden();
    let by_date = s.settings.sort == Sort::Date;
    background(
        s,
        "paperview list",
        move || {
            let listing = crate::scan::list_docs(&dir, deep, &hidden)?;
            let times = by_date.then(|| file_times(&listing.files));
            Some((listing, times))
        },
        move |s, r, tx| {
            if seq != s.list_seq {
                return;
            }
            let Some((listing, times)) = r else { return then(s, false, tx) };
            s.files = Arc::new(listing.files);
            if let Some(t) = times {
                s.times = Arc::new(t);
            }
            if listing.truncated {
                s.toast_for("This folder is very large; only part of it is listed.", 5.0, tx);
            }
            s.rebuild_rows();
            then(s, true, tx);
        },
    );
}

fn file_times(files: &[String]) -> HashMap<String, f64> {
    files.iter().filter_map(|f| crate::scan::modified_ms(f).map(|t| (f.clone(), t))).collect()
}

pub fn open_folder(s: &mut State, dir: String, tx: &mut Tx) {
    let d = dir.clone();
    load_files(s, dir, true, tx, move |s, ok, tx| {
        if !ok {
            s.toast(format!("That folder could not be read."), tx);
            return;
        }
        remember_folder(s, &d);
        s.root = Some(d);
        s.settings.sidebar_hidden = false;
        s.collapsed.clear();
        s.filter = TextEdit::new("");
        s.rebuild_rows();
        if s.doc.is_none() {
            s.empty_msg = if s.files.is_empty() {
                "There are no documents or images in this folder or its subfolders.".into()
            } else {
                "Pick a file from the list on the left.".into()
            };
        }
        s.save_session();
    });
}

/// After opening a file: the list shows its folder, unless it's inside the opened folder.
pub fn refresh_list(s: &mut State, tx: &mut Tx) {
    if let (Some(root), Some(path)) = (&s.root, s.path())
        && !is_inside(path, root)
    {
        s.root = None;
    }
    let Some(path) = s.path().map(String::from) else { return s.rebuild_rows() };
    if s.root.is_none() {
        load_files(s, dir_name(&path), false, tx, |_, _, _| {});
    } else if !s.files.contains(&path) {
        let root = s.root.clone().unwrap_or_default();
        load_files(s, root, true, tx, |_, _, _| {});
    } else {
        s.rebuild_rows();
    }
}

pub fn set_sort(s: &mut State, sort: Sort, tx: &mut Tx) {
    s.settings.sort = sort;
    s.settings.save();
    if sort == Sort::Date {
        let files = s.files.clone();
        background(s, "paperview times", move || file_times(&files), |s, t, _| {
            s.times = Arc::new(t);
            s.rebuild_rows();
        });
    }
    s.rebuild_rows();
    let _ = tx;
}

/// Folds every folder, nested ones too, as VS Code's Collapse Folders does.
pub fn fold_all(s: &mut State) {
    fn walk(node: &crate::tree::Node, prefix: &str, out: &mut Vec<String>) {
        for (name, child) in &node.dirs {
            let key = if prefix.is_empty() { name.clone() } else { format!("{prefix}/{name}") };
            walk(child, &key, out);
            out.push(key);
        }
    }
    let mut keys = Vec::new();
    walk(&s.tree.top, "", &mut keys);
    s.collapsed.extend(keys);
    s.rebuild_rows();
}

pub fn toggle_folder(s: &mut State, key: &str) {
    if !s.collapsed.remove(key) {
        s.collapsed.insert(key.to_string());
    }
    s.rebuild_rows();
}

pub fn step_file(s: &mut State, delta: i32, tx: &mut Tx) {
    let (prev, next) = s.neighbours();
    if let Some(t) = if delta < 0 { prev } else { next } {
        open_path(s, t, false, tx);
    }
}

pub fn hide_folder(s: &mut State, by_name: bool, name: &str, key: &str, tx: &mut Tx) {
    let h = &mut s.settings.hidden;
    if by_name {
        if !h.names.iter().any(|n| n.eq_ignore_ascii_case(name)) {
            h.names.push(name.to_string());
        }
    } else {
        let p = s.folder_path(key);
        let h = &mut s.settings.hidden;
        h.paths.push(p);
    }
    s.settings.save();
    let keep: Vec<String> = s.files.iter().filter(|f| !s.is_hidden_file(f)).cloned().collect();
    s.files = Arc::new(keep);
    s.rebuild_rows();
    if let Some(p) = s.path().map(String::from)
        && s.root.is_some()
        && s.is_hidden_file(&p)
    {
        close_file(s, tx);
    }
    s.toast(if by_name { format!("Folders named \"{name}\" are hidden.") } else { format!("\"{name}\" is hidden.") }, tx);
}

pub fn show_hidden_again(s: &mut State, by_name: bool, value: &str, tx: &mut Tx) {
    if by_name {
        s.settings.hidden.names.retain(|n| n != value);
    } else {
        s.settings.hidden.paths.retain(|n| n != value);
    }
    s.settings.save();
    if let Some(root) = s.root.clone() {
        load_files(s, root, true, tx, |_, _, _| {});
    }
}

// ---------- dialogs: open ----------

pub fn open_dialog(s: &mut State, tx: &mut Tx) {
    let _ = s;
    let mut options = FileDialogOptions { title: "Open".into(), ..FileDialogOptions::default() };
    options = options.filter("Files Paperview opens", &crate::kinds::all_exts());
    for k in crate::kinds::ALL {
        options = options.filter(k.label(), k.exts());
    }
    tx.open_file(options, |s: &mut State, r, tx: &mut Tx| {
        if let Ok(Some(p)) = r {
            open_path(s, p.to_string_lossy().to_string(), false, tx);
        }
    });
}

pub fn open_folder_dialog(s: &mut State, tx: &mut Tx) {
    let _ = s;
    tx.open_folder(FileDialogOptions { title: "Open folder".into(), ..FileDialogOptions::default() }, |s: &mut State, r, tx: &mut Tx| {
        if let Ok(Some(p)) = r {
            open_folder(s, p.to_string_lossy().to_string(), tx);
        }
    });
}

// ---------- drawing pages ----------

/// Pages in or near view that need drawing (or drawing sharper after a zoom in), started on
/// workers. Called each frame; does nothing once everything in view is drawn.
pub fn schedule_renders(s: &mut State, screen_scale: f32) -> bool {
    let Some(doc) = &s.doc else { return false };
    let Body::Pdf(paged) = &doc.loaded.body else { return false };
    if s.now < s.zoom_settled_at {
        return false;
    }
    let [_, top, _, vh] = s.scroll.get();
    let (rects, _, _) = s.page_layout();
    let want = (screen_scale * s.z().max(1.0)).min(4.0);
    let margin = 1200.0;
    let mut start = Vec::new();
    for (i, r) in rects.iter().enumerate() {
        if r[1] + r[3] < top - margin || r[1] > top + vh + margin {
            continue;
        }
        if doc.rendering.contains(&i) {
            continue;
        }
        let have = doc.rasters.get(&i).map(|(sc, _)| *sc).unwrap_or(0.0);
        if have >= want - 0.01 {
            continue;
        }
        start.push(i);
    }
    if start.is_empty() {
        return false;
    }
    let pdf = paged.doc.clone();
    let path = doc.path().to_string();
    let seq = s.open_seq;
    for i in start {
        if let Some(d) = s.doc.as_mut() {
            d.rendering.insert(i);
        }
        let pdf = pdf.clone();
        let p = path.clone();
        background(
            s,
            "paperview draw page",
            move || pdf.render(i, want),
            move |s, r, _| {
                if s.open_seq != seq {
                    return;
                }
                let Some(d) = s.doc.as_mut().filter(|d| d.path() == p) else { return };
                d.rendering.remove(&i);
                if let Some((w, h, rgba)) = r {
                    d.rasters.insert(i, (want, Pixels::from_rgba(w, h, rgba)));
                }
            },
        );
    }
    true
}

// ---------- items ----------

pub fn add_text(s: &mut State, tx: &mut Tx) {
    let size = s.settings.text_size;
    let color = s.settings.text_color;
    let id = s.add_stamp(StampKind::Text { text: "Text".into(), size, color }, 120.0, size * 1.6, None, None);
    let mut edit = TextEdit::new("Text");
    edit.set_selection(0, 4);
    s.editing = Some((id, edit));
    tx.focus_when_shown(format!("stamp-edit-{id}"), false);
}

/// Today's date as a text item, written out so it reads the same everywhere.
pub fn add_date(s: &mut State) {
    let size = s.settings.text_size;
    let color = s.settings.text_color;
    let text = crate::util::today_long();
    let w = text.chars().count() as f32 * size * 0.6;
    s.add_stamp(StampKind::Text { text, size, color }, w, size * 1.6, None, None);
}

/// Places a signature picture at its own shape, 180px wide.
pub fn place_signature(s: &mut State, png: Arc<Rgba>) {
    let w = 180.0;
    let h = (w * png.h as f32 / png.w.max(1) as f32).round();
    let pixels = Pixels::from_rgba(png.w, png.h, png.data.clone());
    s.add_stamp(StampKind::Image { png, pixels }, w, h, None, None);
}

/// The selected item, copied to the same spot on every other page: initials on each page of
/// a contract. On a smaller page it's kept inside the edge.
pub fn copy_to_every_page(s: &mut State, tx: &mut Tx) {
    s.stop_editing();
    let Some(src) = s.selected.and_then(|id| s.stamp(id)).cloned() else { return };
    let pages = s.doc.as_ref().map(|d| d.pages()).unwrap_or_default();
    let mut n = 0;
    for (i, &(pw, ph)) in pages.iter().enumerate() {
        if i == src.page {
            continue;
        }
        let at = ((src.x).min(pw - src.w).max(0.0), (src.y).min(ph - src.h).max(0.0));
        s.add_stamp(src.kind.clone(), src.w, src.h, Some(i), Some(at));
        n += 1;
    }
    s.selected = Some(src.id);
    s.toast(if n == 1 { "Copied to 1 more page.".to_string() } else { format!("Copied to {n} more pages.") }, tx);
}

// ---------- saving ----------

/// Each item as a picture: a signature as it is, text drawn at 4x so it stays sharp printed.
fn item_pictures(s: &State) -> Vec<(usize, f32, f32, f32, f32, Rgba)> {
    s.stamps
        .iter()
        .map(|st| {
            let img = match &st.kind {
                StampKind::Image { png, .. } => Rgba { w: png.w, h: png.h, data: png.data.clone() },
                StampKind::Text { text, size, color } => crate::textpng::render(text, *size, *color, st.w, st.h, 4.0),
            };
            (st.page, st.x, st.y, st.w, st.h, img)
        })
        .collect()
}

pub fn save(s: &mut State, tx: &mut Tx) {
    s.stop_editing();
    let Some(kind) = s.kind() else { return };
    match kind {
        Kind::Docx | Kind::Pdf | Kind::Image => {
            if s.stamps.is_empty() {
                return s.toast("Nothing to save yet. Add a signature or text first.", tx);
            }
            let path = s.path().unwrap_or_default().to_string();
            let ext = match kind {
                Kind::Docx => "docx".to_string(),
                Kind::Pdf => "pdf".to_string(),
                _ => {
                    let e = ext_of(&path);
                    if ["jpg", "jpeg", "webp"].contains(&e.as_str()) { e } else { "png".into() }
                }
            };
            let name = format!("{} (signed).{ext}", base_name(without_ext(&path)));
            ask_save(s, name, &ext, tx, move |s, target, tx| write_signed(s, target, tx));
        }
        Kind::Pptx => s.toast("Presentations can be saved with Export PDF.", tx),
        _ => {
            if s.doc.is_some() {
                s.toast("Spreadsheets, text files and web pages are for reading only.", tx)
            }
        }
    }
}

fn ask_save(s: &mut State, name: String, ext: &str, tx: &mut Tx, then: impl FnOnce(&mut State, String, &mut Tx) + 'static) {
    let dir = s.path().map(dir_name);
    let options = FileDialogOptions {
        title: "Save".into(),
        file_name: Some(name),
        directory: dir.map(std::path::PathBuf::from),
        ..FileDialogOptions::default()
    }
    .filter(&ext.to_uppercase(), &[ext]);
    tx.save_file(options, move |s: &mut State, r, tx: &mut Tx| {
        if let Ok(Some(p)) = r {
            then(s, p.to_string_lossy().to_string(), tx);
        }
    });
}

fn write_signed(s: &mut State, target: String, tx: &mut Tx) {
    let Some(doc) = &s.doc else { return };
    let items = item_pictures(s);
    let kind = doc.kind();
    let result: Result<Vec<u8>, String> = match &doc.loaded.body {
        Body::Pdf(paged) if kind == Kind::Pdf => {
            let placed: Vec<Placed> = items.into_iter().map(|(page, x, y, w, h, png)| Placed { page, x, y, w, h, png }).collect();
            save::stamp_pdf(&paged.doc, &placed).map_err(|e| match e {
                save::PdfSaveError::Locked => "This PDF is locked against changes. Use Export PDF to save a copy with your items.".into(),
                save::PdfSaveError::Other(m) => format!("Saving failed: {m}"),
            })
        }
        Body::Pdf(paged) if kind == Kind::Docx => {
            let Some((info, places)) = &paged.docx else { return };
            let mut stamps = Vec::new();
            let mut failed = false;
            for (page, x, y, w, h, png) in items {
                match doc::docx::anchor_for(info, places, page, x, y, w) {
                    Some(a) => stamps.push(doc::docx::Stamp { para: a.para, x: a.x, y: a.y, w, h, png: crate::doc::image::png(&png) }),
                    None => failed = true,
                }
            }
            if failed {
                Err("Could not find a paragraph to attach an item to on one of the pages.".into())
            } else {
                doc::docx::stamp(&doc.loaded.bytes, &stamps).map_err(|e| format!("Saving failed: {e}"))
            }
        }
        Body::Image(img) => {
            // Drawn at the picture's full pixels. A drawing (SVG) has none of its own, so it's
            // saved at twice the size shown.
            let mut base = Rgba { w: img.full.w, h: img.full.h, data: img.full.data.clone() };
            let k = base.w as f32 / img.w;
            for (_, x, y, w, h, png) in &items {
                crate::doc::image::draw_over(&mut base, png, x * k, y * k, w * k, h * k);
            }
            let ext = ext_of(&target);
            crate::doc::image::encode(&base, &ext).map_err(|e| format!("Saving failed: {e}"))
        }
        _ => return,
    };
    match result.and_then(|bytes| save::write_file(&target, &bytes).map_err(|e| format!("Saving failed: {e}"))) {
        Ok(()) => {
            s.stamps.clear();
            s.selected = None;
            let name = base_name(&target).to_string();
            open_path(s, target, false, tx);
            s.toast(format!("Saved {name}"), tx);
        }
        Err(e) => s.toast_for(e, 6.0, tx),
    }
}

/// The pages with their items, drawn one at a time, for Export PDF and printing. Drawn on
/// demand: a long PDF held all at once at 2x takes gigabytes.
struct PagePictures {
    sizes: Vec<(f32, f32)>,
    pdf: Option<Arc<crate::doc::pdf::PdfDoc>>,
    image: Option<Rgba>,
    items: Vec<(usize, f32, f32, f32, f32, Rgba)>,
}

impl PagePictures {
    fn new(s: &State) -> PagePictures {
        let Some(doc) = &s.doc else { return PagePictures { sizes: Vec::new(), pdf: None, image: None, items: Vec::new() } };
        let (pdf, image) = match &doc.loaded.body {
            Body::Pdf(p) => (Some(p.doc.clone()), None),
            Body::Image(img) => {
                let (w, h) = doc.pages().first().copied().unwrap_or((img.w, img.h));
                (None, Some(crate::doc::image::resize(&img.full, (w * 2.0) as u32, (h * 2.0) as u32)))
            }
            _ => (None, None),
        };
        PagePictures { sizes: doc.pages(), pdf, image, items: item_pictures(s) }
    }

    fn page(&self, i: usize) -> Option<(f32, f32, Rgba)> {
        let (w, h) = *self.sizes.get(i)?;
        let mut base = match (&self.pdf, &self.image) {
            (Some(pdf), _) => pdf.render(i, 2.0).map(|(pw, ph, data)| Rgba { w: pw, h: ph, data })?,
            (None, Some(img)) if i == 0 => Rgba { w: img.w, h: img.h, data: img.data.clone() },
            _ => return None,
        };
        let k = base.w as f32 / w;
        for (page, x, y, iw, ih, png) in &self.items {
            if *page == i {
                crate::doc::image::draw_over(&mut base, png, x * k, y * k, iw * k, ih * k);
            }
        }
        Some((w, h, base))
    }
}

pub fn export_pdf(s: &mut State, tx: &mut Tx) {
    s.stop_editing();
    let Some(kind) = s.kind().filter(|k| k.can_print()) else { return };
    let path = s.path().unwrap_or_default().to_string();
    let name = format!("{}{}", base_name(without_ext(&path)), if kind == Kind::Pdf { " (copy).pdf" } else { ".pdf" });
    ask_save(s, name, "pdf", tx, |s, target, _tx| {
        let pages = PagePictures::new(s);
        let t = target.clone();
        background(
            s,
            "paperview export",
            move || save::pages_to_pdf((0..pages.sizes.len()).filter_map(|i| pages.page(i))).and_then(|b| save::write_file(&t, &b)),
            move |s, r, tx| match r {
                Ok(()) => s.toast(format!("Exported {}", base_name(&target)), tx),
                Err(e) => s.toast_for(format!("PDF export failed: {e}"), 5.0, tx),
            },
        );
    });
}

/// Prints through the system's print dialog, laid out as Export PDF lays out pages.
pub fn print(s: &mut State, tx: &mut Tx) {
    s.stop_editing();
    if !s.kind().is_some_and(|k| k.can_print()) {
        return s.toast("This kind of file can't be printed from Paperview.", tx);
    }
    let pictures = PagePictures::new(s);
    let pages: Vec<Pixels> = (0..pictures.sizes.len()).filter_map(|i| pictures.page(i)).map(|(_, _, img)| Pixels::from_rgba(img.w, img.h, img.data)).collect();
    let name = s.path().map(base_name).unwrap_or("Paperview").to_string();
    let job = rune::print::PrintJob::pages(pages).options(rune::print::PrintOptions::new().job_name(name));
    if let Err(e) = job.print() {
        s.toast_for(format!("Printing failed: {e:?}"), 5.0, tx);
    }
}

// ---------- turning ----------

pub fn rotate(s: &mut State, delta: i32, tx: &mut Tx) {
    let Some(doc) = &s.doc else { return };
    if !matches!(doc.kind(), Kind::Image | Kind::Pdf) {
        return s.toast("Pictures and PDFs can be turned.", tx);
    }
    if !s.stamps.is_empty() {
        return s.toast_for("Save or remove the items on this file first.", 4.0, tx);
    }
    let r = (doc.rotation as i32 + delta).rem_euclid(360) as u32;
    let path = doc.path().to_string();
    if let Some(d) = s.doc.as_mut() {
        d.rotation = r;
    }
    s.fit = true;
    start_open(s, path, true, tx);
}

// ---------- back and forward ----------

fn remember_visit(s: &mut State, path: &str) {
    let h = &mut s.history;
    if h.moving {
        return;
    }
    if h.stack.get(h.index).map(String::as_str) == Some(path) {
        return;
    }
    if !h.stack.is_empty() {
        h.stack.truncate(h.index + 1);
    }
    h.stack.push(path.to_string());
    if h.stack.len() > 100 {
        h.stack.remove(0);
    }
    h.index = h.stack.len() - 1;
}

/// A file that's gone is dropped from the list, and the step goes on past it.
pub fn go_history(s: &mut State, delta: i32, tx: &mut Tx) {
    let path = loop {
        let to = s.history.index as i64 + delta as i64;
        if to < 0 {
            return;
        }
        let Some(path) = s.history.stack.get(to as usize).cloned() else { return };
        if std::path::Path::new(&path).exists() {
            break path;
        }
        s.history.stack.remove(to as usize);
        if delta < 0 {
            s.history.index -= 1;
        }
    };
    let to = s.history.index as i64 + delta as i64;
    s.history.moving = true;
    s.history.index = to as usize;
    open_path(s, path, false, tx);
    s.history.moving = false;
}

// ---------- quick open ----------

/// How well typed letters match a path, in order but not necessarily together, as VS Code's
/// Ctrl+P: letters in the file name, at word starts and in a row score higher.
pub fn fuzzy_score(query: &str, rel: &str) -> Option<f32> {
    let name_at = rel.len() - base_name(rel).len();
    let bytes: Vec<char> = rel.chars().collect();
    let mut score = 0.0f32;
    let mut at = 0usize;
    let mut run = 0.0f32;
    for ch in query.chars() {
        let i = (at..bytes.len()).find(|&i| bytes[i] == ch)?;
        run = if i == at { run + 1.0 } else { 0.0 };
        let word_start = i == 0 || matches!(bytes[i - 1], '\\' | '/' | ' ' | '.' | '_' | '-');
        let in_name = rel.char_indices().nth(i).map(|(b, _)| b >= name_at).unwrap_or(false);
        score += 1.0 + run * 2.0 + if in_name { 3.0 } else { 0.0 } + if word_start { 4.0 } else { 0.0 };
        at = i + 1;
    }
    Some(score - rel.len() as f32 / 100.0)
}

pub fn fill_quick(s: &mut State) {
    let root = s.list_root();
    let Some(Modal::Quick(q)) = &mut s.modal else { return };
    let typed: String = q.input.text.trim().to_lowercase().split_whitespace().collect();
    if typed.is_empty() {
        let current = s.doc.as_ref().map(|d| d.path().to_string());
        let mut seen = HashSet::new();
        q.items = s
            .history
            .stack
            .iter()
            .rev()
            .filter(|p| Some(p.as_str()) != current.as_deref() && seen.insert(p.as_str()))
            .take(12)
            .map(|p| (p.clone(), true))
            .collect();
    } else {
        let mut scored: Vec<(f32, &String)> = s
            .files
            .iter()
            .filter_map(|p| {
                let rel = if p.len() > root.len() { p[root.len() + 1..].to_lowercase() } else { p.to_lowercase() };
                fuzzy_score(&typed, &rel).map(|sc| (sc, p))
            })
            .collect();
        scored.sort_by(|a, b| b.0.total_cmp(&a.0));
        q.items = scored.into_iter().take(60).map(|(_, p)| (p.clone(), false)).collect();
    }
    q.pick = 0;
}

pub fn open_quick(s: &mut State, tx: &mut Tx) {
    if s.files.is_empty() && s.history.stack.is_empty() {
        return s.toast("Open a folder first.", tx);
    }
    s.modal = Some(Modal::Quick(QuickOpen { input: TextEdit::new(""), items: Vec::new(), pick: 0 }));
    fill_quick(s);
    tx.focus_when_shown("quick-input", false);
}

// ---------- find ----------

pub fn open_find(s: &mut State, tx: &mut Tx) {
    if s.doc.is_none() {
        return;
    }
    if s.find.is_none() {
        s.find = Some(Find { input: TextEdit::new(""), matches: Vec::new(), index: None });
    }
    if let Some(f) = s.find.as_mut() {
        let n = f.input.text.len();
        f.input.set_selection(0, n);
    }
    tx.focus_when_shown("find-input", false);
}

/// The byte ranges of `text` matching `query` (already lower case), case ignored. Not
/// to_lowercase on the whole text: some letters get longer in lower case (İ), which would shift
/// every match after them.
fn find_folded<'a>(text: &'a str, query: &'a str) -> impl Iterator<Item = (usize, usize)> + 'a {
    let mut folded = String::with_capacity(text.len());
    let mut back = Vec::with_capacity(text.len() + 1);
    for (i, c) in text.char_indices() {
        for l in c.to_lowercase() {
            for _ in 0..l.len_utf8() {
                back.push(i);
            }
            folded.push(l);
        }
    }
    back.push(text.len());
    let mut start = 0;
    std::iter::from_fn(move || {
        if query.is_empty() {
            return None;
        }
        let at = start + folded[start..].find(query)?;
        let end = at + query.len();
        start = end;
        let from = back[at];
        // The end is where the source char of the last folded byte ends.
        let last = back[end - 1];
        let to = last + text[last..].chars().next().map_or(0, char::len_utf8);
        Some((from, to))
    })
}

/// Every match, case ignored. PDF pages (Word and slides too) search their drawn text, so a
/// word split across runs still matches; sheets and text search their source.
pub fn run_find(s: &mut State, tx: &mut Tx) {
    let Some(f) = &s.find else { return };
    let query = f.input.text.to_lowercase();
    let mut matches = Vec::new();
    if let (Some(doc), false) = (&s.doc, query.is_empty()) {
        match &doc.loaded.body {
            Body::Pdf(p) => {
                'pages: for (pi, page) in p.text.iter().enumerate() {
                    for line in &page.lines {
                        let chars: Vec<char> = line.text.chars().collect();
                        let starts: Vec<usize> = chars.iter().scan(0, |at, c| { let i = *at; *at += c.len_utf8(); Some(i) }).collect();
                        for (b, e) in find_folded(&line.text, &query) {
                            let c0 = starts.partition_point(|&x| x < b);
                            let c1 = starts.partition_point(|&x| x < e);
                            let boxes = line.boxes.get(c0..c1.min(line.boxes.len())).unwrap_or(&[]).to_vec();
                            matches.push(FindMatch { page: pi, boxes, range: None });
                            if matches.len() >= 5000 {
                                break 'pages;
                            }
                        }
                    }
                }
            }
            Body::Text(t) => {
                let src = match t {
                    TextDoc::Plain(x) | TextDoc::Markdown(x) => x,
                };
                for (b, e) in find_folded(src, &query).take(5000) {
                    matches.push(FindMatch { page: 0, boxes: Vec::new(), range: Some((b, e)) });
                }
            }
            Body::Sheet(wb) => {
                if let Some(sheet) = wb.sheets.get(doc.sheet) {
                    for (r, row) in sheet.rows.iter().enumerate() {
                        for (c, cell) in row.iter().enumerate() {
                            if cell.as_ref().is_some_and(|x| x.text.to_lowercase().contains(&query)) {
                                matches.push(FindMatch { page: r, boxes: Vec::new(), range: Some((c, c)) });
                            }
                        }
                    }
                }
            }
            Body::Image(_) => {}
        }
    }
    // Start at the first match on or below what's in view.
    let [_, top, _, _] = s.scroll.get();
    let (rects, _, _) = s.page_layout();
    let z = s.z();
    let first = matches.iter().position(|m| {
        rects.get(m.page).map(|r| r[1] + m.boxes.first().map(|b| b[1] * z).unwrap_or(0.0) >= top).unwrap_or(true)
    });
    if let Some(f) = s.find.as_mut() {
        f.index = if matches.is_empty() { None } else { Some(first.unwrap_or(0)) };
        f.matches = matches;
    }
    show_match(s, tx);
}

pub fn step_find(s: &mut State, delta: i32, tx: &mut Tx) {
    let Some(f) = s.find.as_mut() else { return };
    let n = f.matches.len();
    if n == 0 {
        return;
    }
    f.index = Some(((f.index.unwrap_or(0) as i64 + delta as i64).rem_euclid(n as i64)) as usize);
    show_match(s, tx);
}

fn show_match(s: &mut State, tx: &mut Tx) {
    let Some(m) = s.find.as_ref().and_then(|f| f.index.and_then(|i| f.matches.get(i)).cloned()) else { return };
    match s.kind() {
        Some(Kind::Sheet) => tx.scroll_into_view(format!("cell-{}-{}", m.page, m.range.map(|r| r.0).unwrap_or(0))),
        Some(Kind::Text | Kind::Html) => {}
        _ => {
            let (rects, _, _) = s.page_layout();
            let Some(r) = rects.get(m.page) else { return };
            let Some(b) = m.boxes.first() else { return };
            let z = s.z();
            let [left, top, vw, vh] = s.scroll.get();
            let (bx, by) = (r[0] + b[0] * z, r[1] + b[1] * z);
            let mut nl = left;
            let mut nt = top;
            if by < top + 40.0 || by + b[3] * z > top + vh - 20.0 {
                nt = (by - vh / 3.0).max(0.0);
            }
            if bx < left || bx + b[2] * z > left + vw {
                nl = (bx - vw / 3.0).max(0.0);
            }
            tx.scroll_to_instant("viewer", nl, nt);
        }
    }
}

// ---------- details ----------

pub fn update_info(s: &mut State) {
    if !s.settings.info_shown {
        s.info = None;
        return;
    }
    let Some(doc) = &s.doc else {
        s.info = Some(InfoPanel { rows: Vec::new(), doc_rows: Vec::new() });
        return;
    };
    let path = doc.path();
    let kind = doc.kind();
    let mut rows = vec![
        ("Name".to_string(), base_name(path).to_string()),
        ("Type".into(), kind.singular().to_string()),
        ("Folder".into(), dir_name(path)),
    ];
    let pages = doc.pages().len();
    if pages > 0 && matches!(kind, Kind::Docx | Kind::Pdf | Kind::Pptx) {
        rows.push((if kind == Kind::Pptx { "Slides" } else { "Pages" }.into(), pages.to_string()));
    }
    if let Body::Image(i) = &doc.loaded.body
        && !i.svg
    {
        rows.push(("Size in pixels".into(), format!("{} × {}", i.full.w, i.full.h)));
    }
    if let Some(info) = crate::scan::file_info(path) {
        rows.push(("File size".into(), crate::util::fmt_size(info.size)));
        if let Some(m) = info.modified {
            rows.push(("Modified".into(), crate::util::fmt_time(m)));
        }
        if let Some(c) = info.created {
            rows.push(("Created".into(), crate::util::fmt_time(c)));
        }
    }
    let doc_rows = doc.loaded.props.iter().filter(|(_, v)| !v.is_empty()).cloned().collect();
    s.info = Some(InfoPanel { rows, doc_rows });
}

pub fn set_info(s: &mut State, shown: bool) {
    s.settings.info_shown = shown;
    s.settings.save();
    update_info(s);
}

// ---------- present ----------

pub fn present(s: &mut State, tx: &mut Tx) {
    if s.doc.is_none() || s.presenting {
        return;
    }
    s.presenting = true;
    s.find = None;
    tx.set_full_screen(true);
    let page = s.visible_page();
    s.show_whole(page, tx);
    tx.wake_after(Duration::from_millis(250));
}

pub fn end_present(s: &mut State, tx: &mut Tx) {
    if !s.presenting {
        return;
    }
    s.presenting = false;
    tx.set_full_screen(false);
    let page = s.visible_page();
    s.fit(tx);
    s.go_to_page(page, tx);
}

/// Arrows and clicks move by page; past the last page they go on to the next file, so a
/// folder of pictures plays as a slideshow.
pub fn present_step(s: &mut State, delta: i32, tx: &mut Tx) {
    let n = s.doc.as_ref().map(|d| d.pages().len()).unwrap_or(0);
    let at = s.visible_page() as i64 + delta as i64;
    if at >= 0 && (at as usize) < n {
        return s.show_whole(at as usize, tx);
    }
    step_file(s, delta, tx);
}

// ---------- file actions ----------

pub fn open_default(s: &mut State, p: &str, tx: &mut Tx) {
    if let Err(e) = tx.open_path(p) {
        s.toast_for(format!("{e:?}"), 5.0, tx);
    }
}

pub fn show_in_folder(s: &mut State, p: &str, tx: &mut Tx) {
    if let Err(e) = tx.reveal_path(p) {
        s.toast_for(format!("{e:?}"), 5.0, tx);
    }
}

pub fn copy_path(s: &mut State, p: &str, tx: &mut Tx) {
    tx.copy(p.to_string());
    s.toast_for("Path copied.", 1.5, tx);
}

pub fn ask_rename(s: &mut State, p: String, tx: &mut Tx) {
    if s.path() == Some(p.as_str()) && !s.stamps.is_empty() {
        return s.toast_for("Save or remove the items on this file first.", 4.0, tx);
    }
    let name = base_name(&p).to_string();
    let mut input = TextEdit::new(name.clone());
    // The name without its extension selected, as Explorer does.
    let end = name.rfind('.').filter(|i| *i > 0).unwrap_or(name.len());
    input.set_selection(0, end);
    s.modal = Some(Modal::Rename { path: p, input, error: String::new() });
    tx.focus_when_shown("rename-input", false);
}

/// A new name in the same folder. The name can't hold a path, and the file must stay a kind
/// Paperview opens.
pub fn rename_file(from: &str, name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|']) || name == "." || name == ".." || name.len() > 255 {
        return Err("A file name can't contain \\ / : * ? \" < > |".into());
    }
    if kind_of(name).is_none() {
        return Err(format!("Keep an extension Paperview opens, such as .{}", ext_of(from)));
    }
    let to = crate::kinds::join(&dir_name(from), name);
    // Changing only the case finds the file itself on a Windows drive, but can name another
    // file in WSL, so there the folder's own list decides.
    let taken = if to.to_lowercase() == from.to_lowercase() {
        to != from && std::fs::read_dir(dir_name(from)).is_ok_and(|d| d.flatten().any(|e| e.file_name().to_string_lossy() == name))
    } else {
        std::path::Path::new(&to).exists()
    };
    if taken {
        return Err(format!("A file named \"{name}\" is already there."));
    }
    std::fs::rename(from, &to).map_err(|e| e.to_string())?;
    Ok(to)
}

pub fn submit_rename(s: &mut State, tx: &mut Tx) {
    let Some(Modal::Rename { path, input, error }) = &mut s.modal else { return };
    match rename_file(path, &input.text) {
        Err(e) => *error = e,
        Ok(to) => {
            let from = path.clone();
            s.modal = None;
            // Keep what Paperview remembers about the file under its new name.
            for p in s.history.stack.iter_mut() {
                if *p == from {
                    *p = to.clone();
                }
            }
            if let Some(place) = s.settings.places.remove(&from) {
                s.settings.places.insert(to.clone(), place);
            }
            let dir = s.root.clone().unwrap_or_else(|| dir_name(&to));
            let deep = s.root.is_some();
            load_files(s, dir, deep, tx, |_, _, _| {});
            if s.path() == Some(from.as_str()) {
                open_path(s, to, true, tx);
            }
        }
    }
}

// ---------- the Open panel ----------

const MAX_ROWS: usize = 300;

/// Ctrl+O: find a file or folder, on Windows or in WSL. `start` is the folder to show first.
pub fn open_panel(s: &mut State, start: Option<String>, tx: &mut Tx) {
    s.modal = Some(Modal::Open(OpenPanel {
        distro: None,
        input: TextEdit::new(""),
        places: None,
        lists: HashMap::new(),
        homes: HashMap::new(),
        choices: Vec::new(),
        more: 0,
        empty: String::new(),
        pick: 0,
        starting: None,
    }));
    tx.focus_when_shown("open-input", false);
    background(s, "paperview places", crate::picker::places, move |s, places, _| {
        let Some(Modal::Open(o)) = &mut s.modal else { return };
        let home = places.home.clone();
        o.places = Some(places);
        let start = start.or_else(|| s.settings.open_last.clone()).unwrap_or(home);
        panel_go_to(s, &start);
    });
}

/// Shows what's in a folder, given as a path read from disk.
fn panel_go_to(s: &mut State, dir: &str) {
    let Some(Modal::Open(o)) = &mut s.modal else { return };
    let (distro, text) = crate::picker::from_windows(dir);
    o.distro = distro;
    panel_set_path(s, crate::picker::as_folder(&text));
}

fn panel_set_path(s: &mut State, text: String) {
    let Some(Modal::Open(o)) = &mut s.modal else { return };
    let n = text.len();
    o.input = TextEdit::new(text);
    o.input.set_caret(n);
    update_panel(s);
}

/// The list for what's typed: a folder's contents, or the places matching it.
pub fn update_panel(s: &mut State) {
    use crate::picker::{as_folder, from_windows, parent, split, to_windows};
    let Some(Modal::Open(o)) = &mut s.modal else { return };
    let Some(places) = o.places.clone() else { return };
    // "Copy as path" in Explorer puts quotes around it.
    let mut text = o.input.text.trim().trim_matches('"').to_string();
    let (wsl, wsl_text) = from_windows(&text);
    if wsl.is_some() && text.split('\\').count() > 4 {
        o.distro = wsl;
        text = wsl_text;
    }
    if text == "~" || text.starts_with("~/") || text.starts_with("~\\") {
        let home = match o.distro.clone() {
            Some(d) => match o.homes.get(&d) {
                Some(Some(h)) => h.clone(),
                Some(None) => return,
                None => return panel_find_home(s, d, false),
            },
            None => places.home.clone(),
        };
        text = format!("{}{}", home.trim_end_matches(['/', '\\']), if text.len() > 1 { &text[1..] } else { "/" });
    }
    let bytes = text.as_bytes();
    if text.starts_with(r"\\") || (bytes.len() >= 2 && bytes[1] == b':' && bytes[0].is_ascii_alphabetic()) {
        o.distro = None;
    }
    if text.starts_with('/') && o.distro.is_none() {
        o.distro = places.distros.first().cloned();
    }
    if text.len() == 2 && text.ends_with(':') {
        text.push('\\');
    }
    let (dir, part) = split(&text);
    let (dir, part) = (dir.to_string(), part.to_string());
    let Some(path) = (!dir.is_empty()).then(|| to_windows(&dir, o.distro.as_deref())).flatten() else {
        return show_places(s, &text, &places);
    };
    let found = match o.lists.get(&path) {
        Some(Some(found)) => found.clone(),
        Some(None) => return,
        None => {
            o.lists.insert(path.clone(), None);
            let p = path.clone();
            background(s, "paperview list", move || crate::picker::list(&p), move |s, found, _| {
                if let Some(Modal::Open(o)) = &mut s.modal {
                    o.lists.insert(path, Some(found));
                    update_panel(s);
                }
            });
            return;
        }
    };
    let Some(found) = found else {
        return show_choices(s, Vec::new(), format!("There is no folder {dir}"));
    };
    let start = part.to_lowercase();
    let matches = |names: &[String]| {
        let mut m: Vec<String> = names
            .iter()
            .filter(|n| n.to_lowercase().starts_with(&start) && (start.starts_with('.') || !n.starts_with('.')))
            .cloned()
            .collect();
        m.sort_by(|a, b| crate::util::by_name(a, b));
        m
    };
    let mut choices = Vec::new();
    let blank = OpenChoice { label: String::new(), place: String::new(), icon: OpenIcon::Folder, open: None, into: None, go_to: None, distro: None, here: false };
    if part.is_empty() {
        choices.push(OpenChoice { label: format!("Open {dir}"), open: Some(path.clone()), here: true, ..blank.clone() });
        if let Some(up) = parent(&dir) {
            choices.push(OpenChoice { label: "..".into(), into: Some(up), ..blank.clone() });
        }
    }
    for n in matches(&found.dirs) {
        choices.push(OpenChoice { into: Some(as_folder(&format!("{dir}{n}"))), open: Some(format!("{path}{n}")), label: n, ..blank.clone() });
    }
    for n in matches(&found.files) {
        let icon = OpenIcon::File(kind_of(&n));
        choices.push(OpenChoice { open: Some(format!("{path}{n}")), label: n, icon, ..blank.clone() });
    }
    show_choices(s, choices, format!("Nothing Paperview opens in {dir} starts with \"{part}\""));
}

/// Nothing typed, or not a path: the places to start from, narrowed by what's typed.
fn show_places(s: &mut State, query: &str, places: &crate::picker::Places) {
    let name = |d: &str| d.split(['\\', '/']).filter(|x| !x.is_empty()).last().unwrap_or(d).to_string();
    let shown = |d: &str| match crate::picker::from_windows(d) {
        (Some(distro), text) => format!("{text} in {distro}"),
        (None, text) => text,
    };
    let blank = OpenChoice { label: String::new(), place: String::new(), icon: OpenIcon::Folder, open: None, into: None, go_to: None, distro: None, here: false };
    let mut all = Vec::new();
    for d in s.settings.recent_folders.iter().take(6) {
        all.push(OpenChoice { open: Some(d.clone()), go_to: Some(d.clone()), label: name(d), icon: OpenIcon::Recent, place: shown(d), ..blank.clone() });
    }
    for d in std::iter::once(&places.home).chain(&places.folders) {
        let label = if *d == places.home { "Home".to_string() } else { name(d) };
        all.push(OpenChoice { go_to: Some(d.clone()), label, place: d.clone(), ..blank.clone() });
    }
    for d in &places.drives {
        all.push(OpenChoice { go_to: Some(d.clone()), label: d.clone(), icon: OpenIcon::Drive, place: "Drive".into(), ..blank.clone() });
    }
    for d in &places.distros {
        all.push(OpenChoice { distro: Some(d.clone()), label: d.clone(), icon: OpenIcon::Drive, place: "WSL".into(), ..blank.clone() });
    }
    let q = query.to_lowercase();
    let choices = all.into_iter().filter(|c| format!("{} {}", c.label, c.place).to_lowercase().contains(&q)).collect();
    show_choices(s, choices, "No place matches. Type a path, such as C:\\ or /home.".into());
}

fn show_choices(s: &mut State, mut choices: Vec<OpenChoice>, empty: String) {
    let Some(Modal::Open(o)) = &mut s.modal else { return };
    o.more = choices.len().saturating_sub(MAX_ROWS);
    choices.truncate(MAX_ROWS);
    o.choices = choices;
    o.empty = empty;
    o.pick = 0;
}

/// A distribution's home folder. Reading it starts the distribution, which can take a while.
fn panel_find_home(s: &mut State, distro: String, go: bool) {
    let Some(Modal::Open(o)) = &mut s.modal else { return };
    if o.homes.contains_key(&distro) && !go {
        return;
    }
    o.homes.entry(distro.clone()).or_insert(None);
    o.starting = Some(distro.clone());
    let d = distro.clone();
    background(
        s,
        "paperview wsl home",
        move || crate::scan::wsl_distros().into_iter().find(|x| x.name == d).map(|x| crate::scan::wsl_home(&x)).unwrap_or_else(|| "/".into()),
        move |s, home, _| {
            let Some(Modal::Open(o)) = &mut s.modal else { return };
            o.homes.insert(distro.clone(), Some(home.clone()));
            o.starting = None;
            if go && o.distro.as_deref() == Some(distro.as_str()) {
                panel_set_path(s, crate::picker::as_folder(&home));
            } else {
                update_panel(s);
            }
        },
    );
}

/// Tab, or a click on a folder: show what's in it.
pub fn panel_enter(s: &mut State, i: usize) {
    let Some(Modal::Open(o)) = &mut s.modal else { return };
    let Some(c) = o.choices.get(i).cloned() else { return };
    if let Some(d) = c.distro {
        o.distro = Some(d.clone());
        match o.homes.get(&d).cloned().flatten() {
            Some(home) => panel_set_path(s, crate::picker::as_folder(&home)),
            None => panel_find_home(s, d, true),
        }
    } else if let Some(d) = c.go_to {
        panel_go_to(s, &d);
    } else if let Some(text) = c.into {
        panel_set_path(s, text);
    }
}

/// Enter: open it. Places with no folder of their own to open, and "..", are gone into.
pub fn panel_choose(s: &mut State, i: usize, tx: &mut Tx) {
    let Some(Modal::Open(o)) = &s.modal else { return };
    let Some(c) = o.choices.get(i).cloned() else { return };
    let Some(target) = c.open else { return panel_enter(s, i) };
    let Ok(meta) = std::fs::metadata(&target) else {
        return show_choices(s, Vec::new(), "That is no longer there.".into());
    };
    let target = if meta.is_dir() { trim_sep(&target).to_string() } else { target };
    s.settings.open_last = Some(if meta.is_dir() { target.clone() } else { dir_name(&target) });
    s.modal = None;
    open_any(s, target, tx);
}

/// The buttons for the Windows picker.
pub fn panel_browse(s: &mut State, folder: bool, tx: &mut Tx) {
    s.modal = None;
    if folder { open_folder_dialog(s, tx) } else { open_dialog(s, tx) }
}

/// A folder opened, for the Open panel's list of recent places.
fn remember_folder(s: &mut State, dir: &str) {
    let dir = trim_sep(dir).to_string();
    let same = |p: &String| if cfg!(windows) { p.eq_ignore_ascii_case(&dir) } else { *p == dir };
    s.settings.recent_folders.retain(|p| !same(p));
    s.settings.recent_folders.insert(0, dir);
    s.settings.recent_folders.truncate(30);
}

// ---------- card view ----------

pub fn open_cards(s: &mut State, tx: &mut Tx) {
    if s.root.is_none() && s.doc.is_none() {
        return s.toast("Open a folder first.", tx);
    }
    let root = s.list_root();
    // Starts in the open file's folder.
    let key = s
        .path()
        .filter(|p| is_inside(p, &root))
        .map(|p| {
            let rel = &p[trim_sep(&root).len() + 1..];
            let parts: Vec<&str> = rel.split(['/', '\\']).collect();
            parts[..parts.len() - 1].join("/")
        })
        .unwrap_or_default();
    s.modal = Some(Modal::Cards(Cards { key, search: TextEdit::new(""), focus: 0, hover: None }));
    s.rebuild_rows();
    // Starts on the open file's card.
    let current = s.path().map(String::from);
    let at = card_items(s).0.iter().position(|it| it.path == current);
    if let (Some(Modal::Cards(c)), Some(i)) = (&mut s.modal, at) {
        c.focus = i;
    }
    tx.focus_when_shown("cards-scroll", false);
}

pub struct CardItem {
    pub folder: bool,
    pub name: String,
    pub key: String,
    pub path: Option<String>,
    pub sub: String,
}

pub const MAX_CARDS: usize = 1500;

/// The cards to show: subfolders then files of the current folder, or every file matching
/// the search.
pub fn card_items(s: &State) -> (Vec<CardItem>, usize) {
    let Some(Modal::Cards(c)) = &s.modal else { return (Vec::new(), 0) };
    let root = s.list_root();
    let query = c.search.text.trim().to_lowercase();
    let items: Vec<CardItem> = if !query.is_empty() {
        s.tree
            .order
            .iter()
            .filter(|p| p.len() > root.len() && p[root.len() + 1..].to_lowercase().contains(&query))
            .map(|p| {
                let d = dir_name(p);
                let where_ = if d.len() > root.len() { d[root.len() + 1..].to_string() } else { base_name(&root).to_string() };
                CardItem { folder: false, name: base_name(p).into(), key: String::new(), path: Some(p.clone()), sub: where_ }
            })
            .collect()
    } else {
        let Some(node) = s.tree.node(&c.key) else { return (Vec::new(), 0) };
        node.dirs
            .iter()
            .map(|(name, child)| CardItem {
                folder: true,
                name: name.clone(),
                key: if c.key.is_empty() { name.clone() } else { format!("{}/{name}", c.key) },
                path: None,
                sub: if child.count == 1 { "1 file".into() } else { format!("{} files", child.count) },
            })
            .chain(node.files.iter().map(|f| CardItem {
                folder: false,
                name: f.full.clone(),
                key: String::new(),
                path: Some(f.path.clone()),
                sub: ext_of(&f.path).to_uppercase(),
            }))
            .collect()
    };
    let total = items.len();
    (items.into_iter().take(MAX_CARDS).collect(), total)
}

pub fn activate_card(s: &mut State, i: usize, tx: &mut Tx) {
    let (items, _) = card_items(s);
    let Some(it) = items.into_iter().nth(i) else { return };
    if it.folder {
        if let Some(Modal::Cards(c)) = &mut s.modal {
            c.key = it.key;
            c.search = TextEdit::new("");
            c.focus = 0;
        }
    } else if let Some(p) = it.path {
        s.modal = None;
        if s.path() != Some(p.as_str()) {
            open_path(s, p, false, tx);
        }
    }
}

/// Previews: a picture's own pixels, or the first page of a PDF, shrunk to 320px. Made as
/// cards come into view, three at a time, and kept for the session.
pub fn pump_thumbs(s: &mut State) {
    while s.thumbs_running < 3 {
        let Some(p) = s.thumbs_wanted.pop() else { break };
        if s.thumbs.contains_key(&p) {
            continue;
        }
        s.thumbs.insert(p.clone(), None);
        s.thumbs_running += 1;
        let path = p.clone();
        background(
            s,
            "paperview thumb",
            move || {
                let meta = std::fs::metadata(&path).ok()?;
                if !meta.is_file() || meta.len() > 40 * 1024 * 1024 {
                    return None;
                }
                let bytes = std::fs::read(&path).ok()?;
                let (w, h, data) = if kind_of(&path) == Some(Kind::Pdf) {
                    crate::doc::pdf::thumbnail(Arc::new(bytes), 320.0)?
                } else {
                    let img = crate::doc::image::decode(&bytes, &ext_of(&path)).ok()?;
                    let k = (320.0 / img.w as f32).min(320.0 / img.h as f32).min(1.0);
                    let small = crate::doc::image::resize(&img, (img.w as f32 * k).round() as u32, (img.h as f32 * k).round() as u32);
                    (small.w, small.h, small.data)
                };
                Some(Pixels::from_rgba(w, h, data))
            },
            move |s, px, _| {
                s.thumbs_running -= 1;
                s.thumbs.insert(p, px);
                if s.thumbs.len() > 600 {
                    // Keep it bounded; the oldest few go.
                    let extra: Vec<String> = s.thumbs.keys().take(s.thumbs.len() - 600).cloned().collect();
                    for k in extra {
                        s.thumbs.remove(&k);
                    }
                }
                pump_thumbs(s);
            },
        );
    }
}

// ---------- signature pad ----------

pub fn open_signature(s: &mut State, tx: &mut Tx) {
    let saved = settings::list_signatures()
        .into_iter()
        .filter_map(|(id, bytes)| {
            let img = crate::doc::image::decode_png(&bytes)?;
            let px = Pixels::from_rgba(img.w, img.h, img.data.clone());
            Some((id, Arc::new(img), px))
        })
        .collect();
    s.modal = Some(Modal::Signature(SignPad { strokes: Vec::new(), loaded: None, saved }));
    let _ = tx;
}

pub const PAD_W: f32 = 600.0;
pub const PAD_H: f32 = 200.0;

/// The pad cropped to what was drawn, at twice the pad's size, as a picture to place.
pub fn pad_picture(pad: &SignPad) -> Option<Rgba> {
    if let Some((img, _)) = &pad.loaded {
        return Some(Rgba { w: img.w, h: img.h, data: img.data.clone() });
    }
    let points: Vec<[f32; 2]> = pad.strokes.iter().flatten().copied().collect();
    if points.is_empty() {
        return None;
    }
    let m = 6.0;
    let x0 = points.iter().map(|p| p[0]).fold(f32::MAX, f32::min) - m;
    let y0 = points.iter().map(|p| p[1]).fold(f32::MAX, f32::min) - m;
    let x1 = points.iter().map(|p| p[0]).fold(f32::MIN, f32::max) + m;
    let y1 = points.iter().map(|p| p[1]).fold(f32::MIN, f32::max) + m;
    Some(crate::textpng::strokes(&pad.strokes, x0, y0, x1 - x0, y1 - y0, 2.0))
}

pub fn load_signature_image(_s: &mut State, tx: &mut Tx) {
    let options = FileDialogOptions { title: "Load a signature".into(), ..FileDialogOptions::default() }.filter("Pictures", &["png", "jpg", "jpeg"]);
    tx.open_file(options, |s: &mut State, r, _tx: &mut Tx| {
        let Ok(Some(p)) = r else { return };
        let p = p.to_string_lossy().to_string();
        let Ok(bytes) = std::fs::read(&p) else { return };
        let Ok(img) = crate::doc::image::decode(&bytes, &ext_of(&p)) else { return };
        // Only pictures bigger than the pad are scaled down.
        let k = (PAD_W * 2.0 * 0.95 / img.w as f32).min(PAD_H * 2.0 * 0.95 / img.h as f32).min(1.0);
        let img = crate::doc::image::resize(&img, (img.w as f32 * k).round() as u32, (img.h as f32 * k).round() as u32);
        let px = Pixels::from_rgba(img.w, img.h, img.data.clone());
        if let Some(Modal::Signature(pad)) = &mut s.modal {
            pad.strokes.clear();
            pad.loaded = Some((Arc::new(img), px));
        }
    });
}

pub fn place_from_pad(s: &mut State, tx: &mut Tx) {
    let Some(Modal::Signature(pad)) = &s.modal else { return };
    let Some(img) = pad_picture(pad) else {
        return s.toast("Draw or load a signature first, or pick a saved one.", tx);
    };
    s.modal = None;
    if s.settings.remember_signature {
        settings::add_signature(&crate::doc::image::png(&img));
    }
    place_signature(s, Arc::new(img));
}

// ---------- session ----------

/// Paperview reopens where it was closed: the folder, its folded folders and the open file.
pub fn restore_session(s: &mut State, tx: &mut Tx) {
    let session = s.settings.session.clone();
    if let Some(root) = session.root {
        let collapsed = session.collapsed.clone();
        let path = session.path.clone();
        let r = root.clone();
        load_files(s, root, true, tx, move |s, ok, tx| {
            if ok {
                s.root = Some(r);
                s.collapsed = collapsed.into_iter().collect();
                s.rebuild_rows();
                if let Some(p) = path {
                    open_path(s, p, false, tx);
                }
            }
        });
    } else if let Some(p) = session.path {
        open_path(s, p, false, tx);
    }
}

/// A file or folder from the command line, the right-click menu or the paperview command.
/// Relative paths are relative to the folder it was run in.
pub fn path_from_args(args: &[std::ffi::OsString], cwd: Option<&std::path::Path>) -> Option<String> {
    args.iter()
        .map(|a| a.to_string_lossy().to_string())
        .filter(|a| !a.starts_with("--") && !a.starts_with("-psn"))
        .map(|a| {
            let p = std::path::Path::new(&a);
            if p.is_absolute() || a.starts_with(r"\\") {
                a
            } else {
                cwd.map(|c| c.join(p)).unwrap_or_else(|| p.to_path_buf()).to_string_lossy().to_string()
            }
        })
        .find(|p| kind_of(p).is_some() || std::path::Path::new(p).is_dir())
}

// ---------- new releases ----------

const RELEASES: &str = "https://api.github.com/repos/Taanviir/paperview-rs/releases/latest";

fn newer(a: &str, b: &str) -> bool {
    let parse = |v: &str| v.trim_start_matches('v').split('.').map(|x| x.parse::<u32>().unwrap_or(0)).collect::<Vec<_>>();
    let (x, y) = (parse(a), parse(b));
    for i in 0..3 {
        let (p, q) = (x.get(i).copied().unwrap_or(0), y.get(i).copied().unwrap_or(0));
        if p != q {
            return p > q;
        }
    }
    false
}

/// Once a day, asks GitHub for the latest release. Nothing is sent besides the request.
pub fn check_release(s: &mut State) {
    let last = s.settings.release.clone();
    background(
        s,
        "paperview release check",
        move || {
            if last.at > 0.0 && settings::now_ms() - last.at < 24.0 * 3600e3 {
                return (last.at, last.latest);
            }
            let latest = ureq::get(RELEASES)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "Paperview-RS")
                .call()
                .ok()
                .and_then(|mut r| r.body_mut().read_json::<serde_json::Value>().ok())
                .and_then(|v| v.get("tag_name").and_then(|t| t.as_str()).map(String::from));
            (settings::now_ms(), latest.or(last.latest))
        },
        |s, (at, latest), _| {
            s.settings.release = settings::ReleaseCheck { at, latest: latest.clone() };
            s.settings.save();
            if let Some(l) = latest
                && newer(&l, env!("CARGO_PKG_VERSION"))
            {
                s.release = Some(l.trim_start_matches('v').to_string());
            }
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fuzzy() {
        assert!(fuzzy_score("cont", r"work\contract.docx").unwrap() > fuzzy_score("cont", r"contrib\x\readme.md").unwrap() - 100.0);
        assert!(fuzzy_score("zz", "abc.pdf").is_none());
        assert!(newer("v1.7.0", "1.6.9") && !newer("1.6.0", "1.6.0"));
    }

    #[test]
    fn find_ignores_case_without_shifting() {
        let text = "İstanbul and ISTANBUL";
        let found: Vec<&str> = find_folded(text, "istanbul").map(|(a, b)| &text[a..b]).collect();
        assert_eq!(found, ["ISTANBUL"], "İ folds to two chars, which is not a plain i");
        let text = "Straße, STRASSE and straße";
        let found: Vec<&str> = find_folded(text, "straße").map(|(a, b)| &text[a..b]).collect();
        assert_eq!(found, ["Straße", "straße"]);
        let text = "İİ word";
        assert_eq!(find_folded(text, "word").map(|(a, b)| &text[a..b]).collect::<Vec<_>>(), ["word"], "matches after İ land on their own letters");
    }

    #[test]
    fn rename_rules() {
        assert!(rename_file("/tmp/a.pdf", "b/c.pdf").is_err());
        assert!(rename_file("/tmp/a.pdf", "b.exe").is_err());
    }
}
