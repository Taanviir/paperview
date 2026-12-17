#![forbid(unsafe_code)]
#![cfg_attr(all(windows, not(feature = "console")), windows_subsystem = "windows")]

mod actions;
mod doc;
mod kinds;
mod save;
mod scan;
mod scenes;
mod settings;
mod state;
mod textpng;
mod tree;
mod ui;
mod util;

use std::time::Duration;

use rune::{App, AppSpec, CloseResponse, Key, KeyEvent, Tx, WindowPlacement};

use crate::actions as act;
use crate::settings::{SavedPlacement, Settings};
use crate::state::{Modal, State};

fn init() -> State {
    State::new(Settings::load())
}

/// Each frame: draw the pages coming into view, start card previews, and let a toast go.
fn poll(s: &mut State, now: f64, _tx: &mut Tx) -> bool {
    s.now = now;
    let mut changed = false;
    if let Some((_, until)) = &s.toast
        && *until <= now
    {
        s.toast = None;
        changed = true;
    }
    // A fitted file follows the window as it's resized.
    if s.fit && s.doc.is_some() {
        let z = s.fit_zoom();
        if (z - s.zoom).abs() > 0.001 {
            s.zoom = z;
            changed = true;
        }
    }
    changed |= act::schedule_renders(s, 2.0);
    if let Some(Modal::Cards(_)) = &s.modal {
        let (items, _) = act::card_items(s);
        let wanted: Vec<String> = items
            .iter()
            .filter_map(|it| it.path.clone())
            .filter(|p| matches!(kinds::kind_of(p), Some(kinds::Kind::Image | kinds::Kind::Pdf)) && !s.thumbs.contains_key(p))
            .take(60)
            .collect();
        if !wanted.is_empty() {
            s.thumbs_wanted = wanted.into_iter().rev().collect();
            act::pump_thumbs(s);
        }
    }
    changed
}

/// Shortcuts that work anywhere, even with a text box focused, as long as no dialog is open.
fn on_key_capture(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    let m = k.mods;
    let ctrl = m.ctrl || m.cmd;
    if s.modal.is_some() || s.menu.is_some() {
        if k.key == Key::Escape {
            s.modal = None;
            s.menu = None;
            return true;
        }
        return false;
    }
    if s.presenting {
        return on_present_key(s, k, tx);
    }
    let letter = |c: char| match &k.key {
        Key::Command(x) => x.eq_ignore_ascii_case(&c),
        Key::Text(t) => t.eq_ignore_ascii_case(&c.to_string()),
        _ => false,
    };
    if ctrl && m.shift && letter('o') {
        act::open_folder_dialog(s, tx);
    } else if ctrl && letter('o') {
        act::open_dialog(s, tx);
    } else if ctrl && letter('l') {
        act::open_wsl(s, tx);
    } else if ctrl && letter('w') {
        act::close_file(s, tx);
    } else if ctrl && letter('b') {
        s.settings.sidebar_hidden = !s.settings.sidebar_hidden;
        s.settings.save();
    } else if ctrl && m.shift && letter('g') {
        ui::ask_page(s, tx);
    } else if ctrl && letter('g') {
        act::open_cards(s, tx);
    } else if ctrl && m.shift && letter('p') {
        act::print(s, tx);
    } else if ctrl && letter('p') {
        act::open_quick(s, tx);
    } else if m.alt && matches!(k.key, Key::Left | Key::Right) {
        act::go_history(s, if k.key == Key::Left { -1 } else { 1 }, tx);
    } else if ctrl && letter('h') {
        let row = s.list_focus.and_then(|i| s.rows.get(i)).filter(|r| r.folder).cloned();
        match row {
            Some(r) if tx.focus_within("doc-list") => act::hide_folder(s, m.shift, &r.name, &r.key, tx),
            _ => s.toast("Select a folder in the file list or the card view, then press Ctrl+H.", tx),
        }
    } else if ctrl && m.shift && letter('f') {
        if s.root.is_some() {
            s.settings.sidebar_hidden = false;
            tx.focus("doc-filter", true);
        } else {
            tx.focus("doc-list", true);
        }
    } else if ctrl && letter('f') {
        act::open_find(s, tx);
    } else if k.key == Key::Function(3) {
        if s.find.is_some() {
            act::step_find(s, if m.shift { -1 } else { 1 }, tx);
        } else {
            act::open_find(s, tx);
        }
    } else if k.key == Key::Function(5) && m.shift {
        act::present(s, tx);
    } else if k.key == Key::Function(5) {
        act::reread(s, tx);
    } else if ctrl && letter('i') {
        let shown = !s.settings.info_shown;
        act::set_info(s, shown);
    } else if ctrl && letter('r') {
        act::rotate(s, if m.shift { -90 } else { 90 }, tx);
    } else if k.key == Key::Function(1) || (ctrl && letter('/')) {
        s.modal = Some(Modal::Keys);
    } else if k.key == Key::Function(11) {
        tx.toggle_full_screen();
    } else if ctrl && letter('1') {
        s.zoom_by_hand(1.0, None, tx);
    } else if ctrl && letter('s') {
        act::save(s, tx);
    } else if ctrl && letter('e') {
        act::export_pdf(s, tx);
    } else if ctrl && (letter('=') || letter('+')) {
        s.zoom_step(0.1, tx);
    } else if ctrl && letter('-') {
        s.zoom_step(-0.1, tx);
    } else if ctrl && letter('0') {
        s.fit(tx);
    } else {
        return false;
    }
    true
}

/// Keys nothing focused used: deselecting, removing items, and stepping through files.
fn on_key(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    if s.modal.is_some() || tx.text_focused() {
        return false;
    }
    let plain = !(k.mods.ctrl || k.mods.cmd || k.mods.alt);
    match k.key {
        Key::Escape if s.selected.is_some() => s.select(None),
        Key::Escape if s.find.is_some() => s.find = None,
        Key::Delete | Key::Backspace if s.selected.is_some() => {
            if let Some(id) = s.selected {
                s.remove_stamp(id);
            }
        }
        Key::Left | Key::Right if plain && s.selected.is_none() => act::step_file(s, if k.key == Key::Left { -1 } else { 1 }, tx),
        _ => return false,
    }
    true
}

/// Keys while presenting: arrows and Space move by page, Esc ends it.
fn on_present_key(s: &mut State, k: &KeyEvent, tx: &mut Tx) -> bool {
    match &k.key {
        Key::Right | Key::Down | Key::PageDown | Key::Enter => act::present_step(s, 1, tx),
        Key::Text(t) if t == " " => act::present_step(s, 1, tx),
        Key::Left | Key::Up | Key::PageUp | Key::Backspace => act::present_step(s, -1, tx),
        Key::Home => s.show_whole(0, tx),
        Key::End => {
            let n = s.doc.as_ref().map(|d| d.pages().len()).unwrap_or(1);
            s.show_whole(n.saturating_sub(1), tx);
        }
        Key::Escape => act::end_present(s, tx),
        _ => return false,
    }
    true
}

/// Closing with unsaved items asks first. The session is kept either way.
fn on_close_request(s: &mut State, _tx: &mut Tx) -> CloseResponse {
    s.stop_editing();
    s.save_session();
    if s.stamps.is_empty() {
        return CloseResponse::Close;
    }
    s.modal = Some(Modal::Discard(Box::new(|_, tx| tx.close_window())));
    CloseResponse::Defer
}

fn on_placement(s: &mut State, p: WindowPlacement, _tx: &mut Tx) -> bool {
    s.settings.window = Some(SavedPlacement::from(&p));
    false
}

/// The app with its hooks, before it gets its state. Tests build their runtime from this too.
fn build_app() -> App<State> {
    let placement = Settings::load().window.map(|p| p.to_placement());
    let mut app = App::new(AppSpec::<State> {
        min_size: Some((560.0, 400.0)),
        poll: Some(poll),
        on_key: Some(on_key),
        scenes: scenes::SCENES,
        ..AppSpec::new("Paperview RS", (1100.0, 850.0), init, ui::view)
    })
    .on_key_capture(on_key_capture)
    .on_close_request(on_close_request)
    .on_placement(on_placement)
    .on_open_args(|s: &mut State, args: rune::LaunchArgs, tx: &mut Tx| {
        if let Some(p) = act::path_from_args(args.args(), args.cwd()) {
            act::open_any(s, p, tx);
        }
    })
    .on_open_files(|s: &mut State, files: &[std::path::PathBuf], tx: &mut Tx| {
        if let Some(p) = files.first() {
            act::open_any(s, p.to_string_lossy().to_string(), tx);
        }
    });
    if let Some(p) = placement {
        app = app.window_placement(p);
    }
    app
}

fn main() {
    let headless = rune::is_headless();
    rune::set_app_id("com.taanviir.paperview-rs");
    // A second launch hands its file or folder to the window already open.
    if !headless && !rune::single_instance("com.taanviir.paperview-rs") {
        return;
    }
    let app = build_app();
    let handle = app.handle();
    // A headless run's arguments are its own flags and their values, never a file to open.
    let args: Vec<std::ffi::OsString> = if headless { Vec::new() } else { std::env::args_os().skip(1).collect() };
    app.init(move || {
        let mut s = init();
        s.app = Some(handle.clone());
        let first = act::path_from_args(&args, std::env::current_dir().ok().as_deref());
        handle.update(move |s: &mut State, tx: &mut Tx| {
            if !rune::is_headless() {
                act::find_wsl(s);
                act::check_release(s);
            }
            // A file or folder Paperview was started with wins over the last session.
            match first {
                Some(p) => act::open_any(s, p, tx),
                None => act::restore_session(s, tx),
            }
            tx.wake_after(Duration::from_secs(8));
        });
        s
    })
    .run();
}

#[cfg(test)]
mod ui_tests;
