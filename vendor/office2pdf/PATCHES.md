# Changes to office2pdf 0.12.1

This is https://github.com/developer0hye/office2pdf 0.12.1 (Apache-2.0) without its tests and
TypeScript bindings, plus these fixes:

- `src/parser/docx_lists.rs`: a numbered heading that follows a picture, table or plain paragraph
  keeps its parent numbers ("2.2", not "2"), and headings use their own level's indent.
- `src/render/typst_gen.rs`: a picture anchored to a paragraph is placed from that paragraph, not
  from the top of the page. One that doesn't fit moves to the next page instead of being cut.
- `src/parser/docx_context_page_start.rs`, `src/render/typst_gen.rs`: a page starts where Word
  last started it (`w:lastRenderedPageBreak`), unless the text is still near the top of a page.
- `src/parser/docx.rs`, `docx_styles.rs`, `docx_text.rs`: automatic text colour (`auto`) takes
  back a style's colour.

Delete this folder and the `[patch.crates-io]` entry once a release has them all.
