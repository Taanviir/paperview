//! Every kind of file opens, its text is found where it's drawn, and signed copies save.

use super::*;

fn fixture(name: &str) -> (String, Vec<u8>) {
    let path = format!("{}/tests/fixtures/{name}", env!("CARGO_MANIFEST_DIR"));
    let bytes = std::fs::read(&path).unwrap();
    (path, bytes)
}

#[test]
fn word_document_pages_text_and_anchors() {
    let (path, bytes) = fixture("agreement.docx");
    let l = load(&path, bytes, 0).unwrap();
    let Body::Pdf(p) = &l.body else { panic!("drawn through PDF") };
    assert!(p.doc.pages.len() >= 2);
    let first: String = p.text[0].lines.iter().map(|l| l.text.clone()).collect::<Vec<_>>().join("\n");
    assert!(first.contains("Service Agreement"), "title found in the drawn text: {first}");
    let (info, places) = p.docx.as_ref().unwrap();
    let found = places.iter().filter(|x| x.is_some()).count();
    let with_text = info.paras.iter().filter(|p| !p.text.trim().is_empty()).count();
    assert!(found * 10 >= with_text * 8, "most paragraphs located: {found} of {with_text}");
    assert!(l.outline.iter().any(|h| h.title.contains("Scope")), "headings in the outline");
    // A line's boxes sit where the text is: inside the page, a sane height.
    let line = &p.text[0].lines[0];
    let r = line.rect();
    assert!(r[0] > 0.0 && r[0] < p.doc.pages[0].w && r[3] > 8.0 && r[3] < 60.0, "{r:?}");
}

#[test]
fn slides_sheets_pictures_and_text() {
    let (path, bytes) = fixture("review.pptx");
    let Body::Pdf(p) = load(&path, bytes, 0).unwrap().body else { panic!() };
    assert_eq!(p.doc.pages.len(), 4);
    assert!(p.doc.pages[0].w > p.doc.pages[0].h, "slides are wide");

    let (path, bytes) = fixture("budget.xlsx");
    let Body::Sheet(wb) = load(&path, bytes, 0).unwrap().body else { panic!() };
    assert_eq!(wb.sheets.len(), 2);
    assert_eq!(wb.sheets[0].rows[0][0].as_ref().unwrap().text, "Category");
    assert!(wb.sheets[0].widths[0] > 100.0, "column A is wide in the file");

    let (path, bytes) = fixture("pic.png");
    let Body::Image(i) = load(&path, bytes.clone(), 0).unwrap().body else { panic!() };
    assert_eq!((i.w, i.h), (400.0, 200.0));
    let Body::Image(i) = load(&path, bytes, 90).unwrap().body else { panic!() };
    assert_eq!((i.w, i.h, i.full.w), (200.0, 400.0, 200));
}

#[test]
fn pdf_stamp_save_and_export() {
    let (_, docx) = fixture("agreement.docx");
    let pdf = office2pdf::convert_bytes(&docx, office2pdf::config::Format::Docx, &Default::default()).unwrap().pdf;
    let doc = pdf::PdfDoc::open(std::sync::Arc::new(pdf), 0).unwrap();
    let png = image::Rgba { w: 4, h: 2, data: vec![255, 0, 0, 255].repeat(8) };
    let out = crate::save::stamp_pdf(&doc, &[crate::save::Placed { page: 1, x: 100.0, y: 200.0, w: 80.0, h: 40.0, png }]).ok().unwrap();
    let again = pdf::PdfDoc::open(std::sync::Arc::new(out), 0).unwrap();
    assert_eq!(again.pages.len(), doc.pages.len());
    // The red box shows on page 2 where it was put, and the page's text is still text.
    let (w, _, rgba) = again.render(1, 1.0).unwrap();
    let px = |x: u32, y: u32| &rgba[((y * w + x) * 4) as usize..][..3];
    assert_eq!(px(140, 220), [255, 0, 0]);
    assert!(!again.text()[0].lines.is_empty());
    // Turned pages put the item back the same way up.
    let turned = pdf::PdfDoc::open(doc.bytes.clone(), 90).unwrap();
    let png = image::Rgba { w: 4, h: 2, data: vec![0, 0, 255, 255].repeat(8) };
    let out = crate::save::stamp_pdf(&turned, &[crate::save::Placed { page: 0, x: 300.0, y: 100.0, w: 80.0, h: 40.0, png }]).ok().unwrap();
    let back = pdf::PdfDoc::open(std::sync::Arc::new(out), 90).unwrap();
    let (w, _, rgba) = back.render(0, 1.0).unwrap();
    assert_eq!(&rgba[((120 * w + 340) * 4) as usize..][..3], [0, 0, 255]);

    let pages = vec![(100.0, 150.0, image::Rgba { w: 200, h: 300, data: vec![255; 200 * 300 * 4] })];
    let exported = crate::save::pages_to_pdf(&pages).unwrap();
    assert_eq!(pdf::PdfDoc::open(std::sync::Arc::new(exported), 0).unwrap().pages.len(), 1);
}

#[test]
#[ignore]
fn debug_locate() {
    let (path, bytes) = fixture("agreement.docx");
    let l = load(&path, bytes, 0).unwrap();
    let Body::Pdf(p) = &l.body else { panic!() };
    for (i, t) in p.text.iter().enumerate() {
        for line in &t.lines {
            println!("page {i} y={:.0} {:?}", line.rect()[1], line.text);
        }
    }
    let (info, places) = p.docx.as_ref().unwrap();
    for (para, at) in info.paras.iter().zip(places) {
        println!("{at:?} {:?}", para.text);
    }
}
