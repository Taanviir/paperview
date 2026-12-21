//! Where Word last started each page: `w:lastRenderedPageBreak` ahead of a paragraph's content.

use super::paragraph_cursor::{
    ParagraphCursor, ScannedParagraph, scan_body_paragraphs_with_content,
};

#[derive(Default)]
struct PageStart {
    is_marked: bool,
    has_content: bool,
}

pub(in super::super) struct PageStartContext {
    starts: ParagraphCursor<PageStart>,
}

impl PageStartContext {
    pub(in super::super) fn from_xml(xml: Option<&str>) -> Self {
        Self {
            starts: ParagraphCursor::new(
                "w:lastRenderedPageBreak",
                xml.map(Self::scan).unwrap_or_default(),
            ),
        }
    }

    /// Must be called exactly once per converted `w:p`, with that paragraph's `w:pStyle`.
    pub(in super::super) fn next_starts_page(&self, style_id: Option<&str>) -> bool {
        self.starts
            .next(style_id)
            .is_some_and(|(_, start)| start.is_marked)
    }

    fn scan(xml: &str) -> Vec<ScannedParagraph<PageStart>> {
        scan_body_paragraphs_with_content(
            xml,
            |_, _, _| {},
            |name, start: &mut PageStart| match name {
                b"lastRenderedPageBreak" => start.is_marked |= !start.has_content,
                b"t" | b"tab" | b"br" | b"sym" | b"drawing" => start.has_content = true,
                _ => {}
            },
        )
    }
}
