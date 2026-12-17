//! Pictures: decoding every format Paperview opens to RGBA, turning, scaling and encoding.

pub struct Rgba {
    pub w: u32,
    pub h: u32,
    pub data: Vec<u8>,
}

/// Large photos are shown at most this wide; saving writes them back at full size.
pub const MAX_IMAGE_WIDTH: f32 = 1000.0;

pub fn decode(bytes: &[u8], ext: &str) -> Result<Rgba, String> {
    match ext {
        "svg" => decode_svg(bytes, 1.0),
        "avif" => {
            let img = oxideav_avif::decode(bytes).map_err(|e| e.to_string())?;
            Ok(Rgba { w: img.width(), h: img.height(), data: img.to_rgba8() })
        }
        _ => {
            let img = image::load_from_memory(bytes).map_err(|e| e.to_string())?;
            let rgba = img.to_rgba8();
            Ok(Rgba { w: rgba.width(), h: rgba.height(), data: rgba.into_raw() })
        }
    }
}

/// The size an SVG asks for, in CSS pixels: its width and height, else its viewBox.
pub fn svg_size(bytes: &[u8]) -> Result<(f32, f32), String> {
    let tree = usvg_tree(bytes)?;
    let s = tree.size();
    Ok((s.width(), s.height()))
}

fn usvg_tree(bytes: &[u8]) -> Result<resvg::usvg::Tree, String> {
    // Nothing is loaded from disk or the network: an SVG draws only what it holds. Pictures
    // inside it as data: URLs still draw.
    let opt = resvg::usvg::Options { resources_dir: None, ..Default::default() };
    let fonts = crate::textpng::font_resolver();
    let resolvers = resvg::usvg::Resolvers {
        image_href: resvg::usvg::ImageHrefResolver {
            resolve_string: Box::new(|_, _, _| None),
            ..Default::default()
        },
        font: fonts,
    };
    resvg::usvg::Tree::from_data(bytes, &opt, &resolvers).map_err(|e| e.to_string())
}

/// Draws an SVG `scale` times its own size.
pub fn decode_svg(bytes: &[u8], scale: f32) -> Result<Rgba, String> {
    let tree = usvg_tree(bytes)?;
    let s = tree.size();
    let w = ((s.width() * scale).ceil() as u32).clamp(1, 8192);
    let h = ((s.height() * scale).ceil() as u32).clamp(1, 8192);
    let mut pix = resvg::tiny_skia::Pixmap::new(w, h).ok_or("SVG too large")?;
    resvg::render(&tree, resvg::tiny_skia::Transform::from_scale(scale, scale), &mut pix.as_mut());
    Ok(Rgba { w, h, data: unpremultiply(pix.take()) })
}

fn unpremultiply(mut data: Vec<u8>) -> Vec<u8> {
    for px in data.chunks_exact_mut(4) {
        let a = px[3] as u32;
        if a > 0 && a < 255 {
            for c in &mut px[..3] {
                *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
    data
}

/// Turned a quarter, half or three quarters clockwise.
pub fn rotate(img: Rgba, degrees: u32) -> Rgba {
    let Some(buf) = image::RgbaImage::from_raw(img.w, img.h, img.data) else {
        return Rgba { w: 0, h: 0, data: Vec::new() };
    };
    let out = match degrees % 360 {
        90 => image::imageops::rotate90(&buf),
        180 => image::imageops::rotate180(&buf),
        270 => image::imageops::rotate270(&buf),
        _ => buf,
    };
    Rgba { w: out.width(), h: out.height(), data: out.into_raw() }
}

pub fn resize(img: &Rgba, w: u32, h: u32) -> Rgba {
    let Some(buf) = image::RgbaImage::from_raw(img.w, img.h, img.data.clone()) else {
        return Rgba { w: 0, h: 0, data: Vec::new() };
    };
    let out = image::imageops::resize(&buf, w.max(1), h.max(1), image::imageops::FilterType::Triangle);
    Rgba { w: out.width(), h: out.height(), data: out.into_raw() }
}

/// Draws `top` over `base` at (x, y), scaled to w × h.
pub fn draw_over(base: &mut Rgba, top: &Rgba, x: f32, y: f32, w: f32, h: f32) {
    let scaled = resize(top, w.round().max(1.0) as u32, h.round().max(1.0) as u32);
    let (ox, oy) = (x.round() as i64, y.round() as i64);
    for ty in 0..scaled.h as i64 {
        let by = oy + ty;
        if by < 0 || by >= base.h as i64 {
            continue;
        }
        for tx in 0..scaled.w as i64 {
            let bx = ox + tx;
            if bx < 0 || bx >= base.w as i64 {
                continue;
            }
            let s = ((ty * scaled.w as i64 + tx) * 4) as usize;
            let d = ((by * base.w as i64 + bx) * 4) as usize;
            let a = scaled.data[s + 3] as u32;
            if a == 0 {
                continue;
            }
            for c in 0..3 {
                let src = scaled.data[s + c] as u32;
                let dst = base.data[d + c] as u32;
                base.data[d + c] = ((src * a + dst * (255 - a) + 127) / 255) as u8;
            }
            let da = base.data[d + 3] as u32;
            base.data[d + 3] = (a + da * (255 - a) / 255).min(255) as u8;
        }
    }
}

pub fn encode(img: &Rgba, ext: &str) -> Result<Vec<u8>, String> {
    let mut out = std::io::Cursor::new(Vec::new());
    let buf = image::RgbaImage::from_raw(img.w, img.h, img.data.clone()).ok_or("bad image")?;
    match ext {
        "jpg" | "jpeg" => {
            let rgb = image::DynamicImage::ImageRgba8(buf).to_rgb8();
            image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 95).encode_image(&rgb).map_err(|e| e.to_string())?;
        }
        "webp" => buf.write_to(&mut out, image::ImageFormat::WebP).map_err(|e| e.to_string())?,
        _ => buf.write_to(&mut out, image::ImageFormat::Png).map_err(|e| e.to_string())?,
    }
    Ok(out.into_inner())
}

pub fn png(img: &Rgba) -> Vec<u8> {
    encode(img, "png").unwrap_or_default()
}

pub fn decode_png(bytes: &[u8]) -> Option<Rgba> {
    decode(bytes, "png").ok()
}
