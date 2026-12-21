//! Opening a file: reading it and turning it into what the viewer shows. Runs off the UI
//! thread; the result is handed back whole.

pub mod docx;
pub mod image;
pub mod pdf;
pub mod sheet;

#[cfg(test)]
mod load_tests;

use std::sync::Arc;

use crate::kinds::{Kind, ext_of};
use pdf::{PageText, PdfDoc};

/// The most text shown from a text file: 5 MB.
const MAX_TEXT: usize = 5 * 1024 * 1024;

pub struct Loaded {
    pub path: String,
    pub kind: Kind,
    pub bytes: Arc<Vec<u8>>,
    pub body: Body,
    /// What the document says about itself, for the details panel.
    pub props: Vec<(String, String)>,
    pub outline: Vec<Heading>,
}

pub enum Body {
    /// PDFs, Word documents and slides, drawn through PDF.
    Pdf(PagedPdf),
    Image(ImageDoc),
    Sheet(sheet::Workbook),
    Text(TextDoc),
}

pub struct PagedPdf {
    pub doc: Arc<PdfDoc>,
    pub text: Vec<PageText>,
    /// For Word documents: the paragraphs and where each landed, to anchor items on save.
    pub docx: Option<(docx::DocxInfo, Vec<Option<docx::Spot>>)>,
}

pub struct ImageDoc {
    /// Full size, already turned.
    pub full: image::Rgba,
    /// Shown at most MAX_IMAGE_WIDTH wide at 100%.
    pub w: f32,
    pub h: f32,
    /// How far fitting may enlarge it: a picture never past its own pixels, a drawing twice.
    pub max_zoom: f32,
    pub svg: bool,
}

pub enum TextDoc {
    Plain(String),
    Markdown(String),
}

#[derive(Clone)]
pub struct Heading {
    pub title: String,
    pub level: u8,
    /// Zero-based page, and how far down it (CSS px), where known.
    pub page: usize,
    pub y: f32,
}

impl Loaded {
    pub fn page_sizes(&self) -> Vec<(f32, f32)> {
        match &self.body {
            Body::Pdf(p) => p.doc.pages.iter().map(|g| (g.w, g.h)).collect(),
            Body::Image(i) => vec![(i.w, i.h)],
            _ => Vec::new(),
        }
    }
}

pub fn load(path: &str, bytes: Vec<u8>, rotation: u32) -> Result<Loaded, String> {
    let kind = crate::kinds::kind_of(path).ok_or("Not a supported file type.")?;
    let ext = ext_of(path);
    let bytes = Arc::new(bytes);
    let mut props = Vec::new();
    let mut outline = Vec::new();
    let body = match kind {
        Kind::Pdf => {
            let doc = Arc::new(PdfDoc::open(bytes.clone(), rotation)?);
            let text = doc.text();
            props = doc.info();
            outline = pdf::outline(&bytes).into_iter().map(|o| Heading { title: o.title, level: o.level, page: o.page, y: 0.0 }).collect();
            Body::Pdf(PagedPdf { doc, text, docx: None })
        }
        Kind::Docx | Kind::Pptx => {
            let format = if kind == Kind::Docx { office2pdf::config::Format::Docx } else { office2pdf::config::Format::Pptx };
            let options = office2pdf::config::ConvertOptions::default();
            let converted = office2pdf::convert_bytes(&bytes, format, &options).map_err(|e| e.to_string())?;
            let doc = Arc::new(PdfDoc::open(Arc::new(converted.pdf), 0)?);
            let text = doc.text();
            props = docx::office_props(&bytes);
            let docx_info = if kind == Kind::Docx {
                let info = docx::read(&bytes)?;
                let places = docx::locate(&info.paras, &text);
                outline = info
                    .paras
                    .iter()
                    .zip(&places)
                    .filter(|(p, _)| p.heading > 0 && !p.text.trim().is_empty())
                    .filter_map(|(p, at)| at.map(|at| Heading { title: p.text.trim().to_string(), level: p.heading, page: at.page, y: at.top }))
                    .take(500)
                    .collect();
                Some((info, places))
            } else {
                None
            };
            Body::Pdf(PagedPdf { doc, text, docx: docx_info })
        }
        Kind::Image => {
            let svg = ext == "svg";
            let mut full = image::decode(&bytes, &ext)?;
            let (mut w, mut h) = (full.w as f32, full.h as f32);
            if svg {
                // A drawing is drawn at twice its size so zooming in stays sharp.
                let (sw, sh) = image::svg_size(&bytes)?;
                full = image::decode_svg(&bytes, 2.0)?;
                (w, h) = (sw, sh);
            }
            if rotation != 0 {
                full = image::rotate(full, rotation);
                if rotation % 180 != 0 {
                    (w, h) = (h, w);
                }
            }
            let k = (image::MAX_IMAGE_WIDTH / w).min(1.0);
            Body::Image(ImageDoc { w: (w * k).round().max(1.0), h: (h * k).round().max(1.0), max_zoom: if svg { 2.0 } else { 1.0 / k }, svg, full })
        }
        Kind::Sheet => {
            let wb = sheet::load(&bytes, &ext)?;
            props.push(("Sheets".into(), wb.sheets.len().to_string()));
            props.extend(docx::office_props(&bytes));
            Body::Sheet(wb)
        }
        Kind::Text | Kind::Html => {
            let mut text = crate::util::decode_text(&bytes[..bytes.len().min(MAX_TEXT)]);
            if bytes.len() > MAX_TEXT {
                text.push_str("\n\n[Only the first 5 MB is shown.]");
            }
            // Web pages show as source: drawing them would run their scripts.
            if kind == Kind::Text && ext != "txt" {
                outline = markdown_headings(&text);
                Body::Text(TextDoc::Markdown(text))
            } else {
                Body::Text(TextDoc::Plain(text))
            }
        }
    };
    Ok(Loaded { path: path.to_string(), kind, bytes, body, props, outline })
}

/// Markdown's # to ### headings, for the outline. Their place is found when drawn.
fn markdown_headings(text: &str) -> Vec<Heading> {
    let mut out = Vec::new();
    let mut fence = false;
    for line in text.lines() {
        let t = line.trim_start();
        if t.starts_with("```") || t.starts_with("~~~") {
            fence = !fence;
            continue;
        }
        if fence {
            continue;
        }
        let level = t.chars().take_while(|c| *c == '#').count();
        if (1..=3).contains(&level) && t[level..].starts_with(' ') {
            let title = t[level..].trim().trim_end_matches('#').trim().to_string();
            if !title.is_empty() {
                out.push(Heading { title, level: level as u8, page: 0, y: 0.0 });
            }
        }
        if out.len() >= 500 {
            break;
        }
    }
    out
}
