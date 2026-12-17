//! Dialogs and menus: signature pad, WSL picker, quick open, card view, rename, hidden
//! folders, shortcuts, unsaved items, links, and the right-click menus.

use rune::{Color, Cursor, Cx, Drag, El, Key, KeyEvent, LineCap, Phase, Shape, SurfaceFit, Tx, canvas, col, el, row, text};

use super::*;
use crate::actions as act;
use crate::state::*;

const SCRIM: Color = Color { r: 0.0, g: 0.0, b: 0.0, a: 0.32 };

fn frame(key: &str, title: &str, width: f32, body: El, dismiss: fn(&mut State)) -> El {
    let panel = col()
        .key(format!("{key}-panel"))
        .role("dialog")
        .label(title.to_string())
        .w(width)
        .max_h_full()
        .padding(18.0)
        .gap(12.0)
        .radius(12.0)
        .fill(WHITE)
        .shadow(10.0, 40.0, Color { r: 0.0, g: 0.0, b: 0.0, a: 0.3 })
        .modal(true, dismiss);
    let panel = if title.is_empty() { panel } else { panel.child(text(title.to_string()).font(HEAD).color(INK)) };
    col().key(key.to_string()).absolute(0.0, 0.0).w_full().h_full().padding(24.0).items_center().justify_center().fill(SCRIM).child(panel.child(body))
}

fn close(s: &mut State) {
    s.modal = None;
}

pub fn modal(s: &State, m: &Modal, cx: &mut Cx<State>) -> El {
    match m {
        Modal::Signature(pad) => signature(s, pad),
        Modal::Wsl(w) => wsl(s, w),
        Modal::Quick(q) => quick(s, q),
        Modal::Cards(c) => cards(s, c, cx),
        Modal::Rename { input, error, .. } => rename(input, error),
        Modal::Hidden => hidden(s),
        Modal::Keys => keys(),
        Modal::Discard(_) => discard(),
        Modal::Link(url) => link(url),
    }
}

// ---------- signature ----------

fn signature(s: &State, pad: &SignPad) -> El {
    let mut body = col().gap(10.0);
    if !pad.saved.is_empty() {
        body = body.child(text("Saved. Click one to place it.").font(SMALL).color(MUTED));
        let mut saved = row().key("sign-saved").gap(8.0).flex_wrap();
        for (id, img, px) in &pad.saved {
            let id_place = img.clone();
            let id_forget = id.clone();
            let w = (img.w as f32 / img.h.max(1) as f32 * 48.0).clamp(40.0, 160.0);
            saved = saved.child(
                row().gap(2.0).items_start()
                    .child(
                        el().key(format!("saved-{id}"))
                            .role("button")
                            .label("Place this one")
                            .help("Place this one")
                            .size(w + 12.0, 60.0)
                            .padding(6.0)
                            .radius(6.0)
                            .border(1.0, LINE)
                            .hover(HOVER)
                            .cursor(Cursor::Pointer)
                            .focusable(true)
                            .on_press(move |s: &mut State| {
                                s.modal = None;
                                act::place_signature(s, id_place.clone());
                            })
                            .child(el().w_full().h_full().pixels_fit(px, SurfaceFit::Fit)),
                    )
                    .child(icon_button(&format!("forget-{id}"), "×", "Forget this one", true, false, move |s, tx| {
                        crate::settings::remove_signature(&id_forget);
                        act::open_signature(s, tx);
                    })),
            );
        }
        body = body.child(saved);
    }
    body = body.child(text("Draw a new one with your mouse or pen, or load a picture of it. Initials work the same way.").font(SMALL).color(MUTED).wrap());
    let mut shape = Shape::new();
    for stroke in &pad.strokes {
        shape = match stroke.as_slice() {
            [p] => shape.line(*p, *p, 2.5, LineCap::Round, rgb(0x1a, 0x2b, 0x6d)),
            points => shape.stroke(points.to_vec(), 2.5, rgb(0x1a, 0x2b, 0x6d)),
        };
    }
    let mut surface = el()
        .key("sign-pad")
        .role("img")
        .label("Signature pad")
        .size(act::PAD_W, act::PAD_H)
        .radius(8.0)
        .border(1.0, LINE)
        .fill(rgb(0xfa, 0xfa, 0xfb))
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
        row().gap(8.0).items_center()
            .child(button("sign-clear", "Clear", true, |s, _| {
                if let Some(Modal::Signature(pad)) = &mut s.modal {
                    pad.strokes.clear();
                    pad.loaded = None;
                }
            }))
            .child(button("sign-load", "Load image…", true, act::load_signature_image))
            .child(
                row().key("sign-remember").role("checkbox").label("Save for next time").checked(remember).gap(6.0).items_center().cursor(Cursor::Pointer).focusable(true)
                    .on_press(|s: &mut State| {
                        s.settings.remember_signature = !s.settings.remember_signature;
                        s.settings.save();
                    })
                    .child(el().size(16.0, 16.0).radius(4.0).border(1.5, if remember { ACCENT } else { MUTED }).fill(if remember { ACCENT } else { WHITE }).center()
                        .child(text(if remember { "✓" } else { "" }).font(SMALL).color(WHITE)))
                    .child(text("Save for next time").font(BODY).color(INK)),
            )
            .child(el().grow(1.0))
            .child(button("sign-cancel", "Cancel", true, |s, _| close(s)))
            .child(primary("sign-place", "Place", act::place_from_pad)),
    );
    frame("sign-dialog", "Signature", act::PAD_W + 36.0, body, close)
}

// ---------- WSL ----------

fn wsl(s: &State, w: &WslPicker) -> El {
    let _ = s;
    let mut head = row().gap(8.0).items_center();
    if let Some(d) = &w.distro {
        head = head.child(button("wsl-distro", d, s.wsl_distros.len() > 1, |s, _| act::show_distros(s)).help("Pick another distribution").fill(BAR));
    }
    let placeholder = match (&w.distro, w.starting) {
        (None, _) => "Pick a distribution".to_string(),
        (Some(d), true) => format!("Starting {d}…"),
        (Some(_), false) => w.home.clone(),
    };
    head = head.child(
        field("wsl-input", &w.input, &placeholder, |s| match &mut s.modal {
            Some(Modal::Wsl(w)) => Some(&mut w.input),
            _ => None,
        })
        .grow(1.0)
        .on_input_change(|s: &mut State, tx: &mut Tx| act::update_wsl(s, tx))
        .on_input_key(on_wsl_key),
    );
    let mut list = col().key("wsl-list").role("listbox").gap(1.0).max_h(320.0).scroll(rune::ScrollSpec::default());
    for (i, c) in w.choices.iter().enumerate() {
        let on = i == w.pick;
        let is_dir = !c.distro && !c.here;
        list = list.child(
            el().key(format!("wsl-{i}"))
                .role("option")
                .label(c.label.clone())
                .checked(on)
                .h(28.0)
                .px(10.0)
                .items_center()
                .radius(5.0)
                .fill(if on { PRESSED } else { Color::TRANSPARENT })
                .hover(HOVER)
                .cursor(Cursor::Pointer)
                .on_press(move |s: &mut State, tx: &mut Tx| if is_dir { act::enter_wsl(s, i, tx) } else { act::choose_wsl(s, Some(i), tx) })
                .on_double_press(move |s: &mut State, tx: &mut Tx| act::choose_wsl(s, Some(i), tx))
                .child(text(c.label.clone()).font(if c.here { STRONG } else { BODY }).color(INK)),
        );
    }
    if w.choices.is_empty() && !w.empty.is_empty() {
        list = list.child(text(w.empty.clone()).font(BODY).color(MUTED).padding(8.0));
    }
    let foot = text("↑ ↓ pick    Tab go into    Enter open    Esc close").font(SMALL).color(MUTED);
    frame("wsl-dialog", "", 560.0, col().gap(8.0).child(head).child(list).child(foot), close)
}

fn on_wsl_key(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    let Some(Modal::Wsl(w)) = &mut s.modal else { return false };
    let n = w.choices.len();
    match k.key {
        Key::Down if n > 0 => w.pick = (w.pick + 1) % n,
        Key::Up if n > 0 => w.pick = (w.pick + n - 1) % n,
        Key::Tab if !k.mods.shift => {
            let i = w.pick;
            act::enter_wsl(s, i, tx);
        }
        Key::Enter => {
            let i = (n > 0).then_some(w.pick);
            act::choose_wsl(s, i, tx);
        }
        Key::Backspace if w.input.text.is_empty() && s.wsl_distros.len() > 1 => act::show_distros(s),
        Key::Escape => s.modal = None,
        _ => return false,
    }
    true
}

// ---------- quick open ----------

fn quick(s: &State, q: &QuickOpen) -> El {
    let root = s.list_root();
    let input = field("quick-input", &q.input, "Type part of a file name", |s| match &mut s.modal {
        Some(Modal::Quick(q)) => Some(&mut q.input),
        _ => None,
    })
    .w_full()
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
            }
            Key::Escape => s.modal = None,
            _ => return false,
        }
        true
    });
    let mut list = col().key("quick-list").role("listbox").gap(1.0).max_h(360.0).scroll(rune::ScrollSpec::default());
    for (i, (p, _recent)) in q.items.iter().enumerate() {
        let on = i == q.pick;
        let dir = crate::kinds::dir_name(p);
        let shown_dir = if dir.len() > root.len() && dir.starts_with(&root) { dir[root.len() + 1..].to_string() } else { dir };
        let path = p.clone();
        list = list.child(
            row().key(format!("quick-{i}"))
                .role("option")
                .label(crate::kinds::base_name(p).to_string())
                .checked(on)
                .h(30.0)
                .px(10.0)
                .gap(8.0)
                .items_center()
                .radius(5.0)
                .fill(if on { PRESSED } else { Color::TRANSPARENT })
                .hover(HOVER)
                .cursor(Cursor::Pointer)
                .on_press(move |s: &mut State, tx: &mut Tx| {
                    s.modal = None;
                    if s.path() != Some(path.as_str()) {
                        act::open_path(s, path.clone(), false, tx);
                    }
                })
                .child(text(crate::kinds::base_name(p).to_string()).font(BODY).color(INK))
                .child(text(shown_dir).font(SMALL).color(MUTED).truncate().shrink()),
        );
    }
    if q.items.is_empty() {
        let msg = if q.input.text.trim().is_empty() { "Type part of a file name." } else { "No files match." };
        list = list.child(text(msg).font(BODY).color(MUTED).padding(8.0));
    }
    let foot = text("↑ ↓ pick    Enter open    Esc close").font(SMALL).color(MUTED);
    frame("quick-dialog", "", 560.0, col().gap(8.0).child(input).child(list).child(foot), close)
}

// ---------- card view ----------

fn cards(s: &State, c: &Cards, _cx: &mut Cx<State>) -> El {
    let root = s.list_root();
    let (items, total) = act::card_items(s);
    let searching = !c.search.text.trim().is_empty();
    let mut head = row().gap(8.0).items_center();
    if !searching {
        let mut crumbs = row().key("cards-path").role("navigation").gap(2.0).items_center().grow(1.0).shrink();
        let mut parts: Vec<(String, String)> = vec![(String::new(), crate::kinds::base_name(&root).to_string())];
        let mut acc = String::new();
        for part in c.key.split('/').filter(|p| !p.is_empty()) {
            acc = if acc.is_empty() { part.to_string() } else { format!("{acc}/{part}") };
            parts.push((acc.clone(), part.to_string()));
        }
        for (i, (key, name)) in parts.into_iter().enumerate() {
            if i > 0 {
                crumbs = crumbs.child(text("›").font(BODY).color(MUTED));
            }
            crumbs = crumbs.child(button(&format!("crumb-{i}"), &name, true, move |s, _| {
                if let Some(Modal::Cards(c)) = &mut s.modal {
                    c.key = key.clone();
                    c.search = rune::TextEdit::new("");
                }
            }));
        }
        head = head.child(crumbs);
    } else {
        head = head.child(el().grow(1.0));
    }
    head = head
        .child(
            field("cards-search", &c.search, "Search all files", |s| match &mut s.modal {
                Some(Modal::Cards(c)) => Some(&mut c.search),
                _ => None,
            })
            .w(240.0)
            .on_input_key(|s: &mut State, k: &KeyEvent, _: &mut Tx| {
                if k.key == Key::Escape {
                    let Some(Modal::Cards(c)) = &mut s.modal else { return false };
                    // Esc first clears the search, then closes.
                    if c.search.text.is_empty() {
                        s.modal = None;
                    } else {
                        c.search = rune::TextEdit::new("");
                    }
                    return true;
                }
                false
            }),
        )
        .child(icon_button("cards-close", "×", "Close (Esc)", true, false, |s, _| close(s)));
    let mut body = col().gap(10.0).grow(1.0).min_h(0.0).child(head);
    if items.is_empty() || total > act::MAX_CARDS {
        let msg = if items.is_empty() {
            if searching { "No files match.".to_string() } else { "This folder is empty.".to_string() }
        } else {
            format!("Showing {} of {total}. Search to narrow them down.", act::MAX_CARDS)
        };
        body = body.child(text(msg).font(SMALL).color(MUTED));
    }
    let mut grid = row().key("cards-grid").gap(12.0).flex_wrap();
    for (i, it) in items.iter().enumerate() {
        let thumb: El = match it.path.as_ref().and_then(|p| s.thumbs.get(p)) {
            Some(Some(px)) => el().w_full().h(110.0).pixels_fit(px, SurfaceFit::Fit),
            _ => el().w_full().h(110.0).center().child(text(if it.folder { "📁" } else { "▤" }).font(TextStyle::new(36.0, 400.0)).color(MUTED)),
        };
        let current = it.path.as_deref() == s.path();
        let name = it.name.clone();
        let key = it.key.clone();
        let mut card = col()
            .key(format!("card-{i}"))
            .role("button")
            .label(it.name.clone())
            .help(it.path.clone().unwrap_or_else(|| it.key.clone()))
            .w(160.0)
            .padding(8.0)
            .gap(4.0)
            .radius(8.0)
            .fill(if current { PRESSED } else { WHITE })
            .border(1.0, LINE)
            .hover(HOVER)
            .cursor(Cursor::Pointer)
            .focusable(true)
            .on_press(move |s: &mut State, tx: &mut Tx| act::activate_card(s, i, tx))
            .child(thumb)
            .child(text(it.name.clone()).font(BODY).color(INK).truncate())
            .child(text(it.sub.clone()).font(SMALL).color(MUTED).truncate());
        if it.folder {
            card = card
                .on_secondary_press(move |s: &mut State, p: rune::PointerPress, _: &mut Tx| {
                    s.menu = Some(Menu::Folder { name: name.clone(), key: key.clone(), x: p.x, y: p.y });
                })
                .on_key(move |s: &mut State, k: &KeyEvent, tx: &mut Tx| {
                    if (k.mods.ctrl || k.mods.cmd) && k.key == Key::Text("h".into()) {
                        let Some(it) = act::card_items(s).0.into_iter().nth(i) else { return false };
                        act::hide_folder(s, k.mods.shift, &it.name, &it.key, tx);
                        return true;
                    }
                    false
                });
        } else if let Some(p) = &it.path {
            let path = p.clone();
            let drag_path = p.clone();
            card = card
                .on_secondary_press(move |s: &mut State, pp: rune::PointerPress, _: &mut Tx| {
                    s.menu = Some(Menu::File { path: path.clone(), x: pp.x, y: pp.y });
                })
                .drag_out_any(move || Some(rune::DragItem::new().file(std::path::PathBuf::from(&drag_path))));
        }
        grid = grid.child(card);
    }
    body = body.child(
        col().key("cards-scroll").w_full().grow(1.0).min_h(0.0).scroll(rune::ScrollSpec::default()).child(grid).on_key(|s: &mut State, k: &KeyEvent, _: &mut Tx| {
            if k.key == Key::Backspace
                && let Some(Modal::Cards(c)) = &mut s.modal
                && !c.key.is_empty()
            {
                c.key = c.key.rsplit_once('/').map(|(a, _)| a.to_string()).unwrap_or_default();
                return true;
            }
            false
        }),
    );
    let (ww, wh) = _cx.window_size();
    frame("cards-dialog", "", (ww - 80.0).max(400.0), body.h((wh - 120.0).max(300.0)), close)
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
            .on_submit(|s: &mut State, tx: &mut Tx| act::submit_rename(s, tx)),
        )
        .child(text(error.to_string()).font(SMALL).color(rgb(0xc0, 0x20, 0x20)).wrap())
        .child(row().gap(8.0).child(el().grow(1.0)).child(button("rename-cancel", "Cancel", true, |s, _| close(s))).child(primary("rename-ok", "Rename", act::submit_rename)));
    frame("rename-dialog", "Rename", 420.0, body, close)
}

fn hidden(s: &State) -> El {
    let h = &s.settings.hidden;
    let mut body = col().gap(8.0).child(text("Paperview skips these when it reads a folder. Right-click a folder in the file list to hide it.").font(SMALL).color(MUTED).wrap());
    if h.names.is_empty() && h.paths.is_empty() {
        body = body.child(text("No folders are hidden.").font(BODY).color(MUTED));
    }
    let items = h.names.iter().map(|n| (true, n.clone(), format!("Every folder named \"{n}\""))).chain(h.paths.iter().map(|p| (false, p.clone(), p.clone())));
    for (i, (by_name, value, label)) in items.enumerate() {
        body = body.child(
            row().gap(8.0).items_center()
                .child(text(label).font(BODY).color(INK).truncate().grow(1.0).shrink())
                .child(button(&format!("show-{i}"), "Show again", true, move |s, tx| act::show_hidden_again(s, by_name, &value, tx))),
        );
    }
    body = body.child(row().child(el().grow(1.0)).child(primary("hidden-done", "Done", |s, _| close(s))));
    frame("hidden-dialog", "Hidden folders", 480.0, body, close)
}

const SHORTCUTS: &[(&str, &str)] = &[
    ("Ctrl O", "Open a file"),
    ("Ctrl Shift O", "Open a folder"),
    ("Ctrl L", "Open a folder in WSL"),
    ("Ctrl P", "Quick open: type part of a file name"),
    ("Ctrl W", "Close the file"),
    ("← →", "Previous or next file"),
    ("Alt ← / Alt →", "Back and forward"),
    ("Ctrl F", "Find in the document"),
    ("F3 / Shift F3", "Next or previous match"),
    ("Ctrl Shift G", "Go to page"),
    ("Ctrl B", "Show or hide the file list"),
    ("Ctrl Shift F", "Filter the file list"),
    ("Ctrl G", "Card view of the folder"),
    ("Ctrl H", "Hide the selected folder"),
    ("Ctrl Shift H", "Hide every folder with its name"),
    ("Ctrl I", "Details and outline"),
    ("F5", "Read the file and folder again"),
    ("Shift F5", "Present, one page at a time"),
    ("Ctrl + −", "Zoom, or pinch on a touchpad"),
    ("Ctrl 0", "Fit to the window"),
    ("Ctrl 1", "Actual size"),
    ("Ctrl R", "Turn a picture or PDF"),
    ("F11", "Full screen"),
    ("Ctrl S", "Save a copy with your signature and text"),
    ("Ctrl E", "Export PDF"),
    ("Ctrl Shift P", "Print"),
    ("Delete", "Remove the selected signature or text"),
];

fn keys() -> El {
    let mut list = col().gap(4.0).max_h(440.0).scroll(rune::ScrollSpec::default());
    for (k, what) in SHORTCUTS {
        list = list.child(row().gap(12.0).items_center().child(text(k.to_string()).font(STRONG).color(INK).w(130.0)).child(text(what.to_string()).font(BODY).color(INK)));
    }
    let body = col().gap(12.0).child(list).child(row().child(el().grow(1.0)).child(primary("keys-close", "Close", |s, _| close(s))));
    frame("keys-dialog", "Keyboard shortcuts", 460.0, body, close)
}

fn discard() -> El {
    let body = col().gap(12.0).child(text("You have added items that are not saved. Discard them?").font(BODY).color(INK).wrap()).child(
        row().gap(8.0)
            .child(el().grow(1.0))
            .child(button("discard-cancel", "Cancel", true, |s, _| close(s)))
            .child(primary("discard-ok", "Discard", |s, tx| {
                if let Some(Modal::Discard(then)) = s.modal.take() {
                    s.stamps.clear();
                    s.selected = None;
                    s.editing = None;
                    then(s, tx);
                }
            })),
    );
    frame("discard-dialog", "Unsaved items", 420.0, body, close)
}

/// Links always ask first: polite, and a document can't quietly send anything out by opening
/// an address with data in it.
fn link(url: &str) -> El {
    let shown = if url.len() > 300 { format!("{}…", &url[..300]) } else { url.to_string() };
    let title = if url.starts_with("mailto:") { "Write an email?" } else { "Open this link in your browser?" };
    let u = url.to_string();
    let body = col().gap(12.0).child(text(shown).font(SMALL).color(MUTED).wrap()).child(
        row().gap(8.0)
            .child(el().grow(1.0))
            .child(button("link-cancel", "Cancel", true, |s, _| close(s)))
            .child(primary("link-open", "Open", move |s, tx| {
                s.modal = None;
                let _ = tx.open_url(&u);
            })),
    );
    frame("link-dialog", title, 460.0, body, close)
}

// ---------- menus ----------

fn menu_item(key: &str, label: &str, f: impl Fn(&mut State, &mut Tx) + 'static) -> El {
    el().key(key.to_string())
        .role("menuitem")
        .label(label.to_string())
        .w_full()
        .h(28.0)
        .px(10.0)
        .items_center()
        .radius(5.0)
        .hover(HOVER)
        .cursor(Cursor::Pointer)
        .focusable(true)
        .on_press(move |s: &mut State, tx: &mut Tx| {
            s.menu = None;
            f(s, tx);
        })
        .child(text(label.to_string()).font(BODY).color(INK))
}

pub fn menu(s: &State, m: &Menu) -> El {
    let _ = s;
    let (x, y, items) = match m {
        Menu::Folder { name, key, x, y } => {
            let (n1, k1, n2, k2) = (name.clone(), key.clone(), name.clone(), key.clone());
            (*x, *y, vec![
                menu_item("menu-hide-path", &format!("Hide \"{name}\""), move |s, tx| act::hide_folder(s, false, &n1, &k1, tx)),
                menu_item("menu-hide-name", &format!("Hide every folder named \"{name}\""), move |s, tx| act::hide_folder(s, true, &n2, &k2, tx)),
            ])
        }
        Menu::File { path, x, y } => {
            let (p1, p2, p3, p4) = (path.clone(), path.clone(), path.clone(), path.clone());
            (*x, *y, vec![
                menu_item("menu-open", "Open in its usual app", move |s, tx| act::open_default(s, &p1, tx)),
                menu_item("menu-show", "Show in Explorer", move |s, tx| act::show_in_folder(s, &p2, tx)),
                menu_item("menu-copy", "Copy path", move |s, tx| act::copy_path(s, &p3, tx)),
                menu_item("menu-rename", "Rename…", move |s, tx| act::ask_rename(s, p4.clone(), tx)),
            ])
        }
    };
    let panel = items.into_iter().fold(
        col().key("menu").role("menu").w(260.0).padding(4.0).gap(1.0).radius(8.0).fill(WHITE).border(1.0, LINE).shadow(6.0, 20.0, Color { r: 0.0, g: 0.0, b: 0.0, a: 0.2 })
            .modal(true, |s: &mut State| s.menu = None),
        |p, e| p.child(e),
    );
    el().key("menu-host").absolute(0.0, 0.0).w_full().h_full().child(panel.absolute(x, y))
}

