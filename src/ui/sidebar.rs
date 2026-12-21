//! The file list: a folder tree drawn row by row as it scrolls, the filter, sorting, hidden
//! folders, and the edge that resizes it.

use rune::{Color, Cursor, Cx, Drag, El, KeyEvent, Key, Phase, TextStyle, Tx, col, el, row, text};

use super::*;
use crate::actions as act;
use crate::kinds::kind_of;
use crate::settings::{SIDEBAR_WIDTH, Sort};
use crate::state::*;

pub const ROW: f32 = 28.0;

pub fn view(s: &State, _cx: &mut Cx<State>) -> El {
    let hidden = s.settings.sidebar_hidden;
    let title = match &s.root {
        Some(r) => format!("{} ({})", crate::kinds::base_name(crate::kinds::trim_sep(r)), s.files.len()),
        None => "This folder".to_string(),
    };
    let sort_label = if s.settings.sort == Sort::Date { "Newest" } else { "A–Z" };
    let mut side = col()
        .key("sidebar")
        .role("navigation")
        .label("Files")
        .w(s.settings.sidebar_width)
        .h_full()
        .min_h(0.0)
        .fill(BAR)
        .px(6.0)
        .pt(6.0)
        .child(
            row().h(30.0).pl(8.0).gap(2.0).items_center()
                .child(super::caps(&title).truncate().grow(1.0).shrink().min_w(0.0).help(s.root.clone().unwrap_or_default()))
                .child(
                    super::quiet_button("btn-sort", sort_label, MUTED, |s, tx| {
                        let next = if s.settings.sort == Sort::Date { Sort::Name } else { Sort::Date };
                        act::set_sort(s, next, tx);
                    })
                    .h(24.0)
                    .help(if s.settings.sort == Sort::Date {
                        "Sorted by date modified, newest first. Click for A to Z."
                    } else {
                        "Sorted by name. Click for newest first."
                    }),
                )
                .child(icon_button("btn-collapse", &icons::FOLD_ALL, "Fold all folders", s.filter.text.trim().is_empty(), false, |s, _| act::fold_all(s)))
                .child(icon_button("btn-refresh", &icons::REFRESH, "Read the folder again", true, false, |s, tx| {
                    let dir = s.list_root();
                    if !dir.is_empty() {
                        let deep = s.root.is_some();
                        act::load_files(s, dir, deep, tx, |_, _, _| {});
                    }
                })),
        );
    if s.root.is_some() {
        side = side.child(
            el().px(2.0).pt(2.0).pb(6.0).child(
                field("doc-filter", &s.filter, "Filter (Ctrl+Shift+F)", |s| Some(&mut s.filter))
                    .w_full()
                    .on_input_change(|s: &mut State, _: &mut Tx| {
                        s.rebuild_rows();
                        s.list_focus = None;
                    })
                    .on_input_key(on_filter_key),
            ),
        );
    }
    let side = list(s, side);
    // Shown or hidden, the list slides rather than jumping.
    row().key("side-wrap")
        .w(if hidden { 0.0 } else { s.settings.sidebar_width + EDGE })
        .h_full()
        .clip_x()
        .motion(rune::tok::motion::SNAPPY)
        .child(side)
        .child(edge(s))
}

fn list(s: &State, mut side: El) -> El {
    let rows = s.rows.len();
    let empty = if rows == 0 && s.root.is_some() {
        Some(if s.filter.text.trim().is_empty() { "No documents or images here." } else { "No matches." })
    } else {
        None
    };
    let list = col()
        .key("doc-list")
        .role("tree")
        .label("Files")
        .w_full()
        .grow(1.0)
        .min_h(0.0)
        .focusable(true)
        .scroll(rune::ScrollSpec::default())
        .on_key(on_tree_key)
        .child(
            col().w_full().growth(rune::GrowthSpec::default()).virtual_rows(
                rows,
                ROW,
                |s: &State, i| s.rows.get(i).map(|r| r.key.as_str()).unwrap_or("").into(),
                |s: &State, i| row_el(s, i),
            ),
        );
    side = side.child(match empty {
        Some(msg) => col().grow(1.0).px(12.0).py(8.0).child(text(msg).font(BODY).color(MUTED)),
        None => list,
    });
    let hidden = s.settings.hidden.names.len() + s.settings.hidden.paths.len();
    if hidden > 0 && s.root.is_some() {
        let label = if hidden == 1 { "1 hidden folder".to_string() } else { format!("{hidden} hidden folders") };
        side = side.child(
            el().key("hidden-note")
                .role("link")
                .label(label.clone())
                .help("See and show hidden folders")
                .px(8.0)
                .py(6.0)
                .mb(4.0)
                .self_start()
                .cursor(Cursor::Pointer)
                .focusable(true)
                .on_press(|s: &mut State| s.modal = Some(Modal::Hidden))
                .child(text(label).font(SMALL).color(MUTED)),
        );
    }
    side
}

fn row_el(s: &State, i: usize) -> El {
    let Some(r) = s.rows.get(i) else { return el().h(ROW) };
    let focused = s.list_focus == Some(i);
    let current = r.path.as_deref() == s.path();
    let fg = if current { ACCENT_INK } else { INK };
    let dim = if current { ACCENT_INK } else { MUTED };
    let mut e = row()
        .key(format!("row-{}", r.key))
        .role("treeitem")
        .label(if r.folder { r.name.clone() } else { format!("{}{}", r.name, r.ext) })
        .help(r.path.clone().unwrap_or_else(|| r.key.clone()))
        .h(ROW)
        .w_full()
        .pl(8.0 + r.depth as f32 * 14.0)
        .pr(8.0)
        .gap(6.0)
        .items_center()
        .radius(6.0)
        .fill(if current { PRESSED } else { rune::Color::TRANSPARENT })
        .border(if focused { 2.0 } else { 0.0 }, ACCENT)
        .hover(if current { PRESSED } else { HOVER })
        .cursor(Cursor::Pointer)
        .on_press(move |s: &mut State, tx: &mut Tx| activate_row(s, i, tx))
        .on_secondary_press(move |s: &mut State, p: rune::PointerPress, _: &mut Tx| {
            s.list_focus = Some(i);
            open_row_menu(s, i, p.x, p.y);
        })
        .on_hover_change(move |s: &mut State, on: bool, _: &mut Tx| {
            s.list_hover = if on { Some(i) } else if s.list_hover == Some(i) { None } else { s.list_hover };
        });
    // A faint line for each level of nesting, so deep files show where they sit.
    for d in 0..r.depth {
        e = e.child(el().absolute(8.0 + d as f32 * 14.0 + 7.0, 0.0).w(1.0).h(ROW).fill(LINE));
    }
    if r.folder {
        e = e
            .expanded(r.open)
            .child(rune::icon(if r.open { &icons::CHEVRON } else { &icons::CHEVRON_RIGHT }, 14.0).color(MUTED))
            .child(text(r.name.clone()).font(STRONG).color(fg).truncate().grow(1.0).shrink().min_w(0.0));
        // The eye takes the count's place under the pointer.
        e = if s.list_hover == Some(i) && s.root.is_some() {
            let (name, key) = (r.name.clone(), r.key.clone());
            e.child(
                el().key(format!("row-hide-{}", r.key))
                    .role("button")
                    .label(format!("Hide {}", r.name))
                    .help("Hide this folder (Ctrl+H)")
                    .size(22.0, 22.0)
                    .radius(4.0)
                    .center()
                    .hover(rgb(0xd5, 0xd5, 0xda))
                    .on_press(move |s: &mut State, tx: &mut Tx| act::hide_folder(s, false, &name, &key, tx))
                    .child(rune::icon(&icons::EYE_OFF, 15.0).color(MUTED)),
            )
        } else {
            e.child(text(r.count.to_string()).font(TextStyle::new(11.0, 400.0).features("'tnum' 1")).color(MUTED))
        };
    } else {
        let path = r.path.clone().unwrap_or_default();
        e = e
            .child(rune::icon(icons::for_kind(kind_of(&path)), 15.0).color(dim))
            .child(
                row().grow(1.0).shrink().min_w(0.0)
                    .child(text(r.name.clone()).font(BODY).color(fg).truncate().shrink())
                    .child(text(r.ext.clone()).font(BODY).color(dim)),
            )
            // Drag a file from the list into an email or another app.
            .drag_out_any(move || Some(rune::DragItem::new().file(std::path::PathBuf::from(&path))));
    }
    e
}

pub fn open_row_menu(s: &mut State, i: usize, x: f32, y: f32) {
    let Some(r) = s.rows.get(i).cloned() else { return };
    s.menu = Some(if r.folder {
        if s.root.is_none() {
            return;
        }
        Menu::Folder { name: r.name, key: r.key, x, y, anchor: None }
    } else {
        Menu::File { path: r.path.unwrap_or_default(), x, y }
    });
}

/// A click, Enter or Space on a row: a folder folds or unfolds, a file opens.
pub fn activate_row(s: &mut State, i: usize, tx: &mut Tx) {
    s.list_focus = Some(i);
    let Some(r) = s.rows.get(i).cloned() else { return };
    if r.folder {
        act::toggle_folder(s, &r.key);
    } else if let Some(p) = r.path
        && s.path() != Some(p.as_str())
    {
        act::open_path(s, p, false, tx);
    }
}

fn focus_row(s: &mut State, i: usize, tx: &mut Tx) {
    if s.rows.is_empty() {
        return;
    }
    let i = i.min(s.rows.len() - 1);
    s.list_focus = Some(i);
    tx.scroll_into_view(format!("row-{}", s.rows[i].key));
}

/// Arrow keys in the file list: up and down move, Enter opens. On a folder, right and left
/// unfold and fold it; on a file they step to the next or previous file, as everywhere else.
/// Typing a letter jumps to the next row starting with it.
fn on_tree_key(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    if k.mods.ctrl || k.mods.cmd || k.mods.alt {
        return false;
    }
    let n = s.rows.len();
    if n == 0 {
        return false;
    }
    let current = s.path().and_then(|p| s.rows.iter().position(|r| r.path.as_deref() == Some(p)));
    let i = s.list_focus.or(current).unwrap_or(0).min(n - 1);
    let r = s.rows[i].clone();
    match &k.key {
        Key::Down => focus_row(s, i + 1, tx),
        Key::Up => {
            if i == 0 && s.root.is_some() {
                tx.focus("doc-filter", true);
            } else {
                focus_row(s, i.saturating_sub(1), tx)
            }
        }
        Key::Home => focus_row(s, 0, tx),
        Key::End => focus_row(s, n - 1, tx),
        Key::PageDown => focus_row(s, i + 10, tx),
        Key::PageUp => focus_row(s, i.saturating_sub(10), tx),
        Key::Enter => activate_row(s, i, tx),
        Key::Text(t) if t == " " => activate_row(s, i, tx),
        Key::ContextMenu => open_row_menu(s, i, s.settings.sidebar_width - 20.0, 120.0 + i as f32 * ROW),
        Key::Function(10) if k.mods.shift => open_row_menu(s, i, s.settings.sidebar_width - 20.0, 120.0 + i as f32 * ROW),
        Key::Right if r.folder => {
            if !r.open {
                activate_row(s, i, tx)
            } else if s.rows.get(i + 1).is_some_and(|x| x.depth > r.depth) {
                focus_row(s, i + 1, tx)
            }
        }
        Key::Left if r.folder => {
            // While filtering, every folder with a match stays open.
            if r.open && s.filter.text.is_empty() {
                activate_row(s, i, tx)
            } else if let Some(p) = s.rows[..i].iter().rposition(|x| x.depth < r.depth) {
                focus_row(s, p, tx)
            }
        }
        Key::Text(t) if t.chars().count() == 1 && !t.trim().is_empty() => {
            let ch = t.to_lowercase();
            let hit = (i + 1..n).chain(0..i).find(|&j| s.rows[j].name.to_lowercase().starts_with(&ch));
            if let Some(j) = hit {
                focus_row(s, j, tx);
            }
        }
        _ => return false,
    }
    true
}

/// In the filter: Down goes into the list, Enter opens the first match, Esc clears.
fn on_filter_key(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    match k.key {
        Key::Down if !s.rows.is_empty() => {
            focus_row(s, 0, tx);
            tx.focus("doc-list", true);
        }
        Key::Enter => {
            if let Some(i) = s.rows.iter().position(|r| !r.folder) {
                activate_row(s, i, tx);
            }
        }
        Key::Escape if !s.filter.text.is_empty() => {
            s.filter = rune::TextEdit::new("");
            s.rebuild_rows();
        }
        Key::Escape => tx.focus("doc-list", true),
        _ => return false,
    }
    true
}

const EDGE: f32 = 5.0;

/// Drag the list's right edge to make it wider; double-click to reset it. A hairline to see,
/// wider to grab, blue while hovered.
pub fn edge(s: &State) -> El {
    let _ = s;
    el().key("sidebar-edge")
        .role("separator")
        .label("Resize the file list")
        .help("Drag to resize. Double-click to reset.")
        .w(EDGE)
        .h_full()
        .hover(Color { a: 0.55, ..ACCENT })
        .press_fill(ACCENT)
        .cursor(Cursor::ResizeEw)
        .focusable(true)
        .child(el().w(1.0).h_full().fill(LINE))
        .on_drag(|s: &mut State, d: &mut Drag, _: &mut Tx| {
            if d.phase == Phase::Down {
                d.data = s.settings.sidebar_width;
                if d.clicks == 2 {
                    s.settings.sidebar_width = SIDEBAR_WIDTH;
                    s.settings.save();
                }
                return;
            }
            s.settings.sidebar_width = (d.data + d.dx).clamp(180.0, 560.0).round();
            if d.phase == Phase::Up {
                s.settings.save();
            }
        })
        .on_key(|s: &mut State, k: &KeyEvent, _: &mut Tx| {
            let w = s.settings.sidebar_width;
            s.settings.sidebar_width = match k.key {
                Key::Left => (w - 20.0).max(180.0),
                Key::Right => (w + 20.0).min(560.0),
                _ => return false,
            };
            s.settings.save();
            true
        })
}
