//! PDFs: page sizes, drawing pages to pixels, the text on each page (for find, selection and
//! anchoring items in Word files), and the document's details and bookmarks.
//!
//! Every page coordinate here is in CSS pixels on the page as shown at 100%: PDF points times
//! 96/72, with the page's own turn and any extra turn from Ctrl+R applied.

use std::sync::Arc;

use hayro::hayro_interpret::font::Glyph;
use hayro::hayro_interpret::{
    BlendMode, ClipPath, Context, Device, DrawMode, DrawProps, Image, ImageDrawProps, InterpreterCache,
    InterpreterSettings, SoftMask, interpret_page,
};
use hayro::hayro_syntax::Pdf;
use hayro::hayro_syntax::page::Page;
use hayro::kurbo::{Affine, BezPath, Point, Rect};
use hayro::vello_cpu::color::palette::css::WHITE;
use hayro::vello_cpu::{Pixmap, RasterizerSettings, RenderContext, Resources, TargetInit};
use hayro::{RenderCache, RenderSettings, render_into};

/// CSS pixels per PDF point at 100%.
pub const PT: f64 = 96.0 / 72.0;
/// The most pixels one page is drawn with, however far it's zoomed: 16 million, as PDF.js.
const MAX_PIXELS: f64 = 16e6;

pub struct PdfDoc {
    pub pdf: Arc<Pdf>,
    pub bytes: Arc<Vec<u8>>,
    /// Extra turn from Ctrl+R, in degrees: 0, 90, 180 or 270.
    pub rotation: u32,
    pub pages: Vec<PageGeom>,
}

#[derive(Clone, Copy, Debug)]
pub struct PageGeom {
    /// Size as shown, in CSS pixels.
    pub w: f32,
    pub h: f32,
    /// The page's own /Rotate plus the extra turn, for placing items back into the PDF.
    pub total_rotation: u32,
}

#[derive(Clone, Debug, Default)]
pub struct PageText {
    pub lines: Vec<TextLine>,
}

#[derive(Clone, Debug, Default)]
pub struct TextLine {
    pub text: String,
    /// One box per char of `text` (x, y, w, h), in CSS pixels on the page.
    pub boxes: Vec<[f32; 4]>,
}

impl TextLine {
    pub fn rect(&self) -> [f32; 4] {
        let x0 = self.boxes.iter().map(|b| b[0]).fold(f32::MAX, f32::min);
        let y0 = self.boxes.iter().map(|b| b[1]).fold(f32::MAX, f32::min);
        let x1 = self.boxes.iter().map(|b| b[0] + b[2]).fold(f32::MIN, f32::max);
        let y1 = self.boxes.iter().map(|b| b[1] + b[3]).fold(f32::MIN, f32::max);
        [x0, y0, (x1 - x0).max(0.0), (y1 - y0).max(0.0)]
    }
}

impl PdfDoc {
    pub fn open(bytes: Arc<Vec<u8>>, rotation: u32) -> Result<PdfDoc, String> {
        let pdf = Pdf::new(bytes.as_ref().clone()).map_err(|e| format!("{e:?}"))?;
        let pages = pdf
            .pages()
            .iter()
            .map(|p| {
                let (w, h) = p.render_dimensions();
                let side = rotation % 180 != 0;
                let (w, h) = if side { (h, w) } else { (w, h) };
                PageGeom {
                    w: (w as f64 * PT) as f32,
                    h: (h as f64 * PT) as f32,
                    total_rotation: (page_rotation(p) + rotation) % 360,
                }
            })
            .collect::<Vec<_>>();
        if pages.is_empty() {
            return Err("No pages".into());
        }
        Ok(PdfDoc { pdf: Arc::new(pdf), bytes, rotation, pages })
    }

    /// Page space (PDF user space) to the page as shown, at `k` device pixels per PDF point.
    fn transform(&self, page: &Page<'_>, k: f64) -> Affine {
        let (w, h) = page.render_dimensions();
        let (w, h) = (w as f64, h as f64);
        let turn = match self.rotation {
            90 => Affine::new([0.0, 1.0, -1.0, 0.0, h, 0.0]),
            180 => Affine::new([-1.0, 0.0, 0.0, -1.0, w, h]),
            270 => Affine::new([0.0, -1.0, 1.0, 0.0, 0.0, w]),
            _ => Affine::IDENTITY,
        };
        Affine::scale(k) * turn * { use hayro::hayro_interpret::util::TransformExt; page.initial_transform(true).to_kurbo() }
    }

    /// A point on the page as shown (CSS pixels) in the PDF's own user space.
    pub fn to_pdf_point(&self, index: usize, x: f32, y: f32) -> (f64, f64) {
        let pages = self.pdf.pages();
        let Some(page) = pages.get(index) else { return (0.0, 0.0) };
        let p = self.transform(page, PT).inverse() * Point::new(x as f64, y as f64);
        (p.x, p.y)
    }

    /// Draws a page `scale` times its CSS size (zoom times screen scale). Returns RGBA.
    pub fn render(&self, index: usize, scale: f32) -> Option<(u32, u32, Vec<u8>)> {
        let pages = self.pdf.pages();
        let page = pages.get(index)?;
        let geom = self.pages[index];
        let mut s = scale as f64;
        let area = geom.w as f64 * geom.h as f64 * s * s;
        if area > MAX_PIXELS {
            s *= (MAX_PIXELS / area).sqrt();
        }
        let width = ((geom.w as f64 * s).round() as u32).clamp(1, u16::MAX as u32);
        let height = ((geom.h as f64 * s).round() as u32).clamp(1, u16::MAX as u32);
        let mut ctx = RenderContext::new(width as u16, height as u16);
        let cache = RenderCache::new();
        render_into(page, &cache, &InterpreterSettings::default(), &RenderSettings::default(), &mut ctx, self.transform(page, s * PT));
        ctx.flush();
        let mut pixmap = Pixmap::new(ctx.width(), ctx.height());
        ctx.render_with(
            &mut pixmap,
            &mut Resources::default(),
            RasterizerSettings { target_init: TargetInit::Clear(WHITE), ..Default::default() },
        );
        Some((width, height, unpremultiply(pixmap)))
    }

    /// The text of every page, as lines of positioned chars.
    pub fn text(&self) -> Vec<PageText> {
        let pages = self.pdf.pages();
        let cache = InterpreterCache::new();
        pages
            .iter()
            .map(|page| {
                let geom_w = 1e6;
                let mut ctx = Context::new(
                    self.transform(page, PT),
                    Rect::new(-geom_w, -geom_w, geom_w, geom_w),
                    &cache,
                    page.xref(),
                    InterpreterSettings::default(),
                );
                let mut dev = TextDevice::default();
                interpret_page(page, &mut ctx, &mut dev);
                dev.finish()
            })
            .collect()
    }

    pub fn info(&self) -> Vec<(String, String)> {
        let m = self.pdf.metadata();
        let s = |v: &Option<Box<[u8]>>| v.as_deref().map(pdf_string).unwrap_or_default();
        let d = |v: &Option<hayro::hayro_syntax::object::DateTime>| v.as_ref().map(fmt_pdf_date).unwrap_or_default();
        vec![
            ("Title".into(), s(&m.title)),
            ("Author".into(), s(&m.author)),
            ("Subject".into(), s(&m.subject)),
            ("Made in".into(), s(&m.creator)),
            ("Made by".into(), s(&m.producer)),
            ("Created".into(), d(&m.creation_date)),
            ("Saved".into(), d(&m.modification_date)),
        ]
    }
}

fn page_rotation(p: &Page<'_>) -> u32 {
    use hayro::hayro_syntax::page::Rotation;
    match p.rotation() {
        Rotation::None => 0,
        Rotation::Horizontal => 90,
        Rotation::Flipped => 180,
        Rotation::FlippedHorizontal => 270,
    }
}



fn unpremultiply(pixmap: Pixmap) -> Vec<u8> {
    // Pages are drawn on opaque white, so premultiplied and straight alpha are the same.
    pixmap.data_as_u8_slice().to_vec()
}

/// A PDF text string: UTF-16 with a byte order mark, else PDFDocEncoding (close to Latin-1).
pub fn pdf_string(b: &[u8]) -> String {
    if b.len() >= 2 && b[0] == 0xFE && b[1] == 0xFF {
        let units: Vec<u16> = b[2..].chunks_exact(2).map(|c| u16::from_be_bytes([c[0], c[1]])).collect();
        return String::from_utf16_lossy(&units);
    }
    if b.len() >= 3 && b[..3] == [0xEF, 0xBB, 0xBF] {
        return String::from_utf8_lossy(&b[3..]).into();
    }
    b.iter().map(|&c| c as char).collect()
}

fn fmt_pdf_date(d: &hayro::hayro_syntax::object::DateTime) -> String {
    crate::util::fmt_date_parts(d.year as i16, d.month as i8, d.day as i8, d.hour as i8, d.minute as i8)
}

// ---------- collecting text ----------

#[derive(Default)]
struct TextDevice {
    glyphs: Vec<GlyphBox>,
}

struct GlyphBox {
    text: String,
    x: f32,
    baseline: f32,
    size: f32,
    advance: f32,
}

impl<'a> Device<'a> for TextDevice {
    fn draw_path(&mut self, _: &BezPath, _: DrawProps<'a>, _: &DrawMode) {}
    fn push_clip_path(&mut self, _: &ClipPath) {}
    fn push_transparency_group(&mut self, _: f32, _: Option<SoftMask<'a>>, _: BlendMode, _: bool, _: bool) {}
    fn draw_image(&mut self, _: Image<'a, '_>, _: ImageDrawProps<'a>) {}
    fn pop_clip(&mut self) {}
    fn pop_transparency_group(&mut self) {}

    fn draw_glyph_run(&mut self, run: &hayro::hayro_interpret::font::GlyphRun<'_, 'a>, props: DrawProps<'a>, _: &DrawMode) {
        let glyphs = run.glyphs();
        let mut placed: Vec<(Point, f32, String)> = Vec::with_capacity(glyphs.len());
        for g in glyphs {
            let full = props.transform * g.transform();
            let origin = full * Point::ORIGIN;
            // The glyph's em box: glyph space is 1/1000 of text space for most fonts.
            let up = full * Point::new(0.0, 1000.0);
            let size = ((up - origin).hypot() as f32).max(1.0);
            let text = match g.as_unicode() {
                Some(hayro::hayro_interpret::hayro_cmap::BfString::Char(c)) => c.to_string(),
                Some(hayro::hayro_interpret::hayro_cmap::BfString::String(s)) => s,
                None => match &**g {
                    Glyph::Outline(_) | Glyph::Type3(_) => String::new(),
                },
            };
            placed.push((origin, size, text));
        }
        for i in 0..placed.len() {
            let (o, size, ref text) = placed[i];
            if text.is_empty() {
                continue;
            }
            let advance = match placed.get(i + 1) {
                Some((next, ..)) if (next.y - o.y).abs() < size as f64 * 0.3 && next.x > o.x => (next.x - o.x) as f32,
                _ => size * 0.5 * text.chars().count() as f32,
            };
            self.glyphs.push(GlyphBox { text: text.clone(), x: o.x as f32, baseline: o.y as f32, size, advance });
        }
    }
}

impl TextDevice {
    /// Glyphs into lines: by baseline, then left to right, with a space where the gap is wide.
    fn finish(mut self) -> PageText {
        self.glyphs.sort_by(|a, b| a.baseline.total_cmp(&b.baseline));
        let mut rows: Vec<Vec<GlyphBox>> = Vec::new();
        for g in self.glyphs {
            match rows.last_mut() {
                Some(row) if (row[0].baseline - g.baseline).abs() < row[0].size.min(g.size) * 0.4 => row.push(g),
                _ => rows.push(vec![g]),
            }
        }
        let mut lines = Vec::new();
        for mut row in rows {
            row.sort_by(|a, b| a.x.total_cmp(&b.x));
            let mut line = TextLine::default();
            let mut last_end: Option<f32> = None;
            for g in row {
                let top = g.baseline - g.size * 0.8;
                let h = g.size;
                if let Some(end) = last_end {
                    let gap = g.x - end;
                    if gap > g.size * 0.15 && !line.text.ends_with(' ') && !g.text.starts_with(' ') {
                        line.text.push(' ');
                        line.boxes.push([end, top, gap.max(0.0), h]);
                    }
                }
                let n = g.text.chars().count().max(1) as f32;
                for (i, c) in g.text.chars().enumerate() {
                    line.text.push(c);
                    line.boxes.push([g.x + g.advance * i as f32 / n, top, g.advance / n, h]);
                }
                last_end = Some(g.x + g.advance);
            }
            if !line.text.trim().is_empty() {
                lines.push(line);
            }
        }
        PageText { lines }
    }
}

// ---------- bookmarks ----------

pub struct OutlineItem {
    pub title: String,
    pub level: u8,
    /// Zero-based page index.
    pub page: usize,
}

/// The PDF's bookmarks, three levels deep, at most 500.
pub fn outline(bytes: &[u8]) -> Vec<OutlineItem> {
    let Ok(doc) = lopdf::Document::load_mem(bytes) else { return Vec::new() };
    let Ok(toc) = doc.get_toc() else { return Vec::new() };
    toc.toc
        .into_iter()
        .filter(|t| t.level <= 3)
        .take(500)
        .map(|t| OutlineItem { title: t.title, level: t.level as u8, page: t.page.saturating_sub(1) })
        .collect()
}

/// A small picture of the first page, for the card view: `width` pixels wide.
pub fn thumbnail(bytes: Arc<Vec<u8>>, width: f32) -> Option<(u32, u32, Vec<u8>)> {
    let doc = PdfDoc::open(bytes, 0).ok()?;
    let g = doc.pages[0];
    doc.render(0, width / g.w)
}
