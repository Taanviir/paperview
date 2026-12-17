//! Draws build/icon.svg to build/icon.png (256px) and build/icon.ico (16 to 256px).
//! Run after changing the drawing: `cargo run --example make_icon`.

use std::io::Cursor;

fn render(svg: &[u8], size: u32) -> image::RgbaImage {
    let tree = resvg::usvg::Tree::from_data(svg, &Default::default(), &Default::default()).expect("icon.svg parses");
    let mut pix = resvg::tiny_skia::Pixmap::new(size, size).unwrap();
    let k = size as f32 / tree.size().width();
    resvg::render(&tree, resvg::tiny_skia::Transform::from_scale(k, k), &mut pix.as_mut());
    let mut data = pix.take();
    for px in data.chunks_exact_mut(4) {
        let a = px[3] as u32;
        if a > 0 && a < 255 {
            for c in &mut px[..3] {
                *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
    image::RgbaImage::from_raw(size, size, data).unwrap()
}

fn main() {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/build");
    let svg = std::fs::read(format!("{dir}/icon.svg")).unwrap();
    render(&svg, 256).save(format!("{dir}/icon.png")).unwrap();
    let frames: Vec<_> = [16, 24, 32, 48, 64, 128, 256]
        .into_iter()
        .map(|s| {
            let img = render(&svg, s);
            image::codecs::ico::IcoFrame::as_png(img.as_raw(), s, s, image::ExtendedColorType::Rgba8).unwrap()
        })
        .collect();
    let mut out = Cursor::new(Vec::new());
    image::codecs::ico::IcoEncoder::new(&mut out).encode_images(&frames).unwrap();
    std::fs::write(format!("{dir}/icon.ico"), out.into_inner()).unwrap();
    println!("wrote build/icon.png and build/icon.ico");
}
