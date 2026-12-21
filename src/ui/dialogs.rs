//! Dialogs and menus: signature pad, Open panel, quick open, card view, rename, hidden
//! folders, shortcuts, unsaved items, links, and the right-click menus.

use rune::{Color, Cursor, Cx, Drag, El, Key, KeyEvent, LineCap, Phase, Shape, SurfaceFit, Tx, canvas, col, el, row, text};

use super::*;
use crate::actions as act;
use crate::kinds::kind_of;
use crate::state::*;

const SCRIM: Color = rgba(0x0e, 0x10, 0x16, 0.36);
const SHADOW: Color = rgba(0, 0, 0, 0.22);

fn close(s: &mut State) {
    s.modal = None;
}

/// A dialog over a dimmed window. The dimming is its own layer under the dialog, so the
/// dialog itself is never dimmed.
fn overlay(key: &str, panel: El, top: Option<f32>) -> El {
    let mut host = col().absolute(0.0, 0.0).w_full().h_full().padding(24.0).items_center();
    host = match top {
        Some(t) => host.pt(t),
        None => host.justify_center(),
    };
    el().key(key.to_string())
        .absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .child(el().key(format!("{key}-scrim")).absolute(0.0, 0.0).w_full().h_full().fill(SCRIM))
        .child(host.child(panel))
}

fn panel(key: &str, title: &str, width: f32, dismiss: fn(&mut State)) -> El {
    let p = col()
        .key(format!("{key}-panel"))
        .role("dialog")
        .label(title.to_string())
        .w(width)
        .max_w_full()
        .max_h_full()
        .padding(20.0)
        .gap(12.0)
        .radius(12.0)
        .fill(WHITE)
        .border(1.0, LINE)
        .shadow(12.0, 40.0, SHADOW)
        .modal(true, dismiss);
    if title.is_empty() { p } else { p.child(text(title.to_string()).font(HEAD).color(INK)) }
}

fn frame(key: &str, title: &str, width: f32, body: El, dismiss: fn(&mut State)) -> El {
    overlay(key, panel(key, title, width, dismiss).child(body), None)
}

/// The buttons along a dialog's bottom, right-aligned.
fn actions(items: Vec<El>) -> El {
    items.into_iter().fold(row().gap(8.0).items_center().mt(4.0).child(el().grow(1.0)), |r, e| r.child(e))
}

pub fn modal(s: &State, m: &Modal, cx: &mut Cx<State>) -> El {
    match m {
        Modal::Signature(pad) => signature(s, pad),
        Modal::Open(o) => open_panel(o, cx),
        Modal::Quick(q) => quick(s, q, cx),
        Modal::Cards(c) => cards(s, c, cx),
        Modal::Rename { input, error, .. } => rename(input, error),
        Modal::Hidden => hidden(s),
        Modal::Keys => keys(),
        Modal::Discard(_) => discard(),
        Modal::Link(url) => link(url),
    }
}

// ---------- signature ----------

const INK_BLUE: Color = rgb(0x1a, 0x2b, 0x6d);

/// Curves through the midpoints of the points, as the saved picture draws them.
fn smooth(points: &[[f32; 2]]) -> Vec<[f32; 2]> {
    if points.len() < 3 {
        return points.to_vec();
    }
    let mut out = vec![points[0]];
    for w in points.windows(3) {
        let (a, b, c) = (w[0], w[1], w[2]);
        let m0 = [(a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0];
        let m1 = [(b[0] + c[0]) / 2.0, (b[1] + c[1]) / 2.0];
        for k in 1..=6 {
            let t = k as f32 / 6.0;
            let u = 1.0 - t;
            out.push([u * u * m0[0] + 2.0 * u * t * b[0] + t * t * m1[0], u * u * m0[1] + 2.0 * u * t * b[1] + t * t * m1[1]]);
        }
    }
    out.push(*points.last().unwrap());
    out
}

fn signature(s: &State, pad: &SignPad) -> El {
    let mut body = col().gap(10.0);
    if !pad.saved.is_empty() {
        body = body.child(text("Saved. Click one to place it.").font(SMALL).color(MUTED));
        let mut saved = row().key("sign-saved").gap(10.0).flex_wrap().pt(4.0);
        for (id, img, px) in &pad.saved {
            let place = img.clone();
            let forget = id.clone();
            saved = saved.child(
                el().size(150.0, 60.0)
                    .child(
                        el().key(format!("saved-{id}"))
                            .role("button")
                            .label("Place this one")
                            .help("Place this one")
                            .w_full()
                            .h_full()
                            .padding(6.0)
                            .radius(8.0)
                            .fill(WHITE)
                            .border(1.0, LINE)
                            .hover(HOVER)
                            .cursor(Cursor::Pointer)
                            .focusable(true)
                            .on_press(move |s: &mut State| {
                                s.modal = None;
                                act::place_signature(s, place.clone());
                            })
                            .child(el().w_full().h_full().pixels_fit(px, SurfaceFit::Fit)),
                    )
                    // A small × on the corner forgets it.
                    .child(
                        el().key(format!("forget-{id}"))
                            .role("button")
                            .label("Forget this signature")
                            .help("Forget this one")
                            .absolute(140.0, -8.0)
                            .size(20.0, 20.0)
                            .radius(10.0)
                            .fill(WHITE)
                            .border(1.0, LINE)
                            .center()
                            .hover(rgb(0xf6, 0xdc, 0xdc))
                            .cursor(Cursor::Pointer)
                            .on_press(move |s: &mut State, tx: &mut Tx| {
                                crate::settings::remove_signature(&forget);
                                act::open_signature(s, tx);
                            })
                            .child(rune::icon(&icons::CLOSE, 11.0).color(MUTED)),
                    ),
            );
        }
        body = body.child(saved);
    }
    body = body.child(text("Draw a new one with your mouse or pen, or load a picture of it. Initials work the same way.").font(SMALL).color(MUTED).wrap());
    // A faint line three quarters down to sign on.
    let mut shape = Shape::new().line([24.0, act::PAD_H * 0.75], [act::PAD_W - 24.0, act::PAD_H * 0.75], 1.0, LineCap::Butt, LINE);
    for stroke in &pad.strokes {
        shape = match stroke.as_slice() {
            [p] => shape.line(*p, *p, 2.5, LineCap::Round, INK_BLUE),
            points => shape.stroke(smooth(points), 2.5, INK_BLUE),
        };
    }
    let mut surface = el()
        .key("sign-pad")
        .role("img")
        .label("Signature pad")
        .size(act::PAD_W, act::PAD_H)
        .radius(8.0)
        .border(1.0, LINE)
        .fill(WHITE)
        .clip_rounded(8.0)
        .cursor(Cursor::Crosshair)
        .on_drag(|s: &mut State, d: &mut Drag, _: &mut Tx| {
            let Some(Modal::Signature(pad)) = &mut s.modal else { return };
            let p = [d.x.clamp(0.0, act::PAD_W), d.y.clamp(0.0, act::PAD_H)];
            match d.phase {
                Phase::Down => {
                    pad.loaded = None;
                    pad.strokes.push(vec![p]);
                }
                _ => {
                    if let Some(last) = pad.strokes.last_mut() {
                        last.push(p);
                    }
                }
            }
        });
    if let Some((img, px)) = &pad.loaded {
        let k = (act::PAD_W / img.w as f32).min(act::PAD_H / img.h as f32).min(0.5);
        surface = surface.center().child(el().size(img.w as f32 * k, img.h as f32 * k).pixels_fit(px, SurfaceFit::Fit));
    } else {
        surface = surface.child(canvas(shape).absolute(0.0, 0.0).size(act::PAD_W, act::PAD_H));
    }
    body = body.child(surface);
    let remember = s.settings.remember_signature;
    body = body.child(
        row().gap(8.0).items_center().mt(4.0)
            .child(outline("sign-clear", "Clear", |s, _| {
                if let Some(Modal::Signature(pad)) = &mut s.modal {
                    pad.strokes.clear();
                    pad.loaded = None;
                }
            }))
            .child(outline("sign-load", "Load image…", act::load_signature_image))
            .child(
                rune_kit::Checkbox::new(remember)
                    .label("Save for next time")
                    .on_toggle(|s: &mut State| {
                        s.settings.remember_signature = !s.settings.remember_signature;
                        s.settings.save();
                    })
                    .build(&kit())
                    .key("sign-remember")
                    .ml(6.0),
            )
            .child(el().grow(1.0))
            .child(outline("sign-cancel", "Cancel", |s, _| close(s)))
            .child(primary("sign-place", "Place", act::place_from_pad)),
    );
    frame("sign-dialog", "Signature", act::PAD_W + 40.0, body, close)
}

// ---------- palettes: WSL folders and quick open ----------

/// A command palette pinned near the top: an input over a divider, a list, and a footer of
/// keys.
fn palette(key: &str, head: El, list: El, foot: &[(&[&str], &str)], cx: &mut Cx<State>) -> El {
    palette_with(key, 560.0, head, list, foot, None, cx)
}

/// `extra` goes at the right of the footer.
fn palette_with(key: &str, width: f32, head: El, list: El, foot: &[(&[&str], &str)], extra: Option<El>, cx: &mut Cx<State>) -> El {
    let (_, wh) = cx.window_size();
    let mut footer = row().gap(14.0).items_center().px(12.0).h(32.0).fill(BAR).border_sides([1.0, 0.0, 0.0, 0.0], LINE);
    for (keys, what) in foot {
        let mut part = row().gap(3.0).items_center();
        for k in keys.iter() {
            part = part.child(kbd(k));
        }
        footer = footer.child(part.child(text(what.to_string()).font(SMALL).color(MUTED).ml(3.0)));
    }
    if let Some(extra) = extra {
        footer = footer.child(el().grow(1.0)).child(extra);
    }
    let p = col()
        .key(format!("{key}-panel"))
        .role("dialog")
        .w(width)
        .max_w_full()
        .radius(12.0)
        .fill(WHITE)
        .border(1.0, LINE)
        .shadow(12.0, 40.0, SHADOW)
        .clip_rounded(12.0)
        // As tall as its rows, not the window.
        .h_fit()
        .modal(true, close)
        .child(row().gap(8.0).items_center().px(12.0).h(46.0).border_sides([0.0, 0.0, 1.0, 0.0], LINE).child(head))
        .child(list)
        .child(footer);
    overlay(key, p, Some(wh * 0.12))
}

fn palette_input(key: &str, edit: &rune::TextEdit, placeholder: &str, mono: bool, lens: fn(&mut State) -> Option<&mut rune::TextEdit>) -> El {
    let style = if mono { BODY.mono() } else { TextStyle::new(14.0, 400.0) };
    rune::text_input(edit, style)
        .key(key.to_string())
        .placeholder(placeholder.to_string(), MUTED)
        .align_y(rune::Align::Center)
        .grow(1.0)
        .min_w(0.0)
        .h(34.0)
        .color(INK)
        .on_edit_opt(lens)
}

/// A palette list's height: its rows, up to `max`. Set outright, because a scroll view sizes
/// its parent by everything inside it.
fn list_h(rows: usize, max: f32) -> f32 {
    (rows as f32 * 33.0 + 8.0).min(max)
}

fn option_row(key: String, label: String, on: bool) -> El {
    row().key(key)
        .role("option")
        .label(label)
        .checked(on)
        .h(32.0)
        .px(10.0)
        .gap(8.0)
        .items_center()
        .radius(7.0)
        .fill(if on { PRESSED } else { Color::TRANSPARENT })
        .hover(if on { PRESSED } else { HOVER })
        .cursor(Cursor::Pointer)
}

fn open_panel(o: &OpenPanel, cx: &mut Cx<State>) -> El {
    let mut head = row().gap(8.0).items_center().grow(1.0).min_w(0.0);
    let path_typed = !o.input.text.trim().is_empty() && o.choices.first().is_none_or(|c| c.place.is_empty() || c.here);
    if path_typed {
        let place = o.distro.clone().unwrap_or_else(|| "Windows".into());
        head = head.child(
            el().key("open-where").role("button").label(place.clone()).help("Drives, WSL and recent folders")
                .px(9.0).h(22.0).items_center().radius(11.0).border(1.0, LINE).hover(HOVER).cursor(Cursor::Pointer).focusable(true)
                .on_press(|s: &mut State| {
                    if let Some(Modal::Open(o)) = &mut s.modal {
                        o.input = rune::TextEdit::new("");
                    }
                    act::update_panel(s);
                })
                .child(text(place).font(SMALL).color(MUTED)),
        );
    }
    let placeholder = match &o.starting {
        Some(d) => format!("Starting {d}…"),
        None => "Type a path, or pick a place".into(),
    };
    head = head.child(
        palette_input("open-input", &o.input, &placeholder, false, |s| match &mut s.modal {
            Some(Modal::Open(o)) => Some(&mut o.input),
            _ => None,
        })
        .on_input_change(|s: &mut State, _: &mut Tx| act::update_panel(s))
        .on_input_key(on_open_key),
    );
    let rows = o.choices.len().max(1) + usize::from(o.more > 0);
    let mut list = col().key("open-list").role("listbox").gap(1.0).padding(4.0).h(list_h(rows, 400.0)).scroll(rune::ScrollSpec::default());
    for (i, c) in o.choices.iter().enumerate() {
        let on = i == o.pick;
        let goes_in = (c.into.is_some() || c.go_to.is_some() || c.distro.is_some()) && !c.here;
        let glyph = match c.icon {
            OpenIcon::Folder => &icons::FOLDER,
            OpenIcon::Recent => &icons::RECENT,
            OpenIcon::Drive => &icons::DRIVE,
            OpenIcon::File(kind) => icons::for_kind(kind),
        };
        let ink = if c.here { ACCENT } else if on { ACCENT_INK } else { INK };
        let mut r = option_row(format!("open-{i}"), c.label.clone(), on)
            .on_press(move |s: &mut State, tx: &mut Tx| if goes_in { act::panel_enter(s, i) } else { act::panel_choose(s, i, tx) })
            .on_double_press(move |s: &mut State, tx: &mut Tx| act::panel_choose(s, i, tx))
            .child(rune::icon(glyph, 15.0).color(if c.here { ACCENT } else if on { ACCENT_INK } else { MUTED }))
            .child(text(c.label.clone()).font(if c.here { STRONG } else { BODY }).color(ink).truncate().shrink().min_w(0.0));
        if !c.place.is_empty() {
            r = r.child(el().grow(1.0)).child(text(c.place.clone()).font(SMALL).color(MUTED).truncate().shrink().min_w(0.0).max_w(260.0));
        }
        list = list.child(r);
    }
    if o.choices.is_empty() && !o.empty.is_empty() {
        list = list.child(text(o.empty.clone()).font(BODY).color(MUTED).padding(8.0).wrap());
    }
    if o.more > 0 {
        list = list.child(text(format!("{} more. Type the start of a name to narrow them down.", o.more)).font(SMALL).color(MUTED).padding(8.0));
    }
    let browse = row().gap(6.0)
        .child(outline("open-browse-files", "Browse files…", |s, tx| act::panel_browse(s, false, tx)).h(24.0))
        .child(outline("open-browse-folders", "Browse folders…", |s, tx| act::panel_browse(s, true, tx)).h(24.0));
    palette_with("open-dialog", 640.0, head, list, &[(&["↑", "↓"], "pick"), (&["Tab"], "go into"), (&["Enter"], "open"), (&["Esc"], "close")], Some(browse), cx)
}

fn on_open_key(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    let Some(Modal::Open(o)) = &mut s.modal else { return false };
    let n = o.choices.len();
    match k.key {
        Key::Down if n > 0 => o.pick = (o.pick + 1) % n,
        Key::Up if n > 0 => o.pick = (o.pick + n - 1) % n,
        Key::Tab if !k.mods.shift => {
            let i = o.pick;
            act::panel_enter(s, i);
        }
        Key::Enter => {
            let i = o.pick;
            act::panel_choose(s, i, tx);
        }
        Key::Escape => s.modal = None,
        _ => return false,
    }
    if let Some(Modal::Open(o)) = &s.modal {
        tx.scroll_into_view(format!("open-{}", o.pick));
    }
    true
}

fn quick(s: &State, q: &QuickOpen, cx: &mut Cx<State>) -> El {
    let root = s.list_root();
    let head = row().gap(8.0).items_center().grow(1.0).min_w(0.0).child(rune::icon(&icons::SEARCH, 16.0).color(MUTED)).child(
        palette_input("quick-input", &q.input, "Type part of a file name", false, |s| match &mut s.modal {
            Some(Modal::Quick(q)) => Some(&mut q.input),
            _ => None,
        })
        .on_input_change(|s: &mut State, _: &mut Tx| act::fill_quick(s))
        .on_input_key(|s: &mut State, k: &KeyEvent, tx: &mut Tx| {
            let Some(Modal::Quick(q)) = &mut s.modal else { return false };
            let n = q.items.len();
            match k.key {
                Key::Down if n > 0 => q.pick = (q.pick + 1) % n,
                Key::Up if n > 0 => q.pick = (q.pick + n - 1) % n,
                Key::Enter => {
                    let pick = q.items.get(q.pick).map(|i| i.0.clone());
                    s.modal = None;
                    if let Some(p) = pick
                        && s.path() != Some(p.as_str())
                    {
                        act::open_path(s, p, false, tx);
                    }
                    return true;
                }
                Key::Escape => s.modal = None,
                _ => return false,
            }
            if let Some(Modal::Quick(q)) = &s.modal {
                tx.scroll_into_view(format!("quick-{}", q.pick));
            }
            true
        }),
    );
    let mut list = col().key("quick-list").role("listbox").gap(1.0).padding(4.0).h(list_h(q.items.len().max(1), 360.0)).scroll(rune::ScrollSpec::default());
    for (i, (p, _recent)) in q.items.iter().enumerate() {
        let on = i == q.pick;
        let dir = crate::kinds::dir_name(p);
        let shown_dir = if dir.len() > root.len() && dir.starts_with(&root) {
            dir[root.len() + 1..].to_string()
        } else if crate::kinds::trim_sep(&dir) == root {
            crate::kinds::base_name(&root).to_string()
        } else {
            dir
        };
        let path = p.clone();
        let name = crate::kinds::base_name(p).to_string();
        list = list.child(
            option_row(format!("quick-{i}"), name.clone(), on)
                .on_press(move |s: &mut State, tx: &mut Tx| {
                    s.modal = None;
                    if s.path() != Some(path.as_str()) {
                        act::open_path(s, path.clone(), false, tx);
                    }
                })
                .child(rune::icon(icons::for_kind(kind_of(p)), 15.0).color(if on { ACCENT_INK } else { MUTED }))
                .child(text(name).font(STRONG).color(if on { ACCENT_INK } else { INK }).truncate().max_w(320.0))
                .child(text(shown_dir).font(SMALL).color(MUTED).truncate().shrink().min_w(0.0)),
        );
    }
    if q.items.is_empty() {
        let msg = if q.input.text.trim().is_empty() { "Type part of a file name." } else { "No files match." };
        list = list.child(text(msg).font(BODY).color(MUTED).padding(8.0));
    }
    palette("quick-dialog", head, list, &[(&["↑", "↓"], "pick"), (&["Enter"], "open"), (&["Esc"], "close")], cx)
}

// ---------- card view ----------

const CARD_MIN: f32 = 170.0;
const CARD_GAP: f32 = 14.0;

fn cards(s: &State, c: &Cards, cx: &mut Cx<State>) -> El {
    let root = s.list_root();
    let (items, total) = act::card_items(s);
    let searching = !c.search.text.trim().is_empty();
    let (ww, wh) = cx.window_size();
    let (w, h) = (ww - 48.0, wh - 48.0);
    // Cards fill the width: as many columns as fit, each at least CARD_MIN wide.
    let inner = w - 36.0;
    let cols = (((inner + CARD_GAP) / (CARD_MIN + CARD_GAP)).floor() as usize).max(1);
    let card_w = ((inner - CARD_GAP * (cols as f32 - 1.0)) / cols as f32).floor();

    let mut head = row().gap(12.0).items_center().px(14.0).h(52.0).fill(BAR).border_sides([0.0, 0.0, 1.0, 0.0], LINE);
    if !searching {
        let mut crumbs = row().key("cards-path").role("navigation").gap(2.0).items_center().grow(1.0).shrink().min_w(0.0);
        let mut parts: Vec<(String, String)> = vec![(String::new(), crate::kinds::base_name(&root).to_string())];
        let mut acc = String::new();
        for part in c.key.split('/').filter(|p| !p.is_empty()) {
            acc = if acc.is_empty() { part.to_string() } else { format!("{acc}/{part}") };
            parts.push((acc.clone(), part.to_string()));
        }
        let last = parts.len() - 1;
        for (i, (key, name)) in parts.into_iter().enumerate() {
            if i > 0 {
                crumbs = crumbs.child(rune::icon(&icons::CHEVRON_RIGHT, 14.0).color(MUTED));
            }
            crumbs = crumbs.child(super::quiet_button(&format!("crumb-{i}"), &name, if i == last { ACCENT } else { INK }, move |s, _| {
                if let Some(Modal::Cards(c)) = &mut s.modal {
                    c.key = key.clone();
                    c.search = rune::TextEdit::new("");
                    c.focus = 0;
                }
            }));
        }
        head = head.child(crumbs);
    } else {
        head = head.child(text("Search results").font(STRONG).color(INK).grow(1.0));
    }
    head = head
        .child(
            field("cards-search", &c.search, "Search all files", |s| match &mut s.modal {
                Some(Modal::Cards(c)) => Some(&mut c.search),
                _ => None,
            })
            .w(260.0)
            .on_input_change(|s: &mut State, _: &mut Tx| {
                if let Some(Modal::Cards(c)) = &mut s.modal {
                    c.focus = 0;
                }
            })
            .on_input_key(|s: &mut State, k: &KeyEvent, tx: &mut Tx| {
                let Some(Modal::Cards(c)) = &mut s.modal else { return false };
                match k.key {
                    // Esc first clears the search, then closes.
                    Key::Escape if !c.search.text.is_empty() => c.search = rune::TextEdit::new(""),
                    Key::Escape => s.modal = None,
                    Key::Down | Key::Enter => tx.focus("cards-scroll", true),
                    _ => return false,
                }
                true
            }),
        )
        .child(icon_button("cards-close", &icons::CLOSE, "Close (Esc)", true, false, |s, _| close(s)));

    let mut body = col().w_full().grow(1.0).min_h(0.0);
    if items.is_empty() || total > act::MAX_CARDS {
        let msg = if items.is_empty() {
            if searching { "No files match.".to_string() } else { "This folder is empty.".to_string() }
        } else {
            format!("Showing {} of {total}. Search to narrow them down.", act::MAX_CARDS)
        };
        body = body.child(text(msg).font(BODY).color(MUTED).px(18.0).pt(12.0));
    }
    let mut grid = row().key("cards-grid").gap(CARD_GAP).flex_wrap().px(18.0).pt(16.0).pb(24.0);
    for (i, it) in items.iter().enumerate() {
        grid = grid.child(card(s, c, it, i, card_w));
    }
    body = body.child(
        col().key("cards-scroll")
            .w_full()
            .grow(1.0)
            .min_h(0.0)
            .focusable(true)
            .no_focus_ring()
            .scroll(rune::ScrollSpec::default())
            .on_key(move |s: &mut State, k: &KeyEvent, tx: &mut Tx| on_cards_key(s, k, cols, tx))
            .child(grid),
    );
    let p = col()
        .key("cards-dialog-panel")
        .role("dialog")
        .label("Card view")
        .w(w)
        .h(h)
        .radius(12.0)
        .fill(BG)
        .border(1.0, LINE)
        .shadow(12.0, 40.0, SHADOW)
        .clip_rounded(12.0)
        .modal(true, close)
        .child(head)
        .child(body);
    overlay("cards-dialog", p, None)
}

fn card(s: &State, c: &Cards, it: &act::CardItem, i: usize, w: f32) -> El {
    let focused = c.focus == i;
    let current = it.path.as_deref() == s.path();
    let kind = it.path.as_deref().and_then(kind_of);
    let thumb_h = (w * 0.75).round();
    let thumb: El = match it.path.as_ref().and_then(|p| s.thumbs.get(p)) {
        Some(Some(px)) => el().w_full().h(thumb_h).fill(WHITE).padding(6.0).child(el().w_full().h_full().pixels_fit(px, SurfaceFit::Fit)),
        _ => {
            let (icon, color, bg) = if it.folder {
                (&icons::FOLDER, ACCENT, rgb(0xee, 0xf2, 0xfc))
            } else {
                (icons::for_kind(kind), icons::kind_color(kind), rgb(0xf4, 0xf4, 0xf6))
            };
            el().w_full().h(thumb_h).fill(bg).center().child(rune::icon(icon, 44.0).color(color))
        }
    };
    let mut e = col()
        .key(format!("card-{i}"))
        .role("button")
        .label(it.name.clone())
        .help(it.path.clone().unwrap_or_else(|| it.key.clone()))
        .w(w)
        .radius(10.0)
        .fill(WHITE)
        .border(if focused { 2.0 } else { 1.0 }, if focused { ACCENT } else if current { Color { a: 0.55, ..ACCENT } } else { LINE })
        .clip_rounded(10.0)
        .cursor(Cursor::Pointer)
        .on_press(move |s: &mut State, tx: &mut Tx| act::activate_card(s, i, tx))
        .child(thumb.border_sides([0.0, 0.0, 1.0, 0.0], LINE))
        .child(text(it.name.clone()).font(STRONG).color(INK).truncate().px(10.0).pt(8.0))
        .child(text(it.sub.clone()).font(SMALL).color(MUTED).truncate().px(10.0).pt(2.0).pb(9.0));
    if it.folder {
        let (name, key) = (it.name.clone(), it.key.clone());
        let (hname, hkey) = (it.name.clone(), it.key.clone());
        e = e
            .on_hover_change(move |s: &mut State, on: bool, _: &mut Tx| {
                if let Some(Modal::Cards(c)) = &mut s.modal {
                    c.hover = if on { Some(i) } else if c.hover == Some(i) { None } else { c.hover };
                }
            })
            .on_secondary_press(move |s: &mut State, p: rune::PointerPress, _: &mut Tx| {
                s.menu = Some(Menu::Folder { name: name.clone(), key: key.clone(), x: p.x, y: p.y, anchor: None });
            });
        // The hide button shows on the card under the pointer, or the one with focus.
        if c.hover == Some(i) || focused {
            e = e.child(
                el().key(format!("card-hide-{i}"))
                    .role("button")
                    .label(format!("Hide {}", it.name))
                    .help("Hide this folder (Ctrl+H)")
                    .absolute(w - 34.0, 6.0)
                    .size(28.0, 28.0)
                    .radius(6.0)
                    .fill(Color { a: 0.92, ..WHITE })
                    .border(1.0, LINE)
                    .center()
                    .hover(rgb(0xf0, 0xf0, 0xf3))
                    .cursor(Cursor::Pointer)
                    .on_press(move |s: &mut State, tx: &mut Tx| act::hide_folder(s, false, &hname, &hkey, tx))
                    .child(rune::icon(&icons::EYE_OFF, 16.0).color(INK)),
            );
        }
    } else if let Some(p) = &it.path {
        let path = p.clone();
        let drag_path = p.clone();
        e = e
            .on_secondary_press(move |s: &mut State, pp: rune::PointerPress, _: &mut Tx| {
                s.menu = Some(Menu::File { path: path.clone(), x: pp.x, y: pp.y });
            })
            .drag_out_any(move || Some(rune::DragItem::new().file(std::path::PathBuf::from(&drag_path))));
    }
    e
}

/// Arrow keys move through the grid by its columns; Enter opens; Backspace goes up a folder;
/// Ctrl+H hides a folder; typing searches.
fn on_cards_key(s: &mut State, k: &KeyEvent, cols: usize, tx: &mut Tx) -> bool {
    let items = act::card_items(s).0;
    let n = items.len();
    let mods = k.mods.ctrl || k.mods.cmd;
    let ctrl_h = mods
        && match &k.key {
            Key::Command(ch) => ch.eq_ignore_ascii_case(&'h'),
            Key::Text(t) => t.eq_ignore_ascii_case("h"),
            _ => false,
        };
    let Some(Modal::Cards(c)) = &mut s.modal else { return false };
    let i = c.focus.min(n.saturating_sub(1));
    if ctrl_h {
        let Some(it) = items.into_iter().nth(i).filter(|it| it.folder) else { return false };
        act::hide_folder(s, k.mods.shift, &it.name, &it.key, tx);
        return true;
    }
    let go = |c: &mut Cards, j: usize, tx: &mut Tx| {
        c.focus = j;
        tx.scroll_into_view(format!("card-{j}"));
    };
    match &k.key {
        Key::Right if n > 0 => go(c, (i + 1).min(n - 1), tx),
        Key::Left => go(c, i.saturating_sub(1), tx),
        Key::Down if n > 0 => go(c, (i + cols).min(n - 1), tx),
        Key::Up if i < cols => tx.focus("cards-search", true),
        Key::Up => go(c, i - cols, tx),
        Key::Home => go(c, 0, tx),
        Key::End if n > 0 => go(c, n - 1, tx),
        Key::Enter => act::activate_card(s, i, tx),
        Key::Text(t) if t == " " => act::activate_card(s, i, tx),
        Key::Backspace if !c.key.is_empty() => {
            c.key = c.key.rsplit_once('/').map(|(a, _)| a.to_string()).unwrap_or_default();
            c.focus = 0;
        }
        Key::Text(t) if !mods && !k.mods.alt && t.chars().count() == 1 => {
            c.search.text.push_str(t);
            let len = c.search.text.len();
            c.search.set_caret(len);
            c.focus = 0;
            tx.focus("cards-search", true);
        }
        _ => return false,
    }
    true
}

// ---------- the rest ----------

fn rename(input: &rune::TextEdit, error: &str) -> El {
    let body = col()
        .gap(8.0)
        .child(
            field("rename-input", input, "New name", |s| match &mut s.modal {
                Some(Modal::Rename { input, .. }) => Some(input),
                _ => None,
            })
            .w_full()
            .h(34.0)
            .on_submit(|s: &mut State, tx: &mut Tx| act::submit_rename(s, tx)),
        )
        .child(text(error.to_string()).font(SMALL).color(DANGER).wrap().min_h(16.0))
        .child(actions(vec![outline("rename-cancel", "Cancel", |s, _| close(s)), primary("rename-ok", "Rename", act::submit_rename)]));
    frame("rename-dialog", "Rename", 440.0, body, close)
}

fn hidden(s: &State) -> El {
    let h = &s.settings.hidden;
    let mut body = col().gap(10.0).child(text("Paperview skips these when it reads a folder. Point at a folder in the file list and click its eye to hide it.").font(SMALL).color(MUTED).wrap());
    if h.names.is_empty() && h.paths.is_empty() {
        body = body.child(text("No folders are hidden.").font(BODY).color(MUTED));
    }
    let items: Vec<(bool, String, String)> =
        h.names.iter().map(|n| (true, n.clone(), format!("Every folder named \"{n}\""))).chain(h.paths.iter().map(|p| (false, p.clone(), p.clone()))).collect();
    let mut list = col().max_h(320.0).scroll(rune::ScrollSpec::default());
    for (i, (by_name, value, label)) in items.into_iter().enumerate() {
        list = list.child(
            row().gap(10.0).items_center().py(7.0).border_sides([0.0, 0.0, 1.0, 0.0], LINE)
                .child(text(label).font(BODY).color(INK).wrap().grow(1.0).shrink().min_w(0.0))
                .child(outline(&format!("show-{i}"), "Show again", move |s, tx| act::show_hidden_again(s, by_name, &value, tx))),
        );
    }
    body = body.child(list).child(actions(vec![primary("hidden-done", "Done", |s, _| close(s))]));
    frame("hidden-dialog", "Hidden folders", 520.0, body, close)
}

const SHORTCUTS: &[(&[&str], &str)] = &[
    (&["Ctrl", "O"], "Open a file or folder"),
    (&["Ctrl", "P"], "Quick open"),
    (&["Ctrl", "W"], "Close the file"),
    (&["←", "→"], "Previous or next file"),
    (&["Alt", "←", "→"], "Back and forward"),
    (&["Ctrl", "F"], "Find in the document"),
    (&["F3"], "Next match (Shift for previous)"),
    (&["Ctrl", "Shift", "G"], "Go to page"),
    (&["Ctrl", "B"], "Show or hide the file list"),
    (&["Ctrl", "Shift", "F"], "Filter the file list"),
    (&["Ctrl", "G"], "Card view of the folder"),
    (&["Ctrl", "H"], "Hide the selected folder"),
    (&["Ctrl", "Shift", "H"], "Hide every folder with its name"),
    (&["Ctrl", "I"], "Details and outline"),
    (&["F5"], "Read the file and folder again"),
    (&["Shift", "F5"], "Present, one page at a time"),
    (&["Ctrl", "+", "−"], "Zoom, or pinch on a touchpad"),
    (&["Ctrl", "0"], "Fit to the window"),
    (&["Ctrl", "1"], "Actual size"),
    (&["Ctrl", "R"], "Turn a picture or PDF"),
    (&["F11"], "Full screen"),
    (&["Ctrl", "S"], "Save a copy with your items"),
    (&["Ctrl", "E"], "Export PDF"),
    (&["Ctrl", "Shift", "P"], "Print"),
    (&["Delete"], "Remove the selected item"),
];

/// Every shortcut at once, in two columns of key caps and what they do.
fn keys() -> El {
    let half = SHORTCUTS.len().div_ceil(2);
    let column = |items: &[(&[&str], &str)]| {
        items.iter().fold(col().gap(8.0).grow(1.0).w(0.0).min_w(0.0), |c, (keys, what)| {
            let caps = keys.iter().fold(row().gap(3.0).items_center().w(128.0), |r, k| r.child(kbd(k)));
            c.child(row().gap(10.0).items_center().child(caps).child(text(what.to_string()).font(BODY).color(INK).shrink().min_w(0.0).wrap()))
        })
    };
    let body = col()
        .gap(14.0)
        .child(row().gap(28.0).items_start().w_full().child(column(&SHORTCUTS[..half])).child(column(&SHORTCUTS[half..])))
        .child(actions(vec![primary("keys-close", "Close", |s, _| close(s))]));
    frame("keys-dialog", "Keyboard shortcuts", 820.0, body, close)
}

fn discard() -> El {
    let body = col().gap(12.0).child(text("You have added items that are not saved. Discard them?").font(BODY).color(INK).wrap()).child(actions(vec![
        outline("discard-cancel", "Cancel", |s, _| close(s)),
        danger("discard-ok", "Discard", |s, tx| {
            if let Some(Modal::Discard(then)) = s.modal.take() {
                s.stamps.clear();
                s.selected = None;
                s.editing = None;
                then(s, tx);
            }
        }),
    ]));
    frame("discard-dialog", "Unsaved items", 420.0, body, close)
}

fn danger(key: &str, label: &str, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    rune_kit::Button::new(label.to_string())
        .variant(rune_kit::ButtonVariant::Danger)
        .control_size(rune_kit::ControlSize::Small)
        .on_press(move |s: &mut State, tx: &mut Tx| f(s, tx))
        .build(&kit())
        .key(key.to_string())
}

/// Links always ask first: polite, and a document can't quietly send anything out by opening
/// an address with data in it.
fn link(url: &str) -> El {
    let shown = if url.len() > 300 { format!("{}…", &url[..300]) } else { url.to_string() };
    let title = if url.starts_with("mailto:") { "Write an email?" } else { "Open this link in your browser?" };
    let u = url.to_string();
    let body = col().gap(12.0).child(text(shown).font(SMALL).color(MUTED).wrap().selectable(true)).child(actions(vec![
        outline("link-cancel", "Cancel", |s, _| close(s)),
        primary("link-open", "Open", move |s, tx| {
            s.modal = None;
            let _ = tx.open_url(&u);
        }),
    ]));
    frame("link-dialog", title, 460.0, body, close)
}

// ---------- menus ----------

fn menu_item(key: &str, label: &str, first: bool, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    let e = el()
        .key(key.to_string())
        .role("menuitem")
        .label(label.to_string())
        .w_full()
        .h(30.0)
        .px(10.0)
        .items_center()
        .radius(6.0)
        .hover(HOVER)
        .focus_fill(PRESSED)
        .no_focus_ring()
        .cursor(Cursor::Pointer)
        .focusable(true)
        .on_press(move |s: &mut State, tx: &mut Tx| {
            s.menu = None;
            f(s, tx);
        })
        .child(text(label.to_string()).font(BODY).color(INK));
    if first { e.autofocus() } else { e }
}

/// A right-click menu. ↑ and ↓ move through it; Esc or Tab closes it.
pub fn menu(s: &State, m: &Menu) -> El {
    let _ = s;
    let mut anchor_key: Option<String> = None;
    let (x, y, items) = match m {
        Menu::Folder { name, key, x, y, anchor } => {
            let (n1, k1, n2, k2) = (name.clone(), key.clone(), name.clone(), key.clone());
            anchor_key = anchor.clone();
            (*x, *y, vec![
                menu_item("menu-hide-path", &format!("Hide \"{name}\""), true, move |s, tx| act::hide_folder(s, false, &n1, &k1, tx)),
                menu_item("menu-hide-name", &format!("Hide every folder named \"{name}\""), false, move |s, tx| act::hide_folder(s, true, &n2, &k2, tx)),
            ])
        }
        Menu::File { path, x, y } => {
            let (p1, p2, p3, p4) = (path.clone(), path.clone(), path.clone(), path.clone());
            (*x, *y, vec![
                menu_item("menu-open", "Open in its usual app", true, move |s, tx| act::open_default(s, &p1, tx)),
                menu_item("menu-show", "Show in Explorer", false, move |s, tx| act::show_in_folder(s, &p2, tx)),
                menu_item("menu-copy", "Copy path", false, move |s, tx| act::copy_path(s, &p3, tx)),
                menu_item("menu-rename", "Rename…", false, move |s, tx| act::ask_rename(s, p4.clone(), tx)),
            ])
        }
    };
    let panel = items.into_iter().fold(
        col().key("menu")
            .role("menu")
            .min_w(220.0)
            .padding(4.0)
            .gap(1.0)
            .radius(9.0)
            .fill(WHITE)
            .border(1.0, LINE)
            .shadow(6.0, 24.0, SHADOW)
            .focus_group()
            .modal(true, |s: &mut State| s.menu = None)
            .on_key(|s: &mut State, k: &KeyEvent, _: &mut Tx| {
                if k.key == Key::Tab {
                    s.menu = None;
                    return true;
                }
                false
            }),
        |p, e| p.child(e),
    );
    let panel = match anchor_key {
        Some(k) => panel.anchored_fit(k, rune::Side::Bottom, rune::Align::End, 4.0),
        None => panel.anchored_rect_fit([x, y, 0.0, 0.0], rune::Side::Bottom, rune::Align::Start, 2.0),
    };
    el().key("menu-host").absolute(0.0, 0.0).w_full().h_full().child(panel)
}
