//! Scenes for headless runs (`--scene NAME --snap out.png`): each loads a sample file from
//! tests/fixtures without waiting on background work, so a snapshot shows it drawn.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use rune::{Pixels, TextEdit};

use crate::doc::{self, Body};
use crate::state::*;

fn fixture(name: &str) -> String {
    format!("{}/tests/fixtures/{name}", env!("CARGO_MANIFEST_DIR"))
}

fn open(s: &mut State, name: &str) {
    let path = fixture(name);
    let Ok(bytes) = std::fs::read(&path) else { return };
    let Ok(loaded) = doc::load(&path, bytes, 0) else { return };
    let mut rasters = HashMap::new();
    if let Body::Pdf(p) = &loaded.body {
        for i in 0..p.doc.pages.len() {
            if let Some((w, h, rgba)) = p.doc.render(i, 2.0) {
                rasters.insert(i, (2.0, Pixels::from_rgba(w, h, rgba)));
            }
        }
    }
    let image = match &loaded.body {
        Body::Image(i) => Some(Pixels::from_rgba(i.full.w, i.full.h, i.full.data.clone())),
        _ => None,
    };
    let dir = crate::kinds::dir_name(&path);
    let files: Vec<String> = ["agreement.docx", "budget.xlsx", "notes.md", "pic.png", "review.pptx", "sample.docx", "sub/inner.pdf"].iter().map(|f| fixture(f)).collect();
    s.doc = Some(OpenDoc { loaded, rotation: 0, sheet: 0, rasters, rendering: HashSet::new(), image });
    s.files = Arc::new(files);
    s.root = Some(dir);
    s.fit = true;
    s.rebuild_rows();
}

pub const SCENES: &[(&str, fn(&mut State))] = &[
    ("empty", |_| {}),
    ("docx", |s| open(s, "agreement.docx")),
    ("docx-signed", |s| {
        open(s, "agreement.docx");
        let png = crate::textpng::strokes(&[vec![[10.0, 40.0], [30.0, 10.0], [50.0, 45.0], [70.0, 15.0], [95.0, 35.0]]], 0.0, 0.0, 110.0, 55.0, 2.0);
        let px = Pixels::from_rgba(png.w, png.h, png.data.clone());
        s.add_stamp(StampKind::Image { png: Arc::new(png), pixels: px }, 180.0, 90.0, Some(1), Some((420.0, 440.0)));
        s.add_stamp(StampKind::Text { text: crate::util::today_long(), size: 12.0, color: [0x11, 0x11, 0x11] }, 150.0, 22.0, Some(1), Some((96.0, 500.0)));
    }),
    ("pptx", |s| open(s, "review.pptx")),
    ("sheet", |s| open(s, "budget.xlsx")),
    ("image", |s| open(s, "pic.png")),
    ("find", |s| {
        open(s, "agreement.docx");
        s.find = Some(Find { input: TextEdit::new("lorem"), matches: Vec::new(), index: None });
    }),
    ("info", |s| {
        open(s, "agreement.docx");
        s.settings.info_shown = true;
        crate::actions::update_info(s);
    }),
    ("signature", |s| {
        open(s, "agreement.docx");
        s.modal = Some(Modal::Signature(SignPad { strokes: vec![vec![[60.0, 120.0], [120.0, 60.0], [180.0, 130.0], [240.0, 70.0], [320.0, 110.0]]], loaded: None, saved: Vec::new() }));
    }),
    ("keys", |s| s.modal = Some(Modal::Keys)),
    ("md", |s| open(s, "notes.md")),
    ("cards", |s| {
        open(s, "agreement.docx");
        s.modal = Some(Modal::Cards(Cards { key: String::new(), search: TextEdit::new(""), focus: 0, hover: Some(0) }));
    }),
    ("quick", |s| {
        open(s, "agreement.docx");
        s.history.stack = vec![fixture("budget.xlsx"), fixture("pic.png")];
        s.modal = Some(Modal::Quick(QuickOpen { input: TextEdit::new("re"), items: Vec::new(), pick: 0 }));
        crate::actions::fill_quick(s);
    }),
    ("quick-long", |s| {
        open(s, "agreement.docx");
        let items = (0..40).map(|i| (fixture(&format!("reports/run-{i}/report-brief-with-a-long-name-{i}.docx")), false)).collect();
        s.modal = Some(Modal::Quick(QuickOpen { input: TextEdit::new("report"), items, pick: 0 }));
    }),
    ("open", |s| {
        let places = crate::picker::Places {
            home: "C:\\Users\\me".into(),
            folders: vec!["C:\\Users\\me\\Documents".into(), "C:\\Users\\me\\Downloads".into()],
            drives: vec!["C:\\".into(), "D:\\".into()],
            distros: vec!["Ubuntu".into()],
        };
        s.settings.recent_folders = vec!["C:\\Users\\me\\Documents\\Contracts".into(), "\\\\wsl.localhost\\Ubuntu\\home\\me\\notes".into()];
        s.modal = Some(Modal::Open(OpenPanel {
            distro: None,
            input: TextEdit::new(""),
            places: Some(places.clone()),
            lists: HashMap::new(),
            homes: HashMap::new(),
            choices: Vec::new(),
            more: 0,
            empty: String::new(),
            pick: 0,
            starting: None,
        }));
        crate::actions::update_panel(s);
    }),
    ("open-folder", |s| {
        let dir = fixture("");
        let mut lists = HashMap::new();
        lists.insert(dir.clone(), Some(crate::picker::list(&dir)));
        s.modal = Some(Modal::Open(OpenPanel {
            distro: None,
            input: TextEdit::new(dir),
            places: Some(crate::picker::Places { home: "/home/me".into(), ..Default::default() }),
            lists,
            homes: HashMap::new(),
            choices: Vec::new(),
            more: 0,
            empty: String::new(),
            pick: 2,
            starting: None,
        }));
        crate::actions::update_panel(s);
    }),
    ("menu", |s| {
        open(s, "agreement.docx");
        s.menu = Some(Menu::File { path: fixture("pic.png"), x: 120.0, y: 300.0 });
    }),
    ("rename", |s| {
        open(s, "agreement.docx");
        s.modal = Some(Modal::Rename { path: fixture("pic.png"), input: TextEdit::new("pic.png"), error: "A file named \"pic.png\" is already there.".into() });
    }),
    ("hidden", |s| {
        open(s, "agreement.docx");
        s.settings.hidden.names = vec!["node_modules".into(), "dist".into()];
        s.settings.hidden.paths = vec![r"C:\Users\me\Documents\old".into()];
        s.modal = Some(Modal::Hidden);
    }),
];
