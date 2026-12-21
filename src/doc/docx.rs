//! Word documents: the body paragraphs in order, with their text, heading level and whether
//! they sit in a table; writing items in as floating pictures; and Office document properties.
//!
//! Each item is anchored to a body paragraph, so it stays put when Word lays the document out
//! again. The page is drawn through PDF, so the paragraph an item sits next to is found by
//! matching each paragraph's text to the lines drawn on the pages, in order.

use std::collections::HashMap;
use std::io::{Cursor, Read, Write};

use quick_xml::events::Event;

use super::pdf::PageText;

const IMAGE_REL: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";
const EMU_PER_PX: f64 = 9525.0;

#[derive(Clone, Debug, Default)]
pub struct Para {
    pub text: String,
    pub in_table: bool,
    /// 1 to 3 for headings and the title, else 0.
    pub heading: u8,
    /// Its space before, in px: Word places an item hanging from it from above that space.
    pub space_before: f32,
    style: Option<String>,
    own_before: Option<f32>,
    /// Where it's inserted into: just after <w:pPr>, or after the <w:p> start tag.
    insert_at: usize,
}

pub struct DocxInfo {
    pub paras: Vec<Para>,
    /// Left page margin in CSS pixels: items are placed from the text column's edge.
    pub margin_left: f32,
}

fn zip_text(zip: &mut zip::ZipArchive<Cursor<&[u8]>>, name: &str) -> Option<String> {
    let mut f = zip.by_name(name).ok()?;
    let mut s = String::new();
    f.read_to_string(&mut s).ok()?;
    Some(s)
}

/// The package's main part: usually word/document.xml, but the root rels decide.
fn main_part(zip: &mut zip::ZipArchive<Cursor<&[u8]>>) -> Result<String, String> {
    let rels = zip_text(zip, "_rels/.rels").ok_or("This file has no package relationships.")?;
    let mut reader = quick_xml::Reader::from_str(&rels);
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) if local(e.name().as_ref()) == b"Relationship" => {
                let mut ty = String::new();
                let mut target = String::new();
                for a in e.attributes().flatten() {
                    let v = a.unescape_value().map(|v| v.to_string()).unwrap_or_default();
                    match a.key.as_ref() {
                        b"Type" => ty = v,
                        b"Target" => target = v,
                        _ => {}
                    }
                }
                if ty.ends_with("/officeDocument") {
                    return Ok(target.trim_start_matches('/').to_string());
                }
            }
            Ok(Event::Eof) | Err(_) => return Err("This file has no main document part.".into()),
            _ => {}
        }
    }
}

fn local(name: &[u8]) -> &[u8] {
    name.rsplit(|b| *b == b':').next().unwrap_or(name)
}

fn attr(e: &quick_xml::events::BytesStart<'_>, key: &[u8]) -> Option<String> {
    e.attributes()
        .flatten()
        .find(|a| local(a.key.as_ref()) == key)
        .and_then(|a| a.unescape_value().ok().map(|v| v.to_string()))
}

#[derive(Default)]
struct Style {
    /// 1 to 3 for headings and the title, by the style's name ("heading 1", "Title"), which stays
    /// English whatever language Word runs in.
    heading: u8,
    before: Option<f32>,
    based_on: Option<String>,
}

#[derive(Default)]
struct Styles {
    by_id: HashMap<String, Style>,
    default_style: Option<String>,
    /// From w:docDefaults, in twips.
    default_before: f32,
}

impl Styles {
    fn read(xml: &str) -> Styles {
        let mut out = Styles::default();
        let mut reader = quick_xml::Reader::from_str(xml);
        let mut current: Option<String> = None;
        let mut in_defaults = false;
        loop {
            match reader.read_event() {
                Ok(Event::Start(e)) if local(e.name().as_ref()) == b"style" => {
                    current = attr(&e, b"styleId");
                    if attr(&e, b"type").as_deref() == Some("paragraph") && attr(&e, b"default").is_some_and(|d| d == "1" || d == "true") {
                        out.default_style = current.clone();
                    }
                }
                Ok(Event::End(e)) if local(e.name().as_ref()) == b"style" => current = None,
                Ok(Event::Start(e)) if local(e.name().as_ref()) == b"pPrDefault" => in_defaults = true,
                Ok(Event::End(e)) if local(e.name().as_ref()) == b"pPrDefault" => in_defaults = false,
                Ok(Event::Start(e)) | Ok(Event::Empty(e)) => {
                    let name = local(e.name().as_ref()).to_vec();
                    let before = || attr(&e, b"before").and_then(|v| v.parse::<f32>().ok());
                    match (name.as_slice(), &current) {
                        (b"spacing", None) if in_defaults => out.default_before = before().unwrap_or(0.0),
                        (b"spacing", Some(id)) => out.by_id.entry(id.clone()).or_default().before = before(),
                        (b"basedOn", Some(id)) => out.by_id.entry(id.clone()).or_default().based_on = attr(&e, b"val"),
                        (b"name", Some(id)) => {
                            let n = attr(&e, b"val").unwrap_or_default().to_lowercase();
                            let level = if n == "title" { 1 } else { n.strip_prefix("heading ").and_then(|d| d.parse::<u8>().ok()).unwrap_or(0) };
                            if (1..=3).contains(&level) {
                                out.by_id.entry(id.clone()).or_default().heading = level;
                            }
                        }
                        _ => {}
                    }
                }
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
        }
        out
    }

    /// A paragraph's space before in twips, through its style's basedOn chain.
    fn before(&self, style: Option<&str>) -> f32 {
        let mut id = style.or(self.default_style.as_deref());
        for _ in 0..20 {
            let Some(s) = id.and_then(|i| self.by_id.get(i)) else { break };
            if let Some(b) = s.before {
                return b;
            }
            id = s.based_on.as_deref();
        }
        self.default_before
    }
}

/// Body paragraphs in the order docx-preview walked them, which `stamp` counts in too: <w:p>
/// in the body, in table cells (tbl > tr > tc, nested tables too) and in content controls
/// (sdt > sdtContent) outside cells.
pub fn read(bytes: &[u8]) -> Result<DocxInfo, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| e.to_string())?;
    let doc_path = main_part(&mut zip)?;
    let xml = zip_text(&mut zip, &doc_path).ok_or("The main document part is missing.")?;
    let styles = zip_text(&mut zip, "word/styles.xml").map(|s| Styles::read(&s)).unwrap_or_default();
    Ok(parse_body(&xml, &styles))
}

fn parse_body(xml: &str, styles: &Styles) -> DocxInfo {
    let mut reader = quick_xml::Reader::from_str(xml);
    let mut paras: Vec<Para> = Vec::new();
    // The path of element names from <w:body> down, and for each the context it counts in.
    let mut stack: Vec<Vec<u8>> = Vec::new();
    let mut in_body = false;
    // Index into paras of the paragraph being read, and how deep it started.
    let mut open: Option<(usize, usize)> = None;
    let mut in_text = false;
    let mut txbx_depth = 0usize;
    let mut margin_left_twips = 1440.0f32;
    loop {
        let before = reader.buffer_position() as usize;
        let ev = reader.read_event();
        let after = reader.buffer_position() as usize;
        match ev {
            Ok(Event::Start(e)) => {
                let name = local(e.name().as_ref()).to_vec();
                if name == b"body" {
                    in_body = true;
                }
                if in_body && name == b"p" && open.is_none() && counts_here(&stack) {
                    paras.push(Para { in_table: stack.iter().any(|n| n == b"tc"), insert_at: after, ..Para::default() });
                    open = Some((paras.len() - 1, stack.len()));
                } else if name == b"txbxContent" {
                    txbx_depth += 1;
                } else if let Some((i, depth)) = open {
                    if name == b"t" && txbx_depth == 0 {
                        in_text = true;
                    }
                    if name == b"pPr" && stack.len() == depth + 1 {
                        // insert_at moves past </w:pPr> when it closes.
                        paras[i].insert_at = usize::MAX;
                    }
                }
                let _ = before;
                stack.push(name);
            }
            Ok(Event::Empty(e)) => {
                let name = local(e.name().as_ref()).to_vec();
                if in_body && name == b"p" && open.is_none() && counts_here(&stack) {
                    // An empty paragraph: <w:p/>. Inserting into it would need it opened up.
                    paras.push(Para { in_table: stack.iter().any(|n| n == b"tc"), insert_at: 0, ..Para::default() });
                } else if let Some((i, depth)) = open {
                    if name == b"pPr" && stack.len() == depth + 1 {
                        paras[i].insert_at = after;
                    }
                    if name == b"pStyle" && txbx_depth == 0 && stack.len() == depth + 2 {
                        paras[i].style = attr(&e, b"val");
                    }
                    if name == b"spacing" && txbx_depth == 0 && stack.len() == depth + 2 {
                        paras[i].own_before = attr(&e, b"before").and_then(|v| v.parse::<f32>().ok());
                    }
                    if (name == b"tab" || name == b"br") && txbx_depth == 0 {
                        paras[i].text.push(' ');
                    }
                } else if name == b"pgMar" {
                    if let Some(l) = attr(&e, b"left").and_then(|v| v.parse::<f32>().ok()) {
                        margin_left_twips = l;
                    }
                }
            }
            Ok(Event::Text(t)) if in_text => {
                if let Some((i, _)) = open {
                    paras[i].text.push_str(&t.unescape().map(|s| s.to_string()).unwrap_or_default());
                }
            }
            Ok(Event::End(e)) => {
                let name = local(e.name().as_ref()).to_vec();
                stack.pop();
                if name == b"t" {
                    in_text = false;
                } else if name == b"txbxContent" {
                    txbx_depth = txbx_depth.saturating_sub(1);
                } else if let Some((i, depth)) = open {
                    if name == b"pPr" && stack.len() == depth + 1 && paras[i].insert_at == usize::MAX {
                        paras[i].insert_at = after;
                    }
                    if name == b"p" && stack.len() == depth {
                        open = None;
                    }
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    for p in &mut paras {
        p.heading = p.style.as_ref().and_then(|s| styles.by_id.get(s)).map_or(0, |s| s.heading);
        p.space_before = p.own_before.unwrap_or_else(|| styles.before(p.style.as_deref())) / 1440.0 * 96.0;
    }
    DocxInfo { paras, margin_left: margin_left_twips / 1440.0 * 96.0 }
}

/// Whether a <w:p> at this place in the tree is one docx-preview drew as a body paragraph.
fn counts_here(stack: &[Vec<u8>]) -> bool {
    let Some(body) = stack.iter().position(|n| n == b"body") else { return false };
    let path = &stack[body + 1..];
    let mut in_cell = false;
    let mut i = 0;
    while i < path.len() {
        match path[i].as_slice() {
            b"tbl" => {
                if path.get(i + 1).map(Vec::as_slice) != Some(b"tr") || path.get(i + 2).map(Vec::as_slice) != Some(b"tc") {
                    return false;
                }
                in_cell = true;
                i += 3;
            }
            b"sdt" if !in_cell => {
                if path.get(i + 1).map(Vec::as_slice) != Some(b"sdtContent") {
                    return false;
                }
                i += 2;
            }
            _ => return false,
        }
    }
    true
}

// ---------- where paragraphs landed on the pages ----------

fn squash(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace()).flat_map(char::to_lowercase).collect()
}

/// For each paragraph, the page and top (CSS pixels) of its first line as drawn, when its
/// text could be found. Paragraphs are matched in order, each after the one before.
pub fn locate(paras: &[Para], pages: &[PageText]) -> Vec<Option<Spot>> {
    let lines: Vec<(usize, f32, String, f32)> = pages
        .iter()
        .enumerate()
        .flat_map(|(p, t)| t.lines.iter().map(move |l| (p, l.rect()[1], squash(&l.text), l.rect()[0])))
        .collect();
    let mut cursor = 0usize;
    paras
        .iter()
        .map(|para| {
            let key: String = squash(&para.text).chars().take(30).collect();
            if key.is_empty() {
                return None;
            }
            // Cells of one table row share a drawn line, so a cell may match the line the cell
            // before it did. A short cell ("1") must match a whole word's worth to count.
            let from = if para.in_table { cursor.saturating_sub(1) } else { cursor };
            let end = (from + 400).min(lines.len());
            let hit = (from..end).find(|&i| {
                let l = &lines[i].2;
                !l.is_empty()
                    && (l.starts_with(&key)
                        || (key.len() >= 4 && key.starts_with(l.as_str()))
                        || ((key.len() >= 4 || para.in_table) && l.contains(&key)))
            })?;
            // Step past every line the paragraph fills, so the next one, even with the same
            // words, is looked for after it.
            let full = squash(&para.text);
            let first = &lines[hit].2;
            let mut rest: &str = match first.find(&key) {
                Some(at) if full.starts_with(&first[at..]) => &full[first.len() - at..],
                _ => "",
            };
            cursor = hit + 1;
            while !para.in_table && !rest.is_empty() && cursor < lines.len() {
                let fits = |l: &str| !l.is_empty() && (rest.starts_with(l) || l.starts_with(rest));
                // A paragraph running onto the next page has that page's header (or the last
                // one's footer) between its lines.
                let Some(skip) = (0..3).find(|&j| cursor + j < lines.len() && fits(&lines[cursor + j].2)) else { break };
                if skip > 0 && lines[cursor + skip].0 == lines[cursor - 1].0 {
                    break;
                }
                cursor += skip;
                let l = lines[cursor].2.as_str();
                rest = if rest.len() > l.len() { &rest[l.len()..] } else { "" };
                cursor += 1;
            }
            // Cells sharing a line: this cell's text starts where its words do.
            let left = match (para.in_table, pages[lines[hit].0].lines.iter().find(|l| l.rect()[1] == lines[hit].1 && squash(&l.text) == lines[hit].2)) {
                (true, Some(l)) => {
                    let chars: Vec<char> = l.text.chars().collect();
                    let at = (0..chars.len()).filter(|&i| !chars[i].is_whitespace()).find(|&i| {
                        let rest: String = chars[i..].iter().collect();
                        let rest = squash(&rest);
                        rest.starts_with(&key) || (!rest.is_empty() && key.starts_with(&rest))
                    });
                    at.and_then(|i| l.boxes.get(i)).map_or(lines[hit].3, |b| b[0])
                }
                _ => lines[hit].3,
            };
            Some(Spot { page: lines[hit].0, top: lines[hit].1, left })
        })
        .collect()
}

/// Where a paragraph's first line was drawn, in CSS pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Spot {
    pub page: usize,
    pub top: f32,
    pub left: f32,
}

pub struct Anchor {
    pub para: usize,
    /// From the left edge of the text column, and from the top of the paragraph, in px.
    pub x: f32,
    pub y: f32,
}

/// The paragraph an item should hang from: the last one that starts on the item's page above
/// it, outside tables if there is one, else in the table cell under the item's middle.
/// Word places it across from where the column's text starts, or the cell's in a table, and
/// down from above the paragraph's space before.
pub fn anchor_for(info: &DocxInfo, places: &[Option<Spot>], page: usize, x: f32, y: f32, w: f32) -> Option<Anchor> {
    let on_page: Vec<(usize, Spot)> = places.iter().enumerate().filter_map(|(i, p)| p.filter(|s| s.page == page).map(|s| (i, s))).collect();
    let plain: Vec<_> = on_page.iter().copied().filter(|(i, _)| !info.paras[*i].in_table).collect();
    let centre = x + w / 2.0;
    // The cell under the middle: its paragraphs start furthest right while still left of it.
    let cell_left = on_page.iter().map(|(_, s)| s.left).filter(|l| *l <= centre).fold(None, |m: Option<f32>, l| Some(m.map_or(l, |m| m.max(l))));
    let in_cell: Vec<_> = on_page.iter().copied().filter(|(_, s)| Some(s.left) == cell_left).collect();
    let candidates = if !plain.is_empty() { plain } else if !in_cell.is_empty() { in_cell } else { on_page };
    let (para, at) = candidates.iter().rev().find(|(_, s)| s.top <= y).or(candidates.first()).copied()?;
    let left = if info.paras[para].in_table { at.left } else { info.margin_left };
    Some(Anchor { para, x: x - left, y: y - at.top + info.paras[para].space_before })
}

// ---------- writing items in ----------

pub struct Stamp {
    pub para: usize,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub png: Vec<u8>,
}

fn anchor_run(rel_id: &str, id: u32, name: &str, s: &Stamp) -> String {
    let emu = |px: f32| (px as f64 * EMU_PER_PX).round() as i64;
    let (x, y, w, h) = (emu(s.x), emu(s.y), emu(s.w), emu(s.h));
    let ns = r#"xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships""#;
    let pic = "http://schemas.openxmlformats.org/drawingml/2006/picture";
    format!(
        r#"<w:r {ns}><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="{rh}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>{x}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>{y}</wp:posOffset></wp:positionV><wp:extent cx="{w}" cy="{h}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="{id}" name="{name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="{pic}"><pic:pic><pic:nvPicPr><pic:cNvPr id="{id}" name="{name}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="{rel_id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{w}" cy="{h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>"#,
        rh = 251_660_000u32 + id
    )
}

/// Adds the items to a copy of the .docx as floating pictures, each in its paragraph.
pub fn stamp(data: &[u8], stamps: &[Stamp]) -> Result<Vec<u8>, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(data)).map_err(|e| e.to_string())?;
    let doc_path = main_part(&mut zip)?;
    let doc_dir = doc_path.rfind('/').map(|i| &doc_path[..=i]).unwrap_or("").to_string();
    let rels_path = format!("{doc_dir}_rels/{}.rels", &doc_path[doc_dir.len()..]);
    let mut xml = zip_text(&mut zip, &doc_path).ok_or("The main document part is missing.")?;
    let mut rels = zip_text(&mut zip, &rels_path).unwrap_or_else(|| {
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>"#.into()
    });
    let mut types = zip_text(&mut zip, "[Content_Types].xml").ok_or("This file has no content types.")?;

    let paras = parse_body(&xml, &Styles::default()).paras;
    if paras.is_empty() {
        return Err("This document has no paragraphs to attach to.".into());
    }
    if stamps.iter().any(|s| paras[s.para.min(paras.len() - 1)].insert_at == 0) {
        return Err("An item hangs from an empty paragraph Paperview can't attach to. Move it a little and save again.".into());
    }
    let mut rel_ids: Vec<String> = Vec::new();
    {
        let mut r = quick_xml::Reader::from_str(&rels);
        loop {
            match r.read_event() {
                Ok(Event::Start(e)) | Ok(Event::Empty(e)) => {
                    if let Some(id) = attr(&e, b"Id") {
                        rel_ids.push(id);
                    }
                }
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
        }
    }
    let mut doc_pr = 0u32;
    {
        let mut r = quick_xml::Reader::from_str(&xml);
        loop {
            match r.read_event() {
                Ok(Event::Start(e)) | Ok(Event::Empty(e)) if local(e.name().as_ref()) == b"docPr" => {
                    doc_pr = doc_pr.max(attr(&e, b"id").and_then(|v| v.parse().ok()).unwrap_or(0));
                }
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
        }
    }
    let names: Vec<String> = zip.file_names().filter_map(|n| n.ok().map(|n| n.to_string())).collect();
    let mut media: Vec<(String, &[u8])> = Vec::new();
    let mut new_rels = String::new();
    // Inserted back to front, so earlier offsets stay right.
    let mut inserts: Vec<(usize, String)> = Vec::new();
    let mut rel_n = rel_ids.len() + 1;
    let mut media_n = 1;
    for s in stamps {
        let p = &paras[s.para.min(paras.len() - 1)];
        while names.contains(&format!("{doc_dir}media/stamp{media_n}.png")) || media.iter().any(|(n, _)| n == &format!("stamp{media_n}.png")) {
            media_n += 1;
        }
        let file = format!("stamp{media_n}.png");
        while rel_ids.contains(&format!("rIdStamp{rel_n}")) {
            rel_n += 1;
        }
        let rel_id = format!("rIdStamp{rel_n}");
        rel_ids.push(rel_id.clone());
        new_rels.push_str(&format!(r#"<Relationship Id="{rel_id}" Type="{IMAGE_REL}" Target="media/{file}"/>"#));
        doc_pr += 1;
        let run = anchor_run(&rel_id, doc_pr, &format!("Stamp {doc_pr}"), s);
        inserts.push((p.insert_at, run));
        media.push((file, &s.png));
    }
    let mut by_offset = inserts;
    by_offset.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    for (at, run) in by_offset {
        xml.insert_str(at, &run);
    }
    let close = rels.rfind("</Relationships>").ok_or("Broken relationships part.")?;
    rels.insert_str(close, &new_rels);
    if !types.to_lowercase().contains(r#"extension="png""#) {
        let at = types.find("<Default").or_else(|| types.find("</Types>")).ok_or("Broken content types.")?;
        types.insert_str(at, r#"<Default Extension="png" ContentType="image/png"/>"#);
    }

    let mut out = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    for i in 0..zip.len() {
        let mut f = zip.by_index(i).map_err(|e| e.to_string())?;
        let name = f.name().map_err(|e| e.to_string())?.to_string();
        if name == doc_path || name == rels_path || name == "[Content_Types].xml" {
            continue;
        }
        let mut buf = Vec::new();
        f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        out.start_file(name, opts).map_err(|e| e.to_string())?;
        out.write_all(&buf).map_err(|e| e.to_string())?;
    }
    for (name, body) in [(doc_path.as_str(), xml.as_bytes()), (rels_path.as_str(), rels.as_bytes()), ("[Content_Types].xml", types.as_bytes())] {
        out.start_file(name, opts).map_err(|e| e.to_string())?;
        out.write_all(body).map_err(|e| e.to_string())?;
    }
    for (file, png) in media {
        out.start_file(format!("{doc_dir}media/{file}"), opts).map_err(|e| e.to_string())?;
        out.write_all(png).map_err(|e| e.to_string())?;
    }
    Ok(out.finish().map_err(|e| e.to_string())?.into_inner())
}

/// Title, author and dates from an Office file's docProps/core.xml.
pub fn office_props(bytes: &[u8]) -> Vec<(String, String)> {
    if !bytes.starts_with(b"PK") {
        return Vec::new();
    }
    let Ok(mut zip) = zip::ZipArchive::new(Cursor::new(bytes)) else { return Vec::new() };
    let Some(core) = zip_text(&mut zip, "docProps/core.xml") else { return Vec::new() };
    let mut values: HashMap<Vec<u8>, String> = HashMap::new();
    let mut reader = quick_xml::Reader::from_str(&core);
    let mut current: Option<Vec<u8>> = None;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => current = Some(local(e.name().as_ref()).to_vec()),
            Ok(Event::Text(t)) => {
                if let Some(k) = &current {
                    values.insert(k.clone(), t.unescape().map(|s| s.trim().to_string()).unwrap_or_default());
                }
            }
            Ok(Event::End(_)) => current = None,
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    let get = |k: &str| values.get(k.as_bytes()).cloned().unwrap_or_default();
    vec![
        ("Title".into(), get("title")),
        ("Subject".into(), get("subject")),
        ("Author".into(), get("creator")),
        ("Last saved by".into(), get("lastModifiedBy")),
        ("Created".into(), crate::util::fmt_iso(&get("created"))),
        ("Saved".into(), crate::util::fmt_iso(&get("modified"))),
    ]
}

#[cfg(test)]
mod tests;
