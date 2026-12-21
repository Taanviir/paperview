//! Saving signed copies: items written onto the original PDF, into a Word document as floating
//! pictures, or drawn onto a picture at full size. And Export PDF: every page as a picture
//! with its items, at the page's own size.

use lopdf::{Dictionary, Document, Object, ObjectId, Stream, dictionary};

use crate::doc::image::Rgba;
use crate::doc::pdf::{PT, PdfDoc};

/// One item to write: its picture and where it sits on a page, in CSS pixels as shown.
pub struct Placed {
    pub page: usize,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub png: Rgba,
}

fn image_xobject(doc: &mut Document, img: &Rgba) -> ObjectId {
    let mut rgb = Vec::with_capacity((img.w * img.h * 3) as usize);
    let mut alpha = Vec::with_capacity((img.w * img.h) as usize);
    for px in img.data.chunks_exact(4) {
        rgb.extend_from_slice(&px[..3]);
        alpha.push(px[3]);
    }
    let mut smask = Stream::new(
        dictionary! {
            "Type" => "XObject", "Subtype" => "Image",
            "Width" => img.w as i64, "Height" => img.h as i64,
            "ColorSpace" => "DeviceGray", "BitsPerComponent" => 8,
        },
        alpha,
    );
    let _ = smask.compress();
    let smask_id = doc.add_object(smask);
    let mut stream = Stream::new(
        dictionary! {
            "Type" => "XObject", "Subtype" => "Image",
            "Width" => img.w as i64, "Height" => img.h as i64,
            "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8,
            "SMask" => Object::Reference(smask_id),
        },
        rgb,
    );
    let _ = stream.compress();
    doc.add_object(stream)
}

/// Adds content to a page, with the page's own content wrapped in q/Q so whatever state it
/// leaves behind doesn't move ours.
fn append_content(doc: &mut Document, page_id: ObjectId, ours: Vec<u8>) -> Result<(), String> {
    let existing = doc.get_page_contents(page_id);
    let open = doc.add_object(Stream::new(Dictionary::new(), b"q\n".to_vec()));
    let mut body = b"Q\n".to_vec();
    body.extend(ours);
    let close = doc.add_object(Stream::new(Dictionary::new(), body));
    let mut parts = vec![Object::Reference(open)];
    parts.extend(existing.into_iter().map(Object::Reference));
    parts.push(Object::Reference(close));
    let page = doc.get_object_mut(page_id).and_then(Object::as_dict_mut).map_err(|e| e.to_string())?;
    page.set("Contents", Object::Array(parts));
    Ok(())
}

/// Resources a page inherits from its parents, copied onto the page itself so an XObject can
/// be added without touching pages that share them.
fn own_xobjects(doc: &mut Document, page_id: ObjectId, name: &str, id: ObjectId) -> Result<(), String> {
    let mut resources = {
        let mut node = Some(page_id);
        let mut found = None;
        while let Some(n) = node {
            let d = doc.get_dictionary(n).map_err(|e| e.to_string())?;
            if let Ok(r) = d.get(b"Resources") {
                found = Some(match r {
                    Object::Reference(rid) => doc.get_dictionary(*rid).map_err(|e| e.to_string())?.clone(),
                    Object::Dictionary(d) => d.clone(),
                    _ => Dictionary::new(),
                });
                break;
            }
            node = d.get(b"Parent").and_then(Object::as_reference).ok();
        }
        found.unwrap_or_default()
    };
    let mut xobjects = match resources.get(b"XObject") {
        Ok(Object::Reference(rid)) => doc.get_dictionary(*rid).map_err(|e| e.to_string())?.clone(),
        Ok(Object::Dictionary(d)) => d.clone(),
        _ => Dictionary::new(),
    };
    xobjects.set(name, Object::Reference(id));
    resources.set("XObject", Object::Dictionary(xobjects));
    let page = doc.get_object_mut(page_id).and_then(Object::as_dict_mut).map_err(|e| e.to_string())?;
    page.set("Resources", Object::Dictionary(resources));
    Ok(())
}

pub enum PdfSaveError {
    Locked,
    Other(String),
}

/// Writes the items onto the original PDF, so its own text stays text. Each item goes in as a
/// picture at the spot it was shown, turned to match a rotated page.
pub fn stamp_pdf(pdf: &PdfDoc, items: &[Placed]) -> Result<Vec<u8>, PdfSaveError> {
    let mut doc = Document::load_mem(&pdf.bytes).map_err(|e| {
        let msg = e.to_string();
        if msg.to_lowercase().contains("encrypt") { PdfSaveError::Locked } else { PdfSaveError::Other(msg) }
    })?;
    if doc.is_encrypted() {
        return Err(PdfSaveError::Locked);
    }
    let pages = doc.get_pages();
    let mut n = 0;
    for item in items {
        let Some(&page_id) = pages.get(&(item.page as u32 + 1)) else { continue };
        let (x, y) = pdf.to_pdf_point(item.page, item.x, item.y + item.h);
        let rot = pdf.pages[item.page].total_rotation as f64;
        let (w, h) = (item.w as f64 / PT, item.h as f64 / PT);
        let (s, c) = rot.to_radians().sin_cos();
        let id = image_xobject(&mut doc, &item.png);
        n += 1;
        let name = format!("PvStamp{n}");
        own_xobjects(&mut doc, page_id, &name, id).map_err(PdfSaveError::Other)?;
        // Upright as shown: turned with the page, about its lower left corner as shown.
        let content = format!(
            "q {:.4} {:.4} {:.4} {:.4} {:.4} {:.4} cm /{name} Do Q\n",
            c * w, s * w, -s * h, c * h, x, y
        );
        append_content(&mut doc, page_id, content.into_bytes()).map_err(PdfSaveError::Other)?;
    }
    // A turn made in Paperview is saved with the file.
    if pdf.rotation != 0 {
        for (i, page_id) in pages.values().enumerate() {
            let turn = pdf.pages.get(i).map_or(0, |p| p.total_rotation);
            if let Ok(Object::Dictionary(page)) = doc.get_object_mut(*page_id) {
                page.set("Rotate", turn as i64);
            }
        }
    }
    let mut out = Vec::new();
    doc.save_to(&mut out).map_err(|e| PdfSaveError::Other(e.to_string()))?;
    Ok(out)
}

/// Pages as pictures, each at its own size, in one PDF.
/// Each page is packed as it comes, so only one is ever held unpacked.
pub fn pages_to_pdf(pages: impl IntoIterator<Item = (f32, f32, Rgba)>) -> Result<Vec<u8>, String> {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let mut kids = Vec::new();
    for (i, (w, h, img)) in pages.into_iter().enumerate() {
        let mut rgb = Vec::with_capacity((img.w * img.h * 3) as usize);
        for px in img.data.chunks_exact(4) {
            rgb.extend_from_slice(&px[..3]);
        }
        let mut stream = Stream::new(
            dictionary! {
                "Type" => "XObject", "Subtype" => "Image",
                "Width" => img.w as i64, "Height" => img.h as i64,
                "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8,
            },
            rgb,
        );
        let _ = stream.compress();
        let image_id = doc.add_object(stream);
        let (pw, ph) = (w as f64 / PT, h as f64 / PT);
        let content = format!("q {pw:.3} 0 0 {ph:.3} 0 0 cm /P{i} Do Q\n");
        let content_id = doc.add_object(Stream::new(Dictionary::new(), content.into_bytes()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => Object::Reference(pages_id),
            "MediaBox" => vec![0.into(), 0.into(), Object::Real(pw), Object::Real(ph)],
            "Contents" => Object::Reference(content_id),
            "Resources" => dictionary! { "XObject" => dictionary! { format!("P{i}") => Object::Reference(image_id) } },
        });
        kids.push(Object::Reference(page_id));
    }
    let count = kids.len() as i64;
    doc.objects.insert(pages_id, Object::Dictionary(dictionary! { "Type" => "Pages", "Kids" => kids, "Count" => count }));
    let catalog = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => Object::Reference(pages_id) });
    doc.trailer.set("Root", Object::Reference(catalog));
    let mut out = Vec::new();
    doc.save_to(&mut out).map_err(|e| e.to_string())?;
    Ok(out)
}

/// Writes bytes through a temporary file next to the target, so a failed save never leaves
/// half a file where the user asked for one.
pub fn write_file(path: &str, bytes: &[u8]) -> Result<(), String> {
    let tmp = format!("{path}.paperview-tmp");
    std::fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })
}
