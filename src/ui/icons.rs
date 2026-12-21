//! Line icons, drawn in the text colour: Lucide's shapes, as Paperview uses.

use rune::Icon;

const fn lucide(name: &'static str, body: &'static str) -> Icon {
    Icon { name, view: 24.0, body }
}

// The <g> carries Lucide's stroke style; the paths are its shapes.
macro_rules! icon {
    ($id:ident, $name:literal, $paths:literal) => {
        pub static $id: Icon = lucide(
            $name,
            concat!(r#"<g fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">"#, $paths, "</g>"),
        );
    };
}

icon!(SIDEBAR, "pv-sidebar", r#"<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>"#);
icon!(INFO_PANEL, "pv-info-panel", r#"<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>"#);
icon!(GRID, "pv-grid", r#"<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>"#);
icon!(ARROW_LEFT, "pv-arrow-left", r#"<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>"#);
icon!(ARROW_RIGHT, "pv-arrow-right", r#"<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>"#);
icon!(ARROW_UP, "pv-arrow-up", r#"<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>"#);
icon!(ARROW_DOWN, "pv-arrow-down", r#"<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>"#);
icon!(MINUS, "pv-minus", r#"<path d="M5 12h14"/>"#);
icon!(PLUS, "pv-plus", r#"<path d="M5 12h14"/><path d="M12 5v14"/>"#);
icon!(CLOSE, "pv-close", r#"<path d="M18 6 6 18"/><path d="m6 6 12 12"/>"#);
icon!(HELP, "pv-help", r#"<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>"#);
icon!(REFRESH, "pv-refresh", r#"<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>"#);
icon!(CHEVRON, "pv-chevron", r#"<path d="m6 9 6 6 6-6"/>"#);
icon!(CHEVRON_RIGHT, "pv-chevron-right", r#"<path d="m9 18 6-6-6-6"/>"#);
icon!(SEARCH, "pv-search", r#"<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>"#);
icon!(EYE_OFF, "pv-eye-off", r#"<path d="M10.7 5.1A10.7 10.7 0 0 1 22 12a14 14 0 0 1-1.9 2.9"/><path d="M14.1 14.2a3 3 0 0 1-4.2-4.2"/><path d="M17.5 17.5A10.7 10.7 0 0 1 2 12a14 14 0 0 1 4.4-5.4"/><path d="m2 2 20 20"/>"#);
icon!(DRIVE, "pv-drive", r#"<path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01"/><path d="M10 16h.01"/>"#);
icon!(RECENT, "pv-recent", r#"<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>"#);
icon!(FOLD_ALL, "pv-fold-all", r#"<path d="m7 4 5 5 5-5"/><path d="m7 20 5-5 5 5"/>"#);
icon!(FOLDER, "pv-folder", r#"<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>"#);
icon!(DOCX, "pv-docx", r#"<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>"#);
icon!(PPTX, "pv-pptx", r#"<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>"#);
icon!(IMAGE, "pv-image", r#"<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>"#);
icon!(PDF, "pv-pdf", r#"<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 18v-5h1.5a1.5 1.5 0 0 1 0 3H8"/><path d="M14 13v5"/>"#);
icon!(SHEET, "pv-sheet", r#"<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>"#);
icon!(TEXT, "pv-text", r#"<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/><path d="M8 9h2"/>"#);
icon!(HTML, "pv-html", r#"<path d="m8 8-5 4 5 4"/><path d="m16 8 5 4-5 4"/><path d="m14 4-4 16"/>"#);

use crate::kinds::Kind;

pub fn for_kind(kind: Option<Kind>) -> &'static Icon {
    match kind {
        Some(Kind::Docx) => &DOCX,
        Some(Kind::Pdf) => &PDF,
        Some(Kind::Pptx) => &PPTX,
        Some(Kind::Sheet) => &SHEET,
        Some(Kind::Image) => &IMAGE,
        Some(Kind::Html) => &HTML,
        _ => &TEXT,
    }
}

/// Each kind's colour in the card view, so a folder of mixed files reads at a glance.
pub fn kind_color(kind: Option<Kind>) -> rune::Color {
    let c = super::rgb;
    match kind {
        Some(Kind::Docx) => c(0x2b, 0x5f, 0xd9),
        Some(Kind::Pdf) => c(0xc6, 0x28, 0x28),
        Some(Kind::Pptx) => c(0xd4, 0x56, 0x1c),
        Some(Kind::Sheet) => c(0x1e, 0x7d, 0x45),
        Some(Kind::Image) => c(0x7b, 0x3f, 0xc4),
        Some(Kind::Html) => c(0x0f, 0x7c, 0x8a),
        _ => c(0x6b, 0x6b, 0x73),
    }
}
