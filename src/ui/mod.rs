//! The window: toolbar, file list, viewer, details panel, and what floats over them.

pub mod dialogs;
pub mod sidebar;
pub mod viewer;

use rune::tok::type_;
use rune::{Color, Cursor, Cx, El, TextStyle, Tx, col, el, row, text, text_input};

use crate::actions as act;
use crate::kinds::Kind;
use crate::state::*;

// Paperview's own palette, from its stylesheet.
pub const BG: Color = rgb(0xe8, 0xe8, 0xea);
pub const BAR: Color = rgb(0xf7, 0xf7, 0xf8);
pub const LINE: Color = rgb(0xd4, 0xd4, 0xd8);
pub const INK: Color = rgb(0x1c, 0x1c, 0x1f);
pub const MUTED: Color = rgb(0x6b, 0x6b, 0x73);
pub const ACCENT: Color = rgb(0x2f, 0x6f, 0xe4);
pub const HOVER: Color = Color { r: 0.0, g: 0.0, b: 0.0, a: 0.06 };
pub const PRESSED: Color = Color { r: 0.18, g: 0.43, b: 0.89, a: 0.14 };
pub const WHITE: Color = Color::WHITE;

pub const fn rgb(r: u8, g: u8, b: u8) -> Color {
    Color { r: r as f32 / 255.0, g: g as f32 / 255.0, b: b as f32 / 255.0, a: 1.0 }
}

pub const SMALL: TextStyle = TextStyle::new(12.0, 400.0);
pub const BODY: TextStyle = type_::BODY;
pub const STRONG: TextStyle = TextStyle::new(13.0, 600.0);
pub const HEAD: TextStyle = TextStyle::new(15.0, 600.0);

/// A toolbar or dialog button.
pub fn button(key: &str, label: &str, enabled: bool, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    let b = el()
        .key(key.to_string())
        .role("button")
        .label(label.to_string())
        .h(28.0)
        .px(10.0)
        .items_center()
        .radius(6.0)
        .child(text(label.to_string()).font(BODY).color(if enabled { INK } else { MUTED }).opacity(if enabled { 1.0 } else { 0.5 }));
    if enabled {
        b.hover(HOVER).cursor(Cursor::Pointer).focusable(true).on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
    } else {
        b
    }
}

pub fn primary(key: &str, label: &str, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    el().key(key.to_string())
        .role("button")
        .label(label.to_string())
        .h(30.0)
        .px(14.0)
        .items_center()
        .radius(6.0)
        .fill(ACCENT)
        .cursor(Cursor::Pointer)
        .focusable(true)
        .on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
        .child(text(label.to_string()).font(STRONG).color(WHITE))
}

pub fn icon_button(key: &str, glyph: &str, help: &str, enabled: bool, pressed: bool, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    let b = el()
        .key(key.to_string())
        .role("button")
        .label(help.to_string())
        .help(help.to_string())
        .size(30.0, 28.0)
        .center()
        .radius(6.0)
        .fill(if pressed { PRESSED } else { Color::TRANSPARENT })
        .child(text(glyph.to_string()).font(TextStyle::new(15.0, 500.0)).color(if enabled { INK } else { MUTED }).opacity(if enabled { 1.0 } else { 0.45 }));
    if enabled {
        b.hover(HOVER).cursor(Cursor::Pointer).focusable(true).on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
    } else {
        b
    }
}

pub fn sep() -> El {
    el().w(1.0).h(20.0).fill(LINE).mx(4.0)
}

pub fn field(key: &str, edit: &rune::TextEdit, placeholder: &str, lens: fn(&mut State) -> Option<&mut rune::TextEdit>) -> El {
    text_input(edit, BODY)
        .key(key.to_string())
        .placeholder(placeholder.to_string(), MUTED)
        .h(30.0)
        .px(8.0)
        .radius(6.0)
        .fill(WHITE)
        .border(1.0, LINE)
        .color(INK)
        .on_edit_opt(lens)
}

pub fn view(s: &State, cx: &mut Cx<State>) -> El {
    let presenting = s.presenting;
    let mut body = row().w_full().grow(1.0).min_h(0.0);
    if !presenting && !s.settings.sidebar_hidden {
        body = body.child(sidebar::view(s, cx)).child(sidebar::edge(s));
    }
    body = body.child(viewer::view(s, cx));
    if !presenting && let Some(info) = &s.info {
        body = body.child(info_panel(s, info));
    }
    let mut root = col().w_full().h_full().fill(BG).on_drop_files(|s: &mut State, paths: &[std::path::PathBuf], tx: &mut Tx| {
        // A supported file in the drop wins; else whatever came first.
        let all: Vec<String> = paths.iter().map(|p| p.to_string_lossy().to_string()).collect();
        let pick = all.iter().find(|p| crate::kinds::kind_of(p).is_some()).or(all.first()).cloned();
        if let Some(p) = pick {
            act::open_any(s, p, tx);
        }
    });
    if !presenting {
        root = root.child(toolbar(s));
    }
    root = root.child(body);
    let mut layer: Vec<El> = Vec::new();
    if let Some(bar) = item_bar(s) {
        layer.push(bar);
    }
    if let Some(f) = &s.find {
        layer.push(find_bar(s, f));
    }
    if let Some((msg, until)) = &s.toast
        && *until > s.now
    {
        layer.push(toast(msg));
    }
    if s.busy > 0 {
        layer.push(el().key("busy").absolute(0.0, if presenting { 0.0 } else { 44.0 }).w_full().h(2.0).fill(ACCENT).opacity(0.8));
    }
    if let Some(m) = &s.menu {
        layer.push(dialogs::menu(s, m));
    }
    if let Some(m) = &s.modal {
        layer.push(dialogs::modal(s, m, cx));
    }
    layer.into_iter().fold(root, |r, e| r.child(e))
}

fn toolbar(s: &State) -> El {
    let doc = s.doc.as_ref();
    let kind = s.kind();
    let loaded = doc.is_some();
    let (prev, next) = s.neighbours();
    let mut bar = row()
        .key("toolbar")
        .w_full()
        .h(44.0)
        .px(8.0)
        .gap(2.0)
        .items_center()
        .fill(BAR)
        .border_sides([0.0, 0.0, 1.0, 0.0], LINE)
        .child(icon_button("btn-sidebar", "◧", "Show or hide the file list (Ctrl+B)", true, !s.settings.sidebar_hidden, |s, _| {
            s.settings.sidebar_hidden = !s.settings.sidebar_hidden;
            s.settings.save();
        }))
        .child(icon_button("btn-cards", "▦", "Card view of the folder (Ctrl+G)", true, false, act::open_cards))
        .child(sep())
        .child(button("btn-open", "Open", true, act::open_dialog).help("Open a file (Ctrl+O)"))
        .child(button("btn-open-folder", "Open folder", true, act::open_folder_dialog).help("Open a folder and its subfolders (Ctrl+Shift+O)"));
    if !s.wsl_distros.is_empty() {
        bar = bar.child(button("btn-wsl", "WSL", true, act::open_wsl).help("Open a folder in WSL (Ctrl+L)"));
    }
    bar = bar
        .child(sep())
        .child(icon_button("btn-prev", "←", "Previous file in the list (Left arrow)", prev.is_some(), false, |s, tx| act::step_file(s, -1, tx)))
        .child(icon_button("btn-next", "→", "Next file in the list (Right arrow)", next.is_some(), false, |s, tx| act::step_file(s, 1, tx)));
    let k = kind.unwrap_or(Kind::Docx);
    if !loaded || k.can_sign() {
        bar = bar
            .child(sep())
            .child(button("btn-sign", "Signature", loaded, act::open_signature).help("Add a signature"))
            .child(button("btn-text", "Text", loaded, act::add_text).help("Add text"))
            .child(button("btn-date", "Date", loaded, |s, _| act::add_date(s)).help("Add today's date"));
    }
    if !loaded || k.save_label().is_some() || k.can_print() {
        bar = bar.child(sep());
        if let Some(label) = kind.and_then(|k| k.save_label()).or((!loaded).then_some("Save DOCX")) {
            bar = bar.child(button("btn-save", label, loaded, act::save).help(format!("{label} (Ctrl+S)")));
        }
        bar = bar.child(button("btn-pdf", "Export PDF", loaded, act::export_pdf).help("Export PDF (Ctrl+E)"));
    }
    if kind == Some(Kind::Html) {
        bar = bar.child(sep()).child(button("btn-browser", "Open in browser", true, |s, tx| {
            if let Some(p) = s.path().map(String::from) {
                act::open_default(s, &p, tx);
            }
        }));
    }
    bar = bar.child(el().grow(1.0));
    if let Some(v) = &s.release {
        let label = format!("Paperview RS {v} is out");
        bar = bar.child(button("btn-release", &label, true, |s, tx| {
            let _ = tx.open_url("https://github.com/Taanviir/paperview-rs/releases/latest");
            s.release = None;
        }));
    }
    let pages = doc.map(|d| d.pages().len()).unwrap_or(0);
    if pages > 1 {
        if let Some(input) = &s.page_input {
            bar = bar.child(
                field("page-input", input, "", |s| s.page_input.as_mut())
                    .w(64.0)
                    .on_submit(|s: &mut State, tx: &mut Tx| {
                        let n = s.page_input.take().and_then(|e| e.text.trim().parse::<usize>().ok()).unwrap_or(1);
                        let total = s.doc.as_ref().map(|d| d.pages().len()).unwrap_or(1);
                        s.go_to_page(n.clamp(1, total) - 1, tx);
                    })
                    .on_escape(|s: &mut State, _: &mut Tx| s.page_input = None)
                    .on_focus_lost(|s: &mut State, _: &mut Tx| s.page_input = None),
            );
        } else {
            let label = format!("{} {} of {pages}", page_label(kind), s.visible_page() + 1);
            bar = bar.child(button("btn-page", &label, true, |s, tx| ask_page(s, tx)).help("Go to page (Ctrl+Shift+G)"));
        }
    }
    let zoom = format!("{}%", (s.z() * 100.0).round());
    bar.child(sep())
        .child(icon_button("btn-zoom-out", "−", "Zoom out (Ctrl+-)", loaded, false, |s, tx| s.zoom_step(-0.1, tx)))
        .child(
            button("btn-fit", &zoom, loaded, |s, tx| if s.fit { s.zoom_by_hand(1.0, None, tx) } else { s.fit(tx) })
                .help("Fit to the window (Ctrl+0)")
                .w(58.0)
                .justify_center(),
        )
        .child(icon_button("btn-zoom-in", "+", "Zoom in (Ctrl+=)", loaded, false, |s, tx| s.zoom_step(0.1, tx)))
        .child(sep())
        .child(icon_button("btn-info", "◫", "Details and outline (Ctrl+I)", true, s.settings.info_shown, |s, _| {
            let shown = !s.settings.info_shown;
            act::set_info(s, shown);
        }))
        .child(icon_button("btn-keys", "?", "Keyboard shortcuts (F1)", true, false, |s, _| s.modal = Some(Modal::Keys)))
}

pub fn ask_page(s: &mut State, tx: &mut Tx) {
    if s.doc.as_ref().map(|d| d.pages().len()).unwrap_or(0) < 2 {
        return;
    }
    let n = (s.visible_page() + 1).to_string();
    let len = n.len();
    let mut e = rune::TextEdit::new(n);
    e.set_selection(0, len);
    s.page_input = Some(e);
    tx.focus_when_shown("page-input", false);
}

/// The bar for the selected item: size and colour for text, and copying onto every page.
fn item_bar(s: &State) -> Option<El> {
    let id = s.selected?;
    let st = s.stamp(id)?;
    let pages = s.doc.as_ref().map(|d| d.pages().len()).unwrap_or(0);
    let mut bar = row().key("text-bar").gap(8.0).items_center().px(12.0).h(44.0).radius(10.0).fill(WHITE).border(1.0, LINE).shadow(4.0, 16.0, Color { r: 0.0, g: 0.0, b: 0.0, a: 0.15 });
    if let StampKind::Text { size, color, .. } = &st.kind {
        let size = *size;
        bar = bar
            .child(text("Size").font(SMALL).color(MUTED))
            .child(icon_button("text-smaller", "−", "Smaller", size > 6.0, false, move |s, _| set_text_style(s, Some((size - 1.0).max(6.0)), None)))
            .child(text(format!("{}", size.round())).font(BODY).color(INK).w(24.0).align(rune::Align::Center))
            .child(icon_button("text-bigger", "+", "Bigger", size < 72.0, false, move |s, _| set_text_style(s, Some((size + 1.0).min(72.0)), None)))
            .child(sep())
            .child(text("Color").font(SMALL).color(MUTED));
        for (i, c) in [[0x11, 0x11, 0x11], [0x1a, 0x2b, 0x6d], [0xc0, 0x20, 0x20], [0x1d, 0x6b, 0x35]].into_iter().enumerate() {
            let on = *color == c;
            bar = bar.child(
                el().key(format!("text-color-{i}"))
                    .role("radio")
                    .label(["Black", "Blue", "Red", "Green"][i])
                    .checked(on)
                    .size(20.0, 20.0)
                    .radius(10.0)
                    .fill(rgb(c[0], c[1], c[2]))
                    .border(if on { 2.0 } else { 1.0 }, if on { ACCENT } else { LINE })
                    .cursor(Cursor::Pointer)
                    .focusable(true)
                    .on_press(move |s: &mut State| set_text_style(s, None, Some(c))),
            );
        }
    }
    if pages >= 2 {
        bar = bar.child(button("btn-every", "On every page", true, act::copy_to_every_page).help("Put a copy at the same spot on every other page"));
    }
    Some(col().key("text-bar-host").absolute(0.0, 0.0).w_full().h_full().justify_end().items_center().pb(20.0).child(bar))
}

fn set_text_style(s: &mut State, size: Option<f32>, color: Option<[u8; 3]>) {
    let Some(id) = s.selected else { return };
    if let Some(st) = s.stamp_mut(id)
        && let StampKind::Text { size: sz, color: c, text } = &mut st.kind
    {
        if let Some(v) = size {
            *sz = v;
        }
        if let Some(v) = color {
            *c = v;
        }
        let (w, h) = crate::textpng::measure(text, *sz);
        st.w = w;
        st.h = h;
    }
    if let Some(v) = size {
        s.settings.text_size = v;
    }
    if let Some(v) = color {
        s.settings.text_color = v;
    }
    s.settings.save();
}

fn find_bar(s: &State, f: &Find) -> El {
    let n = f.matches.len();
    let typed = !f.input.text.is_empty();
    let count = if !typed {
        String::new()
    } else if n == 0 {
        "No matches".into()
    } else {
        format!("{} of {n}{}", f.index.map(|i| i + 1).unwrap_or(0), if n >= 5000 { "+" } else { "" })
    };
    let _ = s;
    let bar = row()
        .key("find-bar")
        .role("search")
        .gap(4.0)
        .items_center()
        .padding(6.0)
        .radius(8.0)
        .fill(WHITE)
        .border(1.0, if typed && n == 0 { rgb(0xc0, 0x20, 0x20) } else { LINE })
        .shadow(4.0, 16.0, Color { r: 0.0, g: 0.0, b: 0.0, a: 0.15 })
        .child(
            field("find-input", &f.input, "Find in document", |s| s.find.as_mut().map(|f| &mut f.input))
                .w(220.0)
                .on_input_change(|s: &mut State, tx: &mut Tx| act::run_find(s, tx))
                .on_input_key(|s: &mut State, k: &rune::KeyEvent, tx: &mut Tx| match k.key {
                    rune::Key::Enter => {
                        act::step_find(s, if k.mods.shift { -1 } else { 1 }, tx);
                        true
                    }
                    rune::Key::Escape => {
                        s.find = None;
                        true
                    }
                    _ => false,
                }),
        )
        .child(text(count).font(SMALL).color(MUTED).min_w(70.0))
        .child(icon_button("find-prev", "↑", "Previous match (Shift+Enter)", n > 0, false, |s, tx| act::step_find(s, -1, tx)))
        .child(icon_button("find-next", "↓", "Next match (Enter)", n > 0, false, |s, tx| act::step_find(s, 1, tx)))
        .child(icon_button("find-close", "×", "Close (Esc)", true, false, |s, _| s.find = None));
    col().key("find-host").absolute(0.0, 52.0).w_full().items_end().pr(24.0).child(bar)
}

fn toast(msg: &str) -> El {
    col().key("toast-host")
        .absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .justify_end()
        .items_center()
        .pb(76.0)
        
        .child(
            el().key("toast")
                .role("status")
                .px(14.0)
                .py(9.0)
                .radius(8.0)
                .max_w(520.0)
                .fill(rgb(0x2a, 0x2a, 0x2e))
                .child(text(msg.to_string()).font(BODY).color(WHITE).wrap()),
        )
}

fn info_panel(s: &State, info: &InfoPanel) -> El {
    let section = |title: &str, rows: &[(String, String)]| -> Vec<El> {
        let filled: Vec<&(String, String)> = rows.iter().filter(|(_, v)| !v.is_empty()).collect();
        if filled.is_empty() {
            return Vec::new();
        }
        let mut out = vec![text(title.to_string()).font(STRONG).color(INK).mt(8.0)];
        for (k, v) in filled {
            out.push(col().gap(1.0).child(text(k.clone()).font(SMALL).color(MUTED)).child(text(v.clone()).font(BODY).color(INK).wrap()));
        }
        out
    };
    let mut panel = col()
        .key("info-panel")
        .role("complementary")
        .label("Details and outline")
        .w(260.0)
        .h_full()
        .min_h(0.0)
        .fill(BAR)
        .border_sides([0.0, 0.0, 0.0, 1.0], LINE)
        .child(
            row().h(40.0).px(12.0).items_center().justify_between().child(text("Details").font(HEAD).color(INK)).child(icon_button(
                "info-close",
                "×",
                "Close (Ctrl+I)",
                true,
                false,
                |s, _| act::set_info(s, false),
            )),
        );
    let mut body = col().gap(6.0).px(12.0).pb(16.0);
    if s.doc.is_none() {
        body = body.child(text("No file is open.").font(BODY).color(MUTED));
    }
    for e in section("File", &info.rows).into_iter().chain(section("Document", &info.doc_rows)) {
        body = body.child(e);
    }
    let outline = s.doc.as_ref().map(|d| d.loaded.outline.clone()).unwrap_or_default();
    if !outline.is_empty() {
        body = body.child(text("Outline").font(HEAD).color(INK).mt(12.0));
        for (i, h) in outline.into_iter().enumerate() {
            let title = h.title.clone();
            body = body.child(
                el().key(format!("outline-{i}"))
                    .role("link")
                    .label(title.clone())
                    .pl(4.0 + (h.level.saturating_sub(1)) as f32 * 12.0)
                    .py(4.0)
                    .radius(4.0)
                    .hover(HOVER)
                    .cursor(Cursor::Pointer)
                    .focusable(true)
                    .on_press(move |s: &mut State, tx: &mut Tx| viewer::go_to_heading(s, &h, tx))
                    .child(text(title).font(SMALL).color(INK).truncate()),
            );
        }
    }
    panel = panel.child(col().w_full().grow(1.0).min_h(0.0).scroll(rune::ScrollSpec::default()).child(body));
    panel
}
