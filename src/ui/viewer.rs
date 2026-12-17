//! The viewer: pages (PDFs, Word documents, slides, pictures) with items on them, a
//! spreadsheet's grid, or a text file. Zoom, scrolling, dragging items, text selection.

use rune::{Color, Cursor, Cx, Drag, El, Phase, ScrollPos, SurfaceFit, Tx, col, el, positioned_text, row, text, text_input};

use super::*;
use crate::doc::{Body, Heading, TextDoc};
use crate::state::*;

const PAGE_SHADOW: Color = rgba(0, 0, 0, 0.18);
const SELECTED: Color = ACCENT;
const ITEM_HOVER: Color = rgba(0x3b, 0x7b, 0xe6, 0.5);
const FIND: Color = rgba(0xff, 0xd6, 0x00, 0.45);
const FIND_CURRENT: Color = rgba(0xff, 0x8c, 0x00, 0.65);

pub fn view(s: &State, cx: &mut Cx<State>) -> El {
    // The viewer's size from the last layout, for fitting before it has ever scrolled.
    if let Some([w, h]) = cx.layout_size("viewer") {
        let [x, y, vw, vh] = s.scroll.get();
        if (vw - w).abs() > 0.5 || (vh - h).abs() > 0.5 {
            s.scroll.set([x, y, w, h]);
            if let Some(a) = &s.app {
                a.wake();
            }
        }
    }
    let cell = s.scroll.clone();
    let app = s.app.clone();
    let mut v = col()
        .key("viewer")
        .role("document")
        .grow(1.0)
        .h_full()
        .min_w(0.0)
        .min_h(0.0)
        .fill(if s.presenting { Color::BLACK } else { BG })
        .on_scroll_offset(move |p: ScrollPos| {
            let next = [p.offset[0], p.offset[1], p.viewport[0], p.viewport[1]];
            if cell.get() != next {
                cell.set(next);
                if let Some(a) = &app {
                    a.wake();
                }
            }
        })
        // Ctrl + wheel and touchpad pinches zoom around the pointer.
        .on_wheel(|s: &mut State, w: rune::WheelEvent, tx: &mut Tx| {
            if !(w.mods.ctrl || w.mods.cmd) || s.doc.is_none() {
                return false;
            }
            let d = w.dy.clamp(-12.0, 12.0);
            let z = s.z() * (-d / 100.0).exp();
            s.zoom_by_hand(z, Some(local_point(s, w.x, w.y)), tx);
            true
        })
        .on_magnify(|s: &mut State, m: rune::MagnifyEvent, tx: &mut Tx| {
            if s.doc.is_none() {
                return false;
            }
            let z = s.z() * (1.0 + m.delta);
            s.zoom_by_hand(z, Some(local_point(s, m.x, m.y)), tx);
            true
        })
        .on_press(|s: &mut State, tx: &mut Tx| {
            if s.presenting {
                crate::actions::present_step(s, 1, tx);
            } else {
                s.select(None);
            }
        });
    let Some(doc) = &s.doc else { return v.child(empty(s)) };
    v = match &doc.loaded.body {
        Body::Pdf(_) | Body::Image(_) => v.scroll_xy().child(pages(s, doc, cx)),
        Body::Sheet(wb) => v.child(sheet(s, doc, wb)),
        Body::Text(t) => v.scroll(rune::ScrollSpec::default()).child(text_page(s, t)),
    };
    v
}

/// The wheel and pinch report points in the viewer; zoom keeps the content there still.
fn local_point(_s: &State, x: f32, y: f32) -> (f32, f32) {
    (x, y)
}

fn empty(s: &State) -> El {
    col().key("empty")
        .w_full()
        .h_full()
        .center()
        .gap(14.0)
        .child(text(s.empty_msg.clone()).font(BODY).color(MUTED))
        .child({
            let mut r = row().gap(8.0)
                .child(button("btn-open-empty", "Open a file", true, crate::actions::open_dialog).fill(WHITE).border(1.0, LINE))
                .child(button("btn-open-folder-empty", "Open a folder", true, crate::actions::open_folder_dialog).fill(WHITE).border(1.0, LINE));
            if !s.wsl_distros.is_empty() {
                r = r.child(button("btn-wsl-empty", "Open a WSL folder", true, crate::actions::open_wsl).fill(WHITE).border(1.0, LINE));
            }
            r
        })
        .child(text("Press F1 for keyboard shortcuts").font(SMALL).color(MUTED))
}

fn pages(s: &State, doc: &OpenDoc, _cx: &mut Cx<State>) -> El {
    let (rects, cw, ch) = s.page_layout();
    let z = s.z();
    let mut content = el().key("pages").size(cw, ch);
    let find = s.find.as_ref();
    for (i, r) in rects.iter().enumerate() {
        let mut page = el()
            .key(format!("page-{i}"))
            .absolute(r[0], r[1])
            .size(r[2], r[3])
            .fill(WHITE)
            .shadow(1.0, 6.0, PAGE_SHADOW);
        match &doc.loaded.body {
            Body::Pdf(p) => {
                if let Some((_, px)) = doc.rasters.get(&i) {
                    page = page.child(el().absolute(0.0, 0.0).size(r[2], r[3]).pixels_fit(px, SurfaceFit::Stretch));
                }
                // The text layer on top makes the text selectable and copyable.
                if let Some(t) = p.text.get(i)
                    && !t.lines.is_empty()
                {
                    page = page.child(text_layer(i, t, doc.pages()[i], r));
                }
            }
            Body::Image(_) => {
                if let Some(px) = &doc.image {
                    page = page.child(el().absolute(0.0, 0.0).size(r[2], r[3]).pixels_fit(px, SurfaceFit::Stretch));
                }
            }
            _ => {}
        }
        if let Some(f) = find {
            for (mi, m) in f.matches.iter().enumerate().filter(|(_, m)| m.page == i) {
                let current = f.index == Some(mi);
                for b in &m.boxes {
                    page = page.child(
                        el().absolute(b[0] * z, b[1] * z).size(b[2] * z, b[3] * z).fill(if current { FIND_CURRENT } else { FIND }),
                    );
                }
            }
        }
        for st in s.stamps.iter().filter(|st| st.page == i) {
            page = page.child(stamp(s, st, z));
        }
        content = content.child(page);
    }
    content
}

fn text_layer(i: usize, t: &crate::doc::pdf::PageText, size: (f32, f32), r: &[f32; 4]) -> El {
    let mut s = String::new();
    let mut boxes = Vec::new();
    for line in &t.lines {
        s.push_str(&line.text);
        boxes.extend_from_slice(&line.boxes);
        s.push('\n');
        boxes.push([0.0; 4]);
    }
    // The boxes are in page pixels at 100%; the view box scales them to the zoomed page.
    let pt = rune::PositionedText::new(s, boxes).view_box(size.0, size.1);
    positioned_text(&pt).key(format!("text-{i}")).absolute(0.0, 0.0).size(r[2], r[3]).selectable(true).color(Color::TRANSPARENT)
}

fn stamp(s: &State, st: &Stamp, z: f32) -> El {
    let id = st.id;
    let selected = s.selected == Some(id);
    let editing = s.editing.as_ref().filter(|(e, _)| *e == id);
    let mut e = el()
        .key(format!("stamp-{id}"))
        .role("img")
        .label(match &st.kind {
            StampKind::Image { .. } => "Signature".to_string(),
            StampKind::Text { text, .. } => text.clone(),
        })
        .absolute(st.x * z, st.y * z)
        .size(st.w * z, st.h * z)
        // A dashed outline: light while hovered, blue while selected.
        .border(1.0, if selected { SELECTED } else { Color::TRANSPARENT })
        .border_dash(4.0, 3.0)
        .hover_border(if selected { SELECTED } else { ITEM_HOVER })
        .cursor(Cursor::Move)
        .focusable(true)
        .on_drag(move |s: &mut State, d: &mut Drag, tx: &mut Tx| drag_stamp(s, id, d, tx));
    match &st.kind {
        StampKind::Image { pixels, .. } => {
            e = e.child(el().w_full().h_full().pixels_fit(pixels, SurfaceFit::Stretch));
        }
        StampKind::Text { text: t, size, color } => {
            let style = rune::TextStyle::new(size * 96.0 / 72.0 * z, 400.0);
            let c = rgb(color[0], color[1], color[2]);
            if let Some((_, edit)) = editing {
                e = e.child(
                    text_input(edit, style)
                        .key(format!("stamp-edit-{id}"))
                        .w_full()
                        .h_full()
                        .px(crate::textpng::PAD_X * z)
                        .color(c)
                        .return_inserts_newline(true)
                        .on_edit_opt(move |s: &mut State| s.editing.as_mut().filter(|(e, _)| *e == id).map(|(_, t)| t))
                        .on_input_change(move |s: &mut State, _: &mut Tx| resize_text(s, id))
                        .on_escape(|s: &mut State, _: &mut Tx| s.stop_editing()),
                );
            } else {
                e = e.child(text(t.clone()).font(style).color(c).px(crate::textpng::PAD_X * z));
            }
        }
    }
    if selected {
        e = e.child(
            el().key(format!("stamp-del-{id}"))
                .role("button")
                .label("Remove")
                .help("Remove")
                .absolute(st.w * z - 10.0, -11.0)
                .size(20.0, 20.0)
                .radius(10.0)
                .fill(DANGER)
                .shadow(1.0, 3.0, rgba(0, 0, 0, 0.25))
                .center()
                .cursor(Cursor::Pointer)
                .on_press(move |s: &mut State| s.remove_stamp(id))
                .child(rune::icon(&super::icons::CLOSE, 12.0).color(WHITE)),
        );
        if matches!(st.kind, StampKind::Image { .. }) {
            e = e.child(
                el().key(format!("stamp-resize-{id}"))
                    .role("slider")
                    .label("Resize")
                    .absolute(st.w * z - 5.0, st.h * z - 5.0)
                    .size(10.0, 10.0)
                    .radius(2.0)
                    .fill(SELECTED)
                    .border(1.0, WHITE)
                    .cursor(Cursor::ResizeNwse)
                    .on_drag(move |s: &mut State, d: &mut Drag, _: &mut Tx| resize_stamp(s, id, d)),
            );
        }
    }
    e
}

fn resize_text(s: &mut State, id: u64) {
    let Some(text) = s.editing.as_ref().filter(|(e, _)| *e == id).map(|(_, t)| t.text.clone()) else { return };
    if let Some(st) = s.stamp_mut(id)
        && let StampKind::Text { size, .. } = st.kind
    {
        let (w, h) = crate::textpng::measure(&text, size);
        st.w = w;
        st.h = h;
    }
}

/// Drags an item; past a page edge it moves onto the neighbouring page. A double-click on
/// text edits it.
fn drag_stamp(s: &mut State, id: u64, d: &mut Drag, tx: &mut Tx) {
    if s.editing.as_ref().is_some_and(|(e, _)| *e == id) {
        return;
    }
    if d.phase == Phase::Down {
        s.select(Some(id));
        let Some(st) = s.stamp(id) else { return };
        d.data_rect = [st.x, st.y, 0.0, 0.0];
        if d.clicks == 2
            && let StampKind::Text { text, .. } = &st.kind
        {
            let mut edit = rune::TextEdit::new(text.clone());
            let n = text.len();
            edit.set_selection(0, n);
            s.editing = Some((id, edit));
            tx.focus_when_shown(format!("stamp-edit-{id}"), false);
        }
        return;
    }
    let z = s.z();
    if let Some(st) = s.stamp_mut(id) {
        st.x = (d.data_rect[0] + d.dx / z).round();
        st.y = (d.data_rect[1] + d.dy / z).round();
    }
    if d.phase == Phase::Up {
        move_page_if_needed(s, id);
    }
}

fn move_page_if_needed(s: &mut State, id: u64) {
    let (rects, _, _) = s.page_layout();
    let z = s.z();
    let Some(st) = s.stamp(id).cloned() else { return };
    let Some(from) = rects.get(st.page) else { return };
    let cy = from[1] + (st.y + st.h / 2.0) * z;
    let Some((target, r)) = rects.iter().enumerate().find(|(_, r)| cy >= r[1] && cy <= r[1] + r[3]) else { return };
    if target == st.page {
        return;
    }
    let (x, y) = ((from[0] + st.x * z - r[0]) / z, (from[1] + st.y * z - r[1]) / z);
    if let Some(m) = s.stamp_mut(id) {
        m.page = target;
        m.x = x.round();
        m.y = y.round();
    }
}

fn resize_stamp(s: &mut State, id: u64, d: &mut Drag) {
    let z = s.z();
    let Some(st) = s.stamp_mut(id) else { return };
    if d.phase == Phase::Down {
        d.data_rect = [st.w, st.h / st.w.max(1.0), 0.0, 0.0];
        return;
    }
    st.w = (d.data_rect[0] + d.dx / z).max(20.0).round();
    st.h = (st.w * d.data_rect[1]).round();
}

// ---------- spreadsheets ----------

fn sheet(s: &State, doc: &OpenDoc, wb: &crate::doc::sheet::Workbook) -> El {
    use crate::doc::sheet::{CellKind, col_name};
    let index = doc.sheet.min(wb.sheets.len().saturating_sub(1));
    let sh = &wb.sheets[index];
    let mut top = col().gap(8.0).px(24.0).pt(16.0).pb(10.0);
    if wb.sheets.len() > 1 {
        let mut tabs = row().key("sheet-tabs").role("tablist").gap(4.0).flex_wrap();
        for (i, sht) in wb.sheets.iter().enumerate() {
            let on = i == index;
            tabs = tabs.child(
                el().key(format!("sheet-tab-{i}"))
                    .role("tab")
                    .label(sht.name.clone())
                    .checked(on)
                    .px(12.0)
                    .h(28.0)
                    .items_center()
                    .radius(7.0)
                    .fill(if on { PRESSED } else { WHITE })
                    .border(1.0, if on { Color { a: 0.45, ..ACCENT } } else { LINE })
                    .hover(if on { PRESSED } else { HOVER })
                    .cursor(Cursor::Pointer)
                    .focusable(true)
                    .on_press(move |s: &mut State, tx: &mut Tx| {
                        if let Some(d) = s.doc.as_mut() {
                            d.sheet = i;
                        }
                        if s.find.is_some() {
                            crate::actions::run_find(s, tx);
                        }
                    })
                    .child(text(sht.name.clone()).font(if on { STRONG } else { BODY }).color(if on { ACCENT_INK } else { INK })),
            );
        }
        top = top.child(tabs);
    }
    if let Some(note) = &sh.note {
        top = top.child(text(note.clone()).font(SMALL).color(MUTED));
    }
    let out = col().key("sheets").w_full().h_full().min_h(0.0).child(top);
    if sh.is_empty() {
        return out.child(text("This sheet is empty.").font(BODY).color(MUTED).px(32.0).py(12.0));
    }
    let z = s.z();
    let row_h = (22.0 * z).round();
    let head_w = (44.0 * z).round();
    let cell_font = rune::TextStyle::new(13.0 * z, 400.0);
    let head_font = rune::TextStyle::new(12.0 * z, 400.0).features("'tnum' 1");
    let grid_line = rgb(0xe3, 0xe3, 0xe7);
    let head_fill = rgb(0xf4, 0xf4, 0xf6);
    let covered: std::collections::HashSet<(usize, usize)> = sh
        .merges
        .iter()
        .flat_map(|&(r, c, rs, cs)| (r..r + rs).flat_map(move |rr| (c..c + cs).map(move |cc| (rr, cc))).filter(move |&p| p != (r, c)))
        .collect();
    let spans: std::collections::HashMap<(usize, usize), (usize, usize)> = sh.merges.iter().map(|&(r, c, rs, cs)| ((r, c), (rs, cs))).collect();
    let widths: Vec<f32> = sh.widths.iter().map(|w| (w * z).round()).collect();
    let find_cells: std::collections::HashSet<(usize, usize)> = s
        .find
        .as_ref()
        .map(|f| f.matches.iter().filter_map(|m| m.range.map(|r| (m.page, r.0))).collect())
        .unwrap_or_default();
    let head_cell = |w: f32, label: String| {
        el().w(w).h(row_h).fill(head_fill).border_sides([0.0, 1.0, 1.0, 0.0], grid_line).center()
            .child(text(label).font(head_font).color(MUTED))
    };
    // Column letters along the top and row numbers down the side stay put while the grid
    // scrolls under them, as Excel's do.
    let mut header = row().key("sheet-head").sticky_top(0.0).paint_order(2).child(head_cell(head_w, String::new()).sticky_left(0.0).paint_order(3));
    for (c, w) in widths.iter().enumerate() {
        header = header.child(head_cell(*w, col_name(sh.first_col + c)));
    }
    let mut grid = col().key("sheet-grid").fill(WHITE).shadow(1.0, 4.0, PAGE_SHADOW).child(header);
    for (r, cells) in sh.rows.iter().enumerate() {
        let mut line = row().key(format!("sheet-row-{r}")).child(head_cell(head_w, (sh.first_row + r + 1).to_string()).sticky_left(0.0).paint_order(1));
        let mut c = 0;
        while c < widths.len() {
            let (_, cs) = spans.get(&(r, c)).copied().unwrap_or((1, 1));
            let span = cs.min(widths.len() - c).max(1);
            let w: f32 = widths[c..c + span].iter().sum();
            let hidden = covered.contains(&(r, c));
            let mut e = el()
                .key(format!("cell-{r}-{c}"))
                .w(w)
                .h(row_h)
                .px(5.0 * z)
                .items_center()
                .border_sides([0.0, 1.0, 1.0, 0.0], grid_line)
                .fill(if find_cells.contains(&(r, c)) { FIND } else { WHITE });
            if !hidden && let Some(Some(cell)) = cells.get(c) {
                let color = if cell.kind == CellKind::Error { rgb(0xc6, 0x28, 0x28) } else { INK };
                let font = if cell.kind == CellKind::Number { cell_font.features("'tnum' 1") } else { cell_font };
                let t = text(cell.text.clone()).font(font).color(color).truncate().selectable(true).w_full();
                e = e.child(if cell.kind == CellKind::Number { t.align(rune::Align::End) } else { t });
            }
            line = line.child(e);
            c += span;
        }
        grid = grid.child(line);
    }
    out.child(col().key("sheet-scroll").w_full().grow(1.0).min_h(0.0).scroll_xy().child(el().px(24.0).pb(40.0).child(grid)))
}

// ---------- text, Markdown and web pages ----------

fn text_page(s: &State, t: &TextDoc) -> El {
    let z = s.z();
    let width = 820.0 * z;
    let page = col().key("text-page").w(width).padding(48.0 * z).fill(WHITE).shadow(1.0, 6.0, PAGE_SHADOW).my(PAGE_PAD).self_center();
    let body = match t {
        TextDoc::Plain(src) => {
            let mut e = text(src.clone()).font(rune::TextStyle::new(13.0 * z, 400.0).mono()).color(INK).wrap().selectable(true).w_full();
            if let Some(f) = &s.find {
                for (i, m) in f.matches.iter().enumerate() {
                    if let Some((a, b)) = m.range {
                        e = e.span_box(a..b, rune::SpanBox::new().bg(if f.index == Some(i) { FIND_CURRENT } else { FIND }));
                    }
                }
            }
            e
        }
        TextDoc::Markdown(src) => {
            let k = rune_kit::Kit::neutral(false);
            // HTML in the file shows as text, and pictures show as their description: a
            // file can't add its own markup or load anything.
            rune_kit::Markdown::new(src.clone())
                .images(|_| None)
                .on_link_tx(|s: &mut State, url: &str, _: &mut Tx| {
                    if url.starts_with("http://") || url.starts_with("https://") || url.starts_with("mailto:") {
                        s.modal = Some(Modal::Link(url.to_string()));
                    }
                })
                .build(&k)
                .w_full()
        }
    };
    col().w_full().items_center().child(page.child(body))
}

pub fn go_to_heading(s: &mut State, h: &Heading, tx: &mut Tx) {
    match s.kind() {
        Some(crate::kinds::Kind::Text) => {
            if let Some(i) = s.doc.as_ref().and_then(|d| d.loaded.outline.iter().position(|x| x.title == h.title)) {
                tx.scroll_into_view(format!("md-heading-{i}"));
            }
        }
        _ => {
            let (rects, _, _) = s.page_layout();
            if let Some(r) = rects.get(h.page) {
                let left = s.scroll.get()[0];
                tx.scroll_to_instant("viewer", left, (r[1] + h.y * s.z() - 16.0).max(0.0));
            }
        }
    }
}
