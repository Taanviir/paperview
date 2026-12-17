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
    let files: Vec<String> = ["agreement.docx", "budget.xlsx", "pic.png", "review.pptx", "sample.docx"].iter().map(|f| fixture(f)).collect();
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
];
