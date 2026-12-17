//! The window driven as a person would: clicks, drags and keys on a headless runtime.

use rune::{Env, Key, KeyEvent, Mods, Runtime};

use crate::state::{Modal, StampKind, State};

fn runtime(scene: &str) -> Runtime<State> {
    let mut rt = crate::build_app().headless_runtime((1100.0, 780.0), Env { system_dark: false, scale: 1.0 });
    let set = crate::scenes::SCENES.iter().find(|(n, _)| *n == scene).unwrap().1;
    set(&mut rt.state);
    for _ in 0..3 {
        rt.frame(1.0 / 60.0);
    }
    rt
}

fn click(rt: &mut Runtime<State>, key: &str) {
    let (x, y) = rt.find(key).unwrap_or_else(|| panic!("{key} is on screen"));
    rt.pointer_down(x, y);
    rt.pointer_up(x, y);
    for _ in 0..3 {
        rt.frame(1.0 / 60.0);
    }
}

fn press(rt: &mut Runtime<State>, key: Key, mods: Mods) {
    rt.key(KeyEvent { key, mods });
    for _ in 0..3 {
        rt.frame(1.0 / 60.0);
    }
}

fn ctrl() -> Mods {
    Mods { ctrl: true, cmd: !cfg!(target_os = "macos"), ..Mods::NONE }
}

#[test]
fn draw_a_signature_and_place_it() {
    let mut rt = runtime("docx");
    click(&mut rt, "btn-sign");
    assert!(matches!(rt.state.modal, Some(Modal::Signature(_))));
    let (x, y) = rt.find("sign-pad").unwrap();
    rt.pointer_down(x - 100.0, y);
    for i in 0..10 {
        rt.pointer_move(x - 100.0 + i as f32 * 20.0, y + if i % 2 == 0 { -20.0 } else { 20.0 });
        rt.frame(1.0 / 60.0);
    }
    rt.pointer_up(x + 100.0, y);
    rt.frame(1.0 / 60.0);
    let Some(Modal::Signature(pad)) = &rt.state.modal else { panic!() };
    assert!(pad.strokes.iter().map(Vec::len).sum::<usize>() > 5, "the drag drew a stroke");
    click(&mut rt, "sign-place");
    assert!(rt.state.modal.is_none());
    assert_eq!(rt.state.stamps.len(), 1);
    assert!(matches!(rt.state.stamps[0].kind, StampKind::Image { .. }));
    assert_eq!(rt.state.stamps[0].w, 180.0);
    // Dragging it moves it; Delete removes it.
    let id = rt.state.stamps[0].id;
    let before = (rt.state.stamps[0].x, rt.state.stamps[0].y);
    let (sx, sy) = rt.find(&format!("stamp-{id}")).unwrap();
    rt.pointer_down(sx, sy);
    rt.pointer_move(sx + 30.0, sy + 40.0);
    rt.frame(1.0 / 60.0);
    rt.pointer_up(sx + 30.0, sy + 40.0);
    rt.frame(1.0 / 60.0);
    let z = rt.state.z();
    let after = (rt.state.stamps[0].x, rt.state.stamps[0].y);
    assert!((after.0 - before.0 - 30.0 / z).abs() < 2.0 && (after.1 - before.1 - 40.0 / z).abs() < 2.0, "{before:?} -> {after:?}");
    press(&mut rt, Key::Delete, Mods::NONE);
    assert!(rt.state.stamps.is_empty());
}

#[test]
fn text_and_date_items() {
    let mut rt = runtime("docx");
    click(&mut rt, "btn-date");
    assert_eq!(rt.state.stamps.len(), 1);
    let StampKind::Text { text, .. } = &rt.state.stamps[0].kind else { panic!() };
    assert_eq!(*text, crate::util::today_long());
    // Up in the size box makes it one point bigger.
    click(&mut rt, "text-size");
    press(&mut rt, Key::Up, Mods::NONE);
    let StampKind::Text { size, .. } = &rt.state.stamps[0].kind else { panic!() };
    assert_eq!(*size, 13.0);
    click(&mut rt, "btn-every");
    assert_eq!(rt.state.stamps.len(), 2, "a copy on the other page");
    assert_eq!(rt.state.stamps[1].page, 1);
}

#[test]
fn keys_toggle_panels_and_zoom() {
    let mut rt = runtime("docx");
    let shown = rt.state.settings.sidebar_hidden;
    press(&mut rt, Key::Command('b'), ctrl());
    assert_ne!(rt.state.settings.sidebar_hidden, shown);
    press(&mut rt, Key::Command('i'), ctrl());
    assert!(rt.state.info.is_some());
    let z = rt.state.z();
    press(&mut rt, Key::Command('='), ctrl());
    assert!(!rt.state.fit && (rt.state.z() - ((z + 0.1) * 10.0).round() / 10.0).abs() < 0.01);
    press(&mut rt, Key::Command('0'), ctrl());
    assert!(rt.state.fit);
    press(&mut rt, Key::Function(1), Mods::NONE);
    assert!(matches!(rt.state.modal, Some(Modal::Keys)));
    press(&mut rt, Key::Escape, Mods::NONE);
    assert!(rt.state.modal.is_none());
}

#[test]
fn find_marks_matches() {
    let mut rt = runtime("docx");
    press(&mut rt, Key::Command('f'), ctrl());
    assert!(rt.state.find.is_some());
    for c in "lorem".chars() {
        press(&mut rt, Key::Text(c.to_string()), Mods::NONE);
    }
    let f = rt.state.find.as_ref().unwrap();
    assert!(f.matches.len() >= 30, "{} matches", f.matches.len());
    assert!(f.matches.iter().all(|m| !m.boxes.is_empty()));
    assert_eq!(f.index, Some(0));
}

#[test]
fn file_list_folds_filters_and_steps() {
    let mut rt = runtime("docx");
    // The folder "sub" and its file, then the six files.
    assert_eq!(rt.state.rows.len(), 8);
    assert!(rt.state.rows[0].folder);
    press(&mut rt, Key::Right, Mods::NONE);
    assert!(rt.state.path().unwrap().ends_with("budget.xlsx") || rt.state.open_seq > 0, "Right steps to the next file");
    rt.state.filter = rune::TextEdit::new("pic");
    rt.state.rebuild_rows();
    assert_eq!(rt.state.rows.len(), 1);
    rt.state.filter = rune::TextEdit::new("");
    rt.state.rebuild_rows();
    crate::actions::toggle_folder(&mut rt.state, "sub");
    assert_eq!(rt.state.rows.len(), 7, "folding sub hides its file");
}
