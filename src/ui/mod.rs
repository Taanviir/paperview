//! The window: toolbar, file list, viewer, details panel, and what floats over them.

pub mod dialogs;
pub mod icons;
pub mod sidebar;
pub mod viewer;

use rune::tok::type_;
use rune::{Color, Cursor, Cx, El, Icon, TextStyle, Tx, col, el, row, text, text_input};
use rune_kit::{Button, ButtonVariant, ControlSize, Kit, Progress};

use crate::actions as act;
use crate::kinds::Kind;
use crate::state::*;

// Rune's light palette: its neutral greys and its blue accent.
pub const BG: Color = rgb(0xe9, 0xea, 0xee);
pub const BAR: Color = rgb(0xfa, 0xfa, 0xfb);
pub const LINE: Color = rgb(0xe1, 0xe2, 0xe6);
pub const INK: Color = rgb(0x1d, 0x1e, 0x22);
pub const MUTED: Color = rgb(0x68, 0x6a, 0x72);
pub const ACCENT: Color = rgb(0x3b, 0x7b, 0xe6);
pub const ACCENT_INK: Color = rgb(0x1f, 0x4f, 0xb3);
pub const HOVER: Color = rgba(0x1a, 0x1c, 0x26, 0.06);
pub const PRESSED: Color = rgba(0x3b, 0x7b, 0xe6, 0.13);
pub const DANGER: Color = rgb(0xd9, 0x38, 0x38);
pub const WHITE: Color = Color::WHITE;

/// A colour from sRGB bytes. Rune's `Color` holds linear light, so the bytes go through
/// the sRGB curve; `Color::srgb_u8` does the same but can't make constants.
pub const fn rgb(r: u8, g: u8, b: u8) -> Color {
    rgba(r, g, b, 1.0)
}

pub const fn rgba(r: u8, g: u8, b: u8, a: f32) -> Color {
    Color { r: SRGB_TO_LINEAR[r as usize], g: SRGB_TO_LINEAR[g as usize], b: SRGB_TO_LINEAR[b as usize], a }
}

#[rustfmt::skip]
const SRGB_TO_LINEAR: [f32; 256] = [0.0, 0.000303527, 0.000607054, 0.000910581, 0.00121411, 0.00151763, 0.00182116, 0.00212469, 0.00242822, 0.00273174, 0.00303527, 0.00334654, 0.00367651, 0.00402472, 0.00439144, 0.00477695, 0.00518152, 0.00560539, 0.00604883, 0.00651209, 0.00699541, 0.00749903, 0.00802319, 0.00856813, 0.00913406, 0.00972122, 0.0103298, 0.0109601, 0.0116122, 0.0122865, 0.012983, 0.0137021, 0.0144438, 0.0152085, 0.0159963, 0.0168074, 0.017642, 0.0185002, 0.0193824, 0.0202886, 0.021219, 0.0221739, 0.0231534, 0.0241576, 0.0251869, 0.0262412, 0.0273209, 0.028426, 0.0295568, 0.0307134, 0.031896, 0.0331048, 0.0343398, 0.0356013, 0.0368895, 0.0382044, 0.0395462, 0.0409152, 0.0423114, 0.043735, 0.0451862, 0.0466651, 0.0481718, 0.0497066, 0.0512695, 0.0528606, 0.0544803, 0.0561285, 0.0578054, 0.0595112, 0.0612461, 0.06301, 0.0648033, 0.0666259, 0.0684782, 0.0703601, 0.0722719, 0.0742136, 0.0761854, 0.0781874, 0.0802198, 0.0822827, 0.0843762, 0.0865005, 0.0886556, 0.0908417, 0.093059, 0.0953075, 0.0975873, 0.0998987, 0.102242, 0.104616, 0.107023, 0.109462, 0.111932, 0.114435, 0.116971, 0.119538, 0.122139, 0.124772, 0.127438, 0.130136, 0.132868, 0.135633, 0.138432, 0.141263, 0.144128, 0.147027, 0.14996, 0.152926, 0.155926, 0.158961, 0.162029, 0.165132, 0.168269, 0.171441, 0.174647, 0.177888, 0.181164, 0.184475, 0.187821, 0.191202, 0.194618, 0.198069, 0.201556, 0.205079, 0.208637, 0.212231, 0.215861, 0.219526, 0.223228, 0.226966, 0.23074, 0.234551, 0.238398, 0.242281, 0.246201, 0.250158, 0.254152, 0.258183, 0.262251, 0.266356, 0.270498, 0.274677, 0.278894, 0.283149, 0.287441, 0.291771, 0.296138, 0.300544, 0.304987, 0.309469, 0.313989, 0.318547, 0.323143, 0.327778, 0.332452, 0.337164, 0.341914, 0.346704, 0.351533, 0.3564, 0.361307, 0.366253, 0.371238, 0.376262, 0.381326, 0.386429, 0.391572, 0.396755, 0.401978, 0.40724, 0.412543, 0.417885, 0.423268, 0.42869, 0.434154, 0.439657, 0.445201, 0.450786, 0.456411, 0.462077, 0.467784, 0.473531, 0.47932, 0.48515, 0.491021, 0.496933, 0.502886, 0.508881, 0.514918, 0.520996, 0.527115, 0.533276, 0.539479, 0.545724, 0.552011, 0.55834, 0.564712, 0.571125, 0.57758, 0.584078, 0.590619, 0.597202, 0.603827, 0.610496, 0.617207, 0.62396, 0.630757, 0.637597, 0.64448, 0.651406, 0.658375, 0.665387, 0.672443, 0.679542, 0.686685, 0.693872, 0.701102, 0.708376, 0.715694, 0.723055, 0.730461, 0.73791, 0.745404, 0.752942, 0.760525, 0.768151, 0.775822, 0.783538, 0.791298, 0.799103, 0.806952, 0.814847, 0.822786, 0.83077, 0.838799, 0.846873, 0.854993, 0.863157, 0.871367, 0.879622, 0.887923, 0.896269, 0.904661, 0.913099, 0.921582, 0.930111, 0.938686, 0.947307, 0.955973, 0.964686, 0.973445, 0.982251, 0.991102, 1.0];

pub const SMALL: TextStyle = TextStyle::new(12.0, 400.0);
pub const BODY: TextStyle = type_::BODY;
pub const STRONG: TextStyle = TextStyle::new(13.0, 600.0);
pub const HEAD: TextStyle = TextStyle::new(15.0, 600.0);
/// Small grey capitals over a section: "DETAILS", "OUTLINE".
pub const CAPS: TextStyle = TextStyle::new(11.0, 600.0);

pub fn kit() -> Kit {
    Kit::neutral(false)
}

fn kit_button(key: &str, label: &str, variant: ButtonVariant, enabled: bool, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    Button::new(label.to_string())
        .variant(variant)
        .control_size(ControlSize::Small)
        .disabled(!enabled)
        .on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
        .build(&kit())
        .key(key.to_string())
}

/// A quiet button, for toolbars and lists.
pub fn button(key: &str, label: &str, enabled: bool, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    kit_button(key, label, ButtonVariant::Ghost, enabled, f)
}

/// An outlined button, for the secondary choices in dialogs and the empty window.
pub fn outline(key: &str, label: &str, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    kit_button(key, label, ButtonVariant::Outline, true, f)
}

/// The dialog's main action.
pub fn primary(key: &str, label: &str, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    kit_button(key, label, ButtonVariant::Submit, true, f)
}

/// An icon button. `pressed` shows a toggle that's on: its icon turns blue.
pub fn icon_button(key: &str, glyph: &'static Icon, help: &str, enabled: bool, pressed: bool, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    let color = if pressed { ACCENT } else if enabled { INK } else { MUTED };
    let b = el()
        .key(key.to_string())
        .role("button")
        .label(help.to_string())
        .help(help.to_string())
        .size(30.0, 28.0)
        .center()
        .radius(6.0)
        .child(rune::icon(glyph, 17.0).color(color).opacity(if enabled { 1.0 } else { 0.4 }));
    if enabled {
        b.hover(HOVER).press_fill(PRESSED).cursor(Cursor::Pointer).focusable(true).on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
    } else {
        b
    }
}

pub fn sep() -> El {
    el().w(1.0).h(20.0).fill(LINE).mx(6.0)
}

/// A text box, its text centred in its height.
pub fn field(key: &str, edit: &rune::TextEdit, placeholder: &str, lens: fn(&mut State) -> Option<&mut rune::TextEdit>) -> El {
    text_input(edit, BODY)
        .key(key.to_string())
        .placeholder(placeholder.to_string(), MUTED)
        .align_y(rune::Align::Center)
        .h(30.0)
        .px(9.0)
        .radius(7.0)
        .fill(WHITE)
        .border(1.0, LINE)
        .focus_border(ACCENT)
        .color(INK)
        .on_edit_opt(lens)
}

/// A key cap, as in the shortcuts list and the palettes' footers.
pub fn kbd(k: &str) -> El {
    el().px(6.0).h(20.0).min_w(20.0).center().radius(4.0).fill(WHITE).border_sides([1.0, 1.0, 2.0, 1.0], LINE)
        .child(text(k.to_string()).font(TextStyle::new(11.0, 500.0)).color(INK))
}

pub fn view(s: &State, cx: &mut Cx<State>) -> El {
    let presenting = s.presenting;
    let mut body = row().w_full().grow(1.0).min_h(0.0);
    if !presenting {
        body = body.child(sidebar::view(s, cx));
    }
    let mut viewer = col().key("viewer-host").grow(1.0).h_full().min_w(0.0).child(viewer::view(s, cx));
    if s.busy > 0 {
        // A sweep along the top of the viewer while a file or folder takes a moment.
        viewer = viewer.child(el().key("busy").absolute(0.0, 0.0).w_full().child(Progress::new(None).height(2.0).color(ACCENT).track_color(Color::TRANSPARENT).build(&kit())));
    }
    if s.dragging_over {
        viewer = viewer.child(el().key("drop-outline").absolute(8.0, 8.0).w_full().h_full().mr(16.0).mb(16.0).radius(10.0).border(2.5, ACCENT).border_dash(8.0, 6.0));
    }
    body = body.child(viewer);
    if !presenting && let Some(info) = &s.info {
        body = body.child(info_panel(s, info));
    }
    let mut root = col()
        .w_full()
        .h_full()
        .fill(BG)
        .on_drop_hover(|s: &mut State, over: bool, _: &mut Tx| s.dragging_over = over)
        .on_drop_files(|s: &mut State, paths: &[std::path::PathBuf], tx: &mut Tx| {
            s.dragging_over = false;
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
    if !presenting && let Some(bar) = item_bar(s) {
        layer.push(bar);
    }
    if !presenting && let Some(f) = &s.find {
        layer.push(find_bar(s, f));
    }
    if let Some((msg, until)) = &s.toast
        && *until > s.now
    {
        layer.push(toast(msg));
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
        .child(icon_button("btn-sidebar", &icons::SIDEBAR, "Show or hide the file list (Ctrl+B)", true, !s.settings.sidebar_hidden, |s, _| {
            s.settings.sidebar_hidden = !s.settings.sidebar_hidden;
            s.settings.save();
        }))
        .child(icon_button("btn-cards", &icons::GRID, "Card view of the folder (Ctrl+G)", true, false, act::open_cards))
        .child(sep())
        .child(button("btn-open", "Open", true, act::open_dialog).help("Open a file (Ctrl+O)"))
        .child(button("btn-open-folder", "Open folder", true, act::open_folder_dialog).help("Open a folder and its subfolders (Ctrl+Shift+O)"));
    if !s.wsl_distros.is_empty() {
        bar = bar.child(button("btn-wsl", "WSL", true, act::open_wsl).help("Open a folder in WSL (Ctrl+L)"));
    }
    bar = bar
        .child(sep())
        .child(icon_button("btn-prev", &icons::ARROW_LEFT, "Previous file in the list (Left arrow)", prev.is_some(), false, |s, tx| act::step_file(s, -1, tx)))
        .child(icon_button("btn-next", &icons::ARROW_RIGHT, "Next file in the list (Right arrow)", next.is_some(), false, |s, tx| act::step_file(s, 1, tx)));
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
        bar = bar.child(primary("btn-release", &label, |s, tx| {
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
                    .h(28.0)
                    .border(1.0, ACCENT)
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
            bar = bar.child(quiet_button("btn-page", &label, MUTED, |s, tx| ask_page(s, tx)).help("Go to page (Ctrl+Shift+G)"));
        }
    }
    // The zoom shows blue while the file is fitted to the window.
    let zoom = format!("{}%", (s.z() * 100.0).round());
    let zoom_color = if !loaded { MUTED } else if s.fit { ACCENT } else { MUTED };
    let mut fit = quiet_button("btn-fit", &zoom, zoom_color, |s, tx| if s.fit { s.zoom_by_hand(1.0, None, tx) } else { s.fit(tx) })
        .help(if s.fit { "Fitted to the window. Click for actual size (Ctrl+1)" } else { "Fit to the window (Ctrl+0)" })
        .w(58.0)
        .justify_center();
    if !loaded {
        fit = fit.opacity(0.4);
    }
    bar.child(sep())
        .child(icon_button("btn-zoom-out", &icons::MINUS, "Zoom out (Ctrl+-)", loaded, false, |s, tx| s.zoom_step(-0.1, tx)))
        .child(fit)
        .child(icon_button("btn-zoom-in", &icons::PLUS, "Zoom in (Ctrl+=)", loaded, false, |s, tx| s.zoom_step(0.1, tx)))
        .child(sep())
        .child(icon_button("btn-info", &icons::INFO_PANEL, "Details and outline (Ctrl+I)", true, s.settings.info_shown, |s, _| {
            let shown = !s.settings.info_shown;
            act::set_info(s, shown);
        }))
        .child(icon_button("btn-keys", &icons::HELP, "Keyboard shortcuts (F1)", true, false, |s, _| s.modal = Some(Modal::Keys)))
}

/// A text button in a given colour, with digits of equal width: the zoom and page counters.
pub fn quiet_button(key: &str, label: &str, color: Color, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    el().key(key.to_string())
        .role("button")
        .label(label.to_string())
        .h(28.0)
        .px(8.0)
        .items_center()
        .radius(6.0)
        .hover(HOVER)
        .press_fill(PRESSED)
        .cursor(Cursor::Pointer)
        .focusable(true)
        .on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
        .child(text(label.to_string()).font(BODY.features("'tnum' 1")).color(color))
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

const SWATCHES: [[u8; 3]; 5] = [[0x11, 0x11, 0x11], [0x1a, 0x2b, 0x6d], [0xc0, 0x20, 0x20], [0x1d, 0x6b, 0x35], [0x6b, 0x2f, 0xa8]];

fn floating(key: &str) -> El {
    row().key(key.to_string())
        .gap(8.0)
        .items_center()
        .px(10.0)
        .h(42.0)
        .radius(10.0)
        .fill(WHITE)
        .border(1.0, LINE)
        .shadow(4.0, 18.0, rgba(0, 0, 0, 0.14))
}

/// The bar for the selected item, at the top of the page: size and colour for text, and
/// copying onto every page.
fn item_bar(s: &State) -> Option<El> {
    let id = s.selected?;
    let st = s.stamp(id)?;
    let pages = s.doc.as_ref().map(|d| d.pages().len()).unwrap_or(0);
    let mut bar = floating("text-bar");
    let mut picker = None;
    if let StampKind::Text { color, .. } = &st.kind {
        let color = *color;
        bar = bar.child(text("Size").font(SMALL).color(MUTED));
        bar = bar.child(
            field("text-size", &s.size_edit, "", |s| Some(&mut s.size_edit))
                .w(52.0)
                .h(28.0)
                .on_input_change(|s: &mut State, _: &mut Tx| {
                    if let Ok(v) = s.size_edit.text.trim().parse::<f32>()
                        && (6.0..=72.0).contains(&v)
                    {
                        set_text_style(s, Some(v), None);
                    }
                })
                .on_input_key(|s: &mut State, k: &rune::KeyEvent, _: &mut Tx| {
                    let size = s.size_edit.text.trim().parse::<f32>().unwrap_or(s.settings.text_size);
                    let v = match k.key {
                        rune::Key::Up => size + 1.0,
                        rune::Key::Down => size - 1.0,
                        _ => return false,
                    }
                    .clamp(6.0, 72.0);
                    s.size_edit = rune::TextEdit::new(format!("{v}"));
                    set_text_style(s, Some(v), None);
                    true
                }),
        );
        bar = bar.child(sep()).child(text("Color").font(SMALL).color(MUTED));
        for (i, c) in SWATCHES.into_iter().enumerate() {
            bar = bar.child(swatch(&format!("text-color-{i}"), c, color == c, move |s: &mut State| set_text_style(s, None, Some(c))));
        }
        // Any other colour, from a picker under the bar.
        let custom = !SWATCHES.contains(&color);
        bar = bar.child(
            el().key("text-color-more")
                .role("button")
                .label("More colours")
                .help("More colours")
                .size(22.0, 22.0)
                .radius(11.0)
                .fill(if custom { rgb(color[0], color[1], color[2]) } else { WHITE })
                .border(if custom || s.color_open { 2.0 } else { 1.0 }, if custom || s.color_open { ACCENT } else { LINE })
                .center()
                .cursor(Cursor::Pointer)
                .focusable(true)
                .on_press(|s: &mut State| s.color_open = !s.color_open)
                .child(if custom { el() } else { rune::icon(&icons::PLUS, 13.0).color(MUTED) }),
        );
        if s.color_open {
            let hsv = rune_kit::Hsv::from_srgb8(color);
            picker = Some(
                el().key("color-popover").padding(10.0).radius(10.0).fill(WHITE).border(1.0, LINE).shadow(6.0, 22.0, rgba(0, 0, 0, 0.16))
                    .modal(true, |s: &mut State| s.color_open = false)
                    .child(rune_kit::ColorPicker::new(hsv).on_change(|s: &mut State, hsv: rune_kit::Hsv, _: &mut Tx| set_text_style(s, None, Some(hsv.to_srgb8()))).build(&kit())),
            );
        }
    }
    if pages >= 2 {
        if matches!(st.kind, StampKind::Text { .. }) {
            bar = bar.child(sep());
        }
        bar = bar.child(outline("btn-every", "On every page", act::copy_to_every_page).help("Put a copy at the same spot on every other page"));
    }
    let mut host = col().key("text-bar-host").absolute(0.0, 52.0).w_full().items_center().gap(6.0).child(bar);
    if let Some(p) = picker {
        host = host.child(p);
    }
    Some(host)
}

fn swatch(key: &str, c: [u8; 3], on: bool, f: impl Fn(&mut State) + 'static) -> El {
    el().key(key.to_string())
        .role("radio")
        .label(format!("#{:02x}{:02x}{:02x}", c[0], c[1], c[2]))
        .checked(on)
        .size(22.0, 22.0)
        .radius(11.0)
        .border(if on { 2.0 } else { 0.0 }, ACCENT)
        .center()
        .cursor(Cursor::Pointer)
        .focusable(true)
        .on_press(f)
        .child(el().size(16.0, 16.0).radius(8.0).fill(rgb(c[0], c[1], c[2])))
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
    let none = typed && n == 0;
    let count = if !typed {
        String::new()
    } else if none {
        "No matches".into()
    } else {
        format!("{} of {n}{}", f.index.map(|i| i + 1).unwrap_or(0), if n >= 5000 { "+" } else { "" })
    };
    let _ = s;
    let bar = floating("find-bar")
        .role("search")
        .gap(2.0)
        .pl(10.0)
        .pr(4.0)
        .child(rune::icon(&icons::SEARCH, 15.0).color(MUTED))
        .child(
            text_input(&f.input, BODY)
                .key("find-input")
                .placeholder("Find in document", MUTED)
                .align_y(rune::Align::Center)
                .w(210.0)
                .h(30.0)
                .px(6.0)
                .color(INK)
                .on_edit_opt(|s: &mut State| s.find.as_mut().map(|f| &mut f.input))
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
        .child(text(count).font(SMALL.features("'tnum' 1")).color(if none { DANGER } else { MUTED }).min_w(74.0).align(rune::Align::End).pr(6.0))
        .child(icon_button("find-prev", &icons::ARROW_UP, "Previous match (Shift+Enter)", n > 0, false, |s, tx| act::step_find(s, -1, tx)))
        .child(icon_button("find-next", &icons::ARROW_DOWN, "Next match (Enter)", n > 0, false, |s, tx| act::step_find(s, 1, tx)))
        .child(icon_button("find-close", &icons::CLOSE, "Close (Esc)", true, false, |s, _| s.find = None));
    col().key("find-host").absolute(0.0, 52.0).w_full().items_end().pr(22.0).child(bar)
}

fn toast(msg: &str) -> El {
    col().key("toast-host").absolute(0.0, 0.0).w_full().h_full().justify_end().items_center().pb(20.0).child(
        el().key("toast")
            .role("status")
            .px(16.0)
            .py(9.0)
            .radius(9.0)
            .max_w(560.0)
            .fill(rgb(0x2a, 0x2b, 0x30))
            .shadow(4.0, 16.0, rgba(0, 0, 0, 0.2))
            .child(text(msg.to_string()).font(BODY).color(WHITE).wrap()),
    )
}

pub fn caps(t: &str) -> El {
    text(t.to_uppercase()).font(CAPS.features("'case' 1")).color(MUTED)
}

fn info_panel(s: &State, info: &InfoPanel) -> El {
    // Label left, value right, as a two-column list.
    let section = |title: &str, rows: &[(String, String)]| -> Option<El> {
        let filled: Vec<&(String, String)> = rows.iter().filter(|(_, v)| !v.is_empty()).collect();
        if filled.is_empty() {
            return None;
        }
        let mut c = col().gap(7.0).mt(14.0).child(text(title.to_string()).font(STRONG).color(INK));
        for (k, v) in filled {
            c = c.child(
                row().gap(10.0).items_start()
                    .child(text(k.clone()).font(BODY).color(MUTED).w(88.0).shrink().wrap())
                    .child(text(v.clone()).font(BODY).color(INK).wrap_anywhere().selectable(true).grow(1.0).shrink().min_w(0.0).w(0.0)),
            );
        }
        Some(c)
    };
    let mut body = col().px(14.0).pb(20.0);
    if s.doc.is_none() {
        body = body.child(text("No file is open.").font(BODY).color(MUTED).mt(12.0));
    }
    for e in [section("File", &info.rows), section("Document", &info.doc_rows)].into_iter().flatten() {
        body = body.child(e);
    }
    let outline = s.doc.as_ref().map(|d| d.loaded.outline.clone()).unwrap_or_default();
    if !outline.is_empty() {
        body = body.child(caps("Outline").mt(18.0).mb(4.0));
        for (i, h) in outline.into_iter().enumerate() {
            let title = h.title.clone();
            let top = h.level == 1;
            body = body.child(
                el().key(format!("outline-{i}"))
                    .role("link")
                    .label(title.clone())
                    .w_full()
                    .pl(8.0 + (h.level.saturating_sub(1)) as f32 * 14.0)
                    .pr(8.0)
                    .h(28.0)
                    .items_center()
                    .radius(6.0)
                    .hover(HOVER)
                    .press_fill(PRESSED)
                    .cursor(Cursor::Pointer)
                    .focusable(true)
                    .on_press(move |s: &mut State, tx: &mut Tx| viewer::go_to_heading(s, &h, tx))
                    .child(text(title).font(if top { STRONG } else { BODY }).color(INK).truncate()),
            );
        }
    }
    col()
        .key("info-panel")
        .role("complementary")
        .label("Details and outline")
        .w(280.0)
        .h_full()
        .min_h(0.0)
        .fill(BAR)
        .border_sides([0.0, 0.0, 0.0, 1.0], LINE)
        .child(row().h(40.0).pl(14.0).pr(6.0).items_center().justify_between().child(caps("Details")).child(icon_button(
            "info-close",
            &icons::CLOSE,
            "Close (Ctrl+I)",
            true,
            false,
            |s, _| act::set_info(s, false),
        )))
        .child(col().w_full().grow(1.0).min_h(0.0).scroll(rune::ScrollSpec::default()).child(body))
}
