//! Drawing items to pictures for saving: a text item with the system's sans-serif font, and
//! a drawn signature's strokes. Both go through resvg, so they draw the same everywhere.

use std::sync::{Arc, OnceLock};

use crate::doc::image::Rgba;

/// The system's fonts, read once, for text items and text inside SVG pictures.
pub fn font_resolver() -> &'static resvg::usvg::FontdbResolver {
    static FONTS: OnceLock<resvg::usvg::FontdbResolver> = OnceLock::new();
    FONTS.get_or_init(|| {
        resvg::usvg::FontdbResolver::new(|| {
            let mut db = resvg::usvg::fontdb::Database::new();
            db.load_system_fonts();
            // Segoe UI on Windows, as Paperview's page uses; elsewhere whatever sans-serif there is.
            db.set_sans_serif_family(if cfg!(windows) { "Segoe UI" } else { "DejaVu Sans" });
            Arc::new(db)
        })
    })
}

fn escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn draw(svg: &str, w: f32, h: f32, scale: f32) -> Rgba {
    let opt = resvg::usvg::Options { resources_dir: None, ..Default::default() };
    let resolvers = resvg::usvg::Resolvers { font: font_resolver(), ..Default::default() };
    let pw = ((w * scale).ceil() as u32).max(1);
    let ph = ((h * scale).ceil() as u32).max(1);
    let Ok(tree) = resvg::usvg::Tree::from_str(svg, &opt, &resolvers) else { return Rgba { w: pw, h: ph, data: vec![0; (pw * ph * 4) as usize] } };
    let Some(mut pix) = resvg::tiny_skia::Pixmap::new(pw, ph) else { return Rgba { w: 1, h: 1, data: vec![0; 4] } };
    resvg::render(&tree, resvg::tiny_skia::Transform::from_scale(scale, scale), &mut pix.as_mut());
    let mut data = pix.take();
    for px in data.chunks_exact_mut(4) {
        let a = px[3] as u32;
        if a > 0 && a < 255 {
            for c in &mut px[..3] {
                *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
    Rgba { w: pw, h: ph, data }
}

/// Points per CSS pixel: text sizes are in points, as Word and the size box give them.
const PX_PER_PT: f32 = 96.0 / 72.0;
pub const PAD_X: f32 = 2.0;
pub const PAD_Y: f32 = 1.0;

/// A text item, w × h CSS pixels, drawn `scale` times over so it stays sharp when printed.
pub fn render(text: &str, size_pt: f32, color: [u8; 3], w: f32, h: f32, scale: f32) -> Rgba {
    let px = size_pt * PX_PER_PT;
    let line_h = px * 1.25;
    let fill = format!("#{:02x}{:02x}{:02x}", color[0], color[1], color[2]);
    let lines: String = text
        .split('\n')
        .enumerate()
        .map(|(i, l)| {
            let y = PAD_Y + line_h * (i as f32 + 0.5);
            format!(r#"<text x="{PAD_X}" y="{y}" dominant-baseline="central" xml:space="preserve">{}</text>"#, escape(l))
        })
        .collect();
    let svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><g font-family="sans-serif" font-size="{px}" fill="{fill}">{lines}</g></svg>"#
    );
    draw(&svg, w, h, scale)
}

/// The size a text item takes, in CSS pixels, before it's drawn.
pub fn measure(text: &str, size_pt: f32) -> (f32, f32) {
    let px = size_pt * PX_PER_PT;
    let lines: Vec<&str> = text.split('\n').collect();
    let widest = lines.iter().map(|l| l.chars().count()).max().unwrap_or(1) as f32;
    (widest * px * 0.56 + 2.0 * PAD_X, lines.len() as f32 * px * 1.25 + 2.0 * PAD_Y)
}

/// Signature strokes inside the box (x, y, w, h) of the pad, drawn smooth in ink blue.
pub fn strokes(strokes: &[Vec<[f32; 2]>], x: f32, y: f32, w: f32, h: f32, scale: f32) -> Rgba {
    let mut paths = String::new();
    for s in strokes {
        let Some(first) = s.first() else { continue };
        let mut d = format!("M{} {}", first[0] - x, first[1] - y);
        if s.len() == 1 {
            d.push_str(&format!(" l0.01 0"));
        }
        // Quadratic curves through the midpoints, as the pad draws them.
        for pair in s.windows(2) {
            let (a, b) = (pair[0], pair[1]);
            let mid = [(a[0] + b[0]) / 2.0 - x, (a[1] + b[1]) / 2.0 - y];
            d.push_str(&format!(" Q{} {} {} {}", a[0] - x, a[1] - y, mid[0], mid[1]));
        }
        if let Some(last) = s.last() {
            d.push_str(&format!(" L{} {}", last[0] - x, last[1] - y));
        }
        paths.push_str(&format!(r#"<path d="{d}"/>"#));
    }
    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><g fill="none" stroke="#1a2b6d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">{paths}</g></svg>"##
    );
    draw(&svg, w, h, scale)
}
