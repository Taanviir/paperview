//! Items land in the paragraph they were shown next to, and the saved package stays valid.

use super::*;

const SAMPLE: &[u8] = include_bytes!("../../../tests/fixtures/sample.docx");

// 1x1 transparent PNG
const PNG: &[u8] = &[
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
    0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x44, 0x41,
    0x54, 0x78, 0xDA, 0x63, 0x60, 0x60, 0x60, 0xF8, 0x5F, 0x0F, 0x00, 0x02, 0x87, 0x01, 0x80, 0xEB, 0x47, 0xBA, 0x92, 0x00,
    0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
];

fn part(zip: &[u8], name: &str) -> Option<String> {
    let mut z = zip::ZipArchive::new(Cursor::new(zip)).ok()?;
    zip_text(&mut z, name)
}

#[test]
fn paragraphs_in_viewer_order() {
    let info = read(SAMPLE).unwrap();
    let firsts: Vec<String> = info.paras.iter().map(|p| p.text.chars().take(2).collect()).collect();
    assert_eq!(firsts, ["P0", "P1", "P2", "P3", "P4", "P5"]);
    assert!(info.paras[1].in_table && info.paras[2].in_table && !info.paras[3].in_table);
    assert!((info.margin_left - 96.0).abs() < 0.01);
}

#[test]
fn stamps_land_in_their_paragraphs() {
    let out = stamp(
        SAMPLE,
        &[
            Stamp { para: 5, x: 10.0, y: -4.0, w: 180.0, h: 60.0, png: PNG.to_vec() },
            Stamp { para: 2, x: 0.0, y: 0.0, w: 50.0, h: 20.0, png: PNG.to_vec() },
        ],
    )
    .unwrap();
    let xml = part(&out, "word/document.xml").unwrap();
    let reread = parse_body(&xml, &Styles::default());
    assert_eq!(reread.paras.len(), 6, "the walk still finds the same paragraphs");
    let with_drawing: Vec<&str> = xml
        .split("<w:p>")
        .filter(|p| p.contains("<w:drawing>"))
        .map(|p| if p.contains("P5") { "P5" } else if p.contains("P2") { "P2" } else { "?" })
        .collect();
    assert_eq!(with_drawing.len(), 2);
    assert!(with_drawing.contains(&"P5") && with_drawing.contains(&"P2"));
    assert!(xml.contains("<wp:posOffset>95250</wp:posOffset>"), "10px");
    assert!(xml.contains("<wp:posOffset>-38100</wp:posOffset>"), "-4px");
    assert!(xml.contains(r#"cx="1714500" cy="571500""#), "180 x 60 px");
    let rels = part(&out, "word/_rels/document.xml.rels").unwrap();
    assert_eq!(rels.matches("relationships/image").count(), 2);
    let mut z = zip::ZipArchive::new(Cursor::new(&out[..])).unwrap();
    assert!(z.by_name("word/media/stamp1.png").is_ok() && z.by_name("word/media/stamp2.png").is_ok());
    assert!(part(&out, "[Content_Types].xml").unwrap().contains(r#"Extension="png""#));
    // Stamping the stamped file again keeps adding, without clashing names.
    let again = stamp(&out, &[Stamp { para: 0, x: 0.0, y: 0.0, w: 10.0, h: 10.0, png: PNG.to_vec() }]).unwrap();
    let mut z = zip::ZipArchive::new(Cursor::new(&again[..])).unwrap();
    assert!(z.by_name("word/media/stamp3.png").is_ok());
}

#[test]
fn anchors_follow_drawn_lines() {
    use crate::doc::pdf::{PageText, TextLine};
    let info = read(SAMPLE).unwrap();
    let line = |t: &str, y: f32| TextLine { text: t.into(), boxes: t.chars().enumerate().map(|(i, _)| [96.0 + i as f32 * 6.0, y, 6.0, 14.0]).collect() };
    let pages = vec![
        PageText { lines: vec![line("P0 intro", 96.0), line("P1 cell A P2 cell B", 120.0), line("P3 in content control", 150.0), line("P4 before break", 170.0)] },
        PageText { lines: vec![line("still P4", 96.0), line("P5 Signature:", 120.0)] },
    ];
    let places = locate(&info.paras, &pages);
    assert_eq!(places[0].map(|s| (s.page, s.top)), Some((0, 96.0)));
    assert_eq!(places[5].map(|s| (s.page, s.top)), Some((1, 120.0)));
    let a = anchor_for(&info, &places, 1, 200.0, 140.0, 40.0).unwrap();
    assert_eq!(a.para, 5);
    let before = info.paras[5].space_before;
    assert!((a.x - 104.0).abs() < 0.01 && (a.y - (20.0 + before)).abs() < 0.01, "from above the space before ({before}px)");
    // Above every paragraph on the page: the first one there.
    assert_eq!(anchor_for(&info, &places, 0, 100.0, 10.0, 40.0).unwrap().para, 0);
    // Cells sharing a line: each starts where its own words do.
    assert_eq!(places[1].map(|s| s.left), Some(96.0));
    assert_eq!(places[2].map(|s| s.left), Some(96.0 + 10.0 * 6.0), "\"P2\" is the 11th char of its line");
}
