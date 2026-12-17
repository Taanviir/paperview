//! Spreadsheets, view only: each sheet as a grid with Excel's column letters and row numbers,
//! merged cells, column widths and numbers formatted as the file says.
//!
//! calamine reads the values of every format. For .xlsx files the column widths and number
//! formats come straight from the sheet's XML, which calamine doesn't expose.

use std::collections::HashMap;
use std::io::{Cursor, Read};

use calamine::{Data, Reader, open_workbook_auto_from_rs};

/// A sheet this big is shown in part: a grid of a million cells would freeze the window.
pub const MAX_ROWS: usize = 5000;
const MAX_CELLS: usize = 250_000;

pub struct Workbook {
    pub sheets: Vec<Sheet>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum CellKind {
    Text,
    Number,
    Error,
}

#[derive(Clone, Debug)]
pub struct Cell {
    pub text: String,
    pub kind: CellKind,
}

pub struct Sheet {
    pub name: String,
    /// The first row and column the range starts at (zero-based), for the labels.
    pub first_row: usize,
    pub first_col: usize,
    pub rows: Vec<Vec<Option<Cell>>>,
    /// Width of each column in pixels.
    pub widths: Vec<f32>,
    /// (row, col, rows, cols) relative to the first row and column.
    pub merges: Vec<(usize, usize, usize, usize)>,
    /// Set when only part of the sheet is shown.
    pub note: Option<String>,
}

impl Sheet {
    pub fn is_empty(&self) -> bool {
        self.rows.is_empty()
    }
}

pub fn col_name(mut c: usize) -> String {
    let mut s = Vec::new();
    loop {
        s.push(b'A' + (c % 26) as u8);
        if c < 26 {
            break;
        }
        c = c / 26 - 1;
    }
    s.reverse();
    String::from_utf8(s).unwrap_or_default()
}

pub fn load(bytes: &[u8], ext: &str) -> Result<Workbook, String> {
    if ext == "csv" || ext == "tsv" {
        return load_csv(bytes, if ext == "tsv" { b'\t' } else { b',' });
    }
    let mut wb = open_workbook_auto_from_rs(Cursor::new(bytes.to_vec())).map_err(|e| e.to_string())?;
    let names = wb.sheet_names().to_vec();
    if names.is_empty() {
        return Err("No sheets".into());
    }
    let xlsx = if ext == "xlsx" || ext == "xlsm" { XlsxExtras::read(bytes) } else { None };
    let mut sheets = Vec::new();
    for (i, name) in names.iter().enumerate() {
        let range = wb.worksheet_range(name).map_err(|e| e.to_string())?;
        let merges = match &mut wb {
            calamine::Sheets::Xlsx(x) => x.merge_cells_by_sheet_name(name).unwrap_or_default(),
            calamine::Sheets::Xls(x) => x.merge_cells_by_sheet_name(name).unwrap_or_default(),
            _ => Vec::new(),
        };
        let extras = xlsx.as_ref().and_then(|x| x.sheets.get(i));
        sheets.push(build_sheet(name, &range, &merges, extras, xlsx.as_ref()));
    }
    Ok(Workbook { sheets })
}

fn build_sheet(
    name: &str,
    range: &calamine::Range<Data>,
    merges: &[calamine::Dimensions],
    extras: Option<&SheetExtras>,
    book: Option<&XlsxExtras>,
) -> Sheet {
    let empty = Sheet { name: name.into(), first_row: 0, first_col: 0, rows: Vec::new(), widths: Vec::new(), merges: Vec::new(), note: None };
    let (Some(start), Some(end)) = (range.start(), range.end()) else { return empty };
    let (r0, c0) = (start.0 as usize, start.1 as usize);
    let cols = end.1 as usize - c0 + 1;
    let total_rows = end.0 as usize - r0 + 1;
    let shown = total_rows.min(MAX_ROWS).min((MAX_CELLS / cols).max(1));
    let rows = (0..shown)
        .map(|r| {
            (0..cols)
                .map(|c| {
                    let v = range.get((r, c))?;
                    let fmt = extras
                        .and_then(|e| e.styles.get(&((r0 + r) as u32, (c0 + c) as u32)))
                        .and_then(|s| book.and_then(|b| b.formats.get(*s as usize)))
                        .map(String::as_str);
                    cell(v, fmt)
                })
                .collect()
        })
        .collect();
    let widths = (0..cols)
        .map(|c| {
            let w = extras.and_then(|e| e.widths.get(&((c0 + c) as u32))).copied();
            // Excel's own unit is about 7 pixels.
            w.map(|w| w * 7.0 + 5.0).unwrap_or(80.0).clamp(40.0, 400.0)
        })
        .collect();
    let merges = merges
        .iter()
        .filter_map(|d| {
            let (sr, sc) = (d.start.0 as usize, d.start.1 as usize);
            let (er, ec) = (d.end.0 as usize, d.end.1 as usize);
            (sr >= r0 && sc >= c0 && sr - r0 < shown).then(|| (sr - r0, sc - c0, er - sr + 1, ec - sc + 1))
        })
        .collect();
    let note = (shown < total_rows).then(|| format!("Showing the first {} rows.", group_thousands(shown as i64)));
    Sheet { name: name.into(), first_row: r0, first_col: c0, rows, widths, merges, note }
}

fn cell(v: &Data, fmt: Option<&str>) -> Option<Cell> {
    let (text, kind) = match v {
        Data::Empty => return None,
        Data::String(s) => (s.clone(), CellKind::Text),
        Data::Bool(b) => ((if *b { "TRUE" } else { "FALSE" }).into(), CellKind::Text),
        Data::Int(i) => (format_number(*i as f64, fmt), CellKind::Number),
        Data::Float(f) => (format_number(*f, fmt), CellKind::Number),
        Data::DateTime(d) => (format_excel_date(d.as_f64(), fmt), CellKind::Number),
        Data::DateTimeIso(s) | Data::DurationIso(s) => (s.clone(), CellKind::Number),
        Data::Error(e) => (format!("{e}"), CellKind::Error),
    };
    Some(Cell { text, kind })
}

fn load_csv(bytes: &[u8], sep: u8) -> Result<Workbook, String> {
    let text = crate::util::decode_text(bytes);
    let mut rdr = csv::ReaderBuilder::new().has_headers(false).flexible(true).delimiter(sep).from_reader(text.as_bytes());
    let mut rows: Vec<Vec<Option<Cell>>> = Vec::new();
    let mut total = 0usize;
    for rec in rdr.records() {
        let rec = rec.map_err(|e| e.to_string())?;
        total += 1;
        if rows.len() >= MAX_ROWS {
            continue;
        }
        rows.push(
            rec.iter()
                .map(|s| {
                    if s.is_empty() {
                        return None;
                    }
                    let num = s.trim().parse::<f64>().is_ok();
                    Some(Cell { text: s.to_string(), kind: if num { CellKind::Number } else { CellKind::Text } })
                })
                .collect(),
        );
    }
    let cols = rows.iter().map(Vec::len).max().unwrap_or(0);
    for r in &mut rows {
        r.resize(cols, None);
    }
    let note = (total > rows.len()).then(|| format!("Showing the first {} rows.", group_thousands(rows.len() as i64)));
    Ok(Workbook {
        sheets: vec![Sheet { name: "Sheet1".into(), first_row: 0, first_col: 0, widths: vec![80.0; cols], rows, merges: Vec::new(), note }],
    })
}

// ---------- number formats ----------

fn group_thousands(n: i64) -> String {
    let s = n.unsigned_abs().to_string();
    let mut out = String::new();
    for (i, ch) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(ch);
    }
    if n < 0 { format!("-{out}") } else { out }
}

/// A number as Excel's format code says, for the common codes: decimals, thousands, percent,
/// currency signs and literal text. Anything else shows as General.
pub fn format_number(v: f64, fmt: Option<&str>) -> String {
    let general = || {
        if v.fract() == 0.0 && v.abs() < 1e15 {
            format!("{}", v as i64)
        } else {
            let s = format!("{:.10}", v);
            let s = s.trim_end_matches('0').trim_end_matches('.');
            s.to_string()
        }
    };
    let Some(fmt) = fmt else { return general() };
    // Positive;negative;zero sections. Only the first two matter here.
    let sections: Vec<&str> = fmt.split(';').collect();
    let (code, neg_section) = if v < 0.0 && sections.len() > 1 { (sections[1], true) } else { (sections[0], false) };
    let code = strip_format_noise(code);
    if code.is_empty() || code.eq_ignore_ascii_case("general") || code == "@" {
        return general();
    }
    let percent = code.contains('%');
    let v = if percent { v * 100.0 } else { v };
    let digits_at = code.find(['0', '#']);
    let Some(start) = digits_at else { return general() };
    let end = code.rfind(['0', '#']).map(|i| i + 1).unwrap_or(start);
    let (prefix, number, suffix) = (&code[..start], &code[start..end], &code[end..]);
    let decimals = number.split_once('.').map(|(_, d)| d.chars().filter(|c| *c == '0' || *c == '#').count()).unwrap_or(0);
    let grouped = number.contains(',');
    let abs = if neg_section { v.abs() } else { v };
    let mut s = format!("{:.*}", decimals, abs.abs());
    if grouped {
        let (int, frac) = s.split_once('.').map(|(a, b)| (a.to_string(), Some(b.to_string()))).unwrap_or((s.clone(), None));
        let g = group_thousands(int.parse::<i64>().unwrap_or(0));
        s = match frac {
            Some(f) => format!("{g}.{f}"),
            None => g,
        };
    }
    let sign = if !neg_section && abs < 0.0 { "-" } else { "" };
    format!("{}{sign}{s}{}", prefix, suffix)
}

/// Brackets ([$€-x], [Red]), quotes, escapes and padding taken out, keeping literal text.
fn strip_format_noise(code: &str) -> String {
    let mut out = String::new();
    let mut chars = code.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '[' => {
                let mut inner = String::new();
                for d in chars.by_ref() {
                    if d == ']' {
                        break;
                    }
                    inner.push(d);
                }
                if let Some(sym) = inner.strip_prefix('$') {
                    out.push_str(sym.split('-').next().unwrap_or(""));
                }
            }
            '"' => {
                for d in chars.by_ref() {
                    if d == '"' {
                        break;
                    }
                    out.push(d);
                }
            }
            '\\' => {
                if let Some(d) = chars.next() {
                    out.push(d);
                }
            }
            '_' | '*' => {
                chars.next();
                if c == '_' {
                    out.push(' ');
                }
            }
            _ => out.push(c),
        }
    }
    out.trim().to_string()
}

/// An Excel date serial (days since 1899-12-30). With a time of day when it has one.
pub fn format_excel_date(serial: f64, fmt: Option<&str>) -> String {
    let days = serial.floor() as i64;
    let secs = ((serial - serial.floor()) * 86400.0).round() as i64;
    let date = jiff::civil::date(1899, 12, 30).checked_add(jiff::Span::new().days(days));
    let Ok(date) = date else { return format!("{serial}") };
    let time_only = serial < 1.0 && fmt.is_some_and(|f| !f.to_lowercase().contains('d') && !f.to_lowercase().contains('y'));
    let hm = format!("{:02}:{:02}", secs / 3600, (secs / 60) % 60);
    if time_only {
        return hm;
    }
    let d = format!("{:04}-{:02}-{:02}", date.year(), date.month(), date.day());
    if secs > 0 { format!("{d} {hm}") } else { d }
}

// ---------- xlsx extras: widths and formats ----------

struct XlsxExtras {
    /// Number format code for each cell style index (cellXfs).
    formats: Vec<String>,
    sheets: Vec<SheetExtras>,
}

#[derive(Default)]
struct SheetExtras {
    widths: HashMap<u32, f32>,
    /// (row, col) -> style index, for cells with a style.
    styles: HashMap<(u32, u32), u32>,
}

fn builtin_format(id: u32) -> Option<&'static str> {
    Some(match id {
        0 => "General",
        1 => "0",
        2 => "0.00",
        3 => "#,##0",
        4 => "#,##0.00",
        9 => "0%",
        10 => "0.00%",
        11 => "0.00E+00",
        37 => "#,##0 ;(#,##0)",
        38 => "#,##0 ;[Red](#,##0)",
        39 => "#,##0.00;(#,##0.00)",
        40 => "#,##0.00;[Red](#,##0.00)",
        49 => "@",
        _ => return None,
    })
}

impl XlsxExtras {
    fn read(bytes: &[u8]) -> Option<XlsxExtras> {
        let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).ok()?;
        let mut read = |name: &str| -> Option<String> {
            let mut f = zip.by_name(name).ok()?;
            let mut s = String::new();
            f.read_to_string(&mut s).ok()?;
            Some(s)
        };
        let workbook = read("xl/workbook.xml")?;
        let rels = read("xl/_rels/workbook.xml.rels").unwrap_or_default();
        let styles = read("xl/styles.xml").unwrap_or_default();
        let formats = parse_formats(&styles);
        let targets: HashMap<String, String> = attrs_of(&rels, "Relationship")
            .into_iter()
            .filter_map(|a| Some((a.get("Id")?.clone(), a.get("Target")?.clone())))
            .collect();
        let mut sheets = Vec::new();
        for a in attrs_of(&workbook, "sheet") {
            let target = a.get("r:id").and_then(|id| targets.get(id)).cloned().unwrap_or_default();
            let path = if let Some(abs) = target.strip_prefix('/') { abs.to_string() } else { format!("xl/{target}") };
            sheets.push(read(&path).map(|x| parse_sheet(&x)).unwrap_or_default());
        }
        Some(XlsxExtras { formats, sheets })
    }
}

/// The attributes of every element named `tag`, in order. A small scan, not a full parser:
/// these parts are machine-written and simple.
fn attrs_of(xml: &str, tag: &str) -> Vec<HashMap<String, String>> {
    use quick_xml::events::Event;
    let mut reader = quick_xml::Reader::from_str(xml);
    let mut out = Vec::new();
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let local = name.rsplit(':').next().unwrap_or(&name);
                if local == tag {
                    let mut m = HashMap::new();
                    for a in e.attributes().flatten() {
                        let k = String::from_utf8_lossy(a.key.as_ref()).to_string();
                        let v = a.unescape_value().map(|v| v.to_string()).unwrap_or_default();
                        m.insert(k, v);
                    }
                    out.push(m);
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

fn parse_formats(styles: &str) -> Vec<String> {
    let custom: HashMap<u32, String> = attrs_of(styles, "numFmt")
        .into_iter()
        .filter_map(|a| Some((a.get("numFmtId")?.parse().ok()?, a.get("formatCode")?.clone())))
        .collect();
    // cellXfs are the "xf" elements after <cellXfs>; cellStyleXfs come first.
    let cell_xfs = styles.split_once("<cellXfs").map(|(_, rest)| rest).unwrap_or("");
    let cell_xfs = cell_xfs.split_once("</cellXfs>").map(|(a, _)| a).unwrap_or(cell_xfs);
    attrs_of(&format!("<cellXfs{cell_xfs}</cellXfs>"), "xf")
        .into_iter()
        .map(|a| {
            let id: u32 = a.get("numFmtId").and_then(|v| v.parse().ok()).unwrap_or(0);
            custom.get(&id).cloned().or_else(|| builtin_format(id).map(String::from)).unwrap_or_else(|| "General".into())
        })
        .collect()
}

fn parse_sheet(xml: &str) -> SheetExtras {
    let mut out = SheetExtras::default();
    for a in attrs_of(xml, "col") {
        let (Some(min), Some(max), Some(w)) = (a.get("min"), a.get("max"), a.get("width")) else { continue };
        let (Ok(min), Ok(max), Ok(w)) = (min.parse::<u32>(), max.parse::<u32>(), w.parse::<f32>()) else { continue };
        for c in min..=max.min(min + 16384) {
            out.widths.insert(c - 1, w);
        }
    }
    for a in attrs_of(xml, "c") {
        let (Some(r), Some(s)) = (a.get("r"), a.get("s")) else { continue };
        if let (Some(pos), Ok(s)) = (cell_ref(r), s.parse::<u32>()) {
            out.styles.insert(pos, s);
        }
    }
    out
}

/// "B12" -> (11, 1).
fn cell_ref(r: &str) -> Option<(u32, u32)> {
    let split = r.find(|c: char| c.is_ascii_digit())?;
    let (letters, digits) = r.split_at(split);
    let mut col = 0u32;
    for b in letters.bytes() {
        col = col * 26 + (b.to_ascii_uppercase() - b'A' + 1) as u32;
    }
    Some((digits.parse::<u32>().ok()? - 1, col.checked_sub(1)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats() {
        assert_eq!(format_number(1234.5, Some("#,##0.00")), "1,234.50");
        assert_eq!(format_number(0.125, Some("0.0%")), "12.5%");
        assert_eq!(format_number(-5.0, Some("#,##0;(#,##0)")), "(5)");
        assert_eq!(format_number(42.0, Some("[$€-2] #,##0.00")), "€ 42.00");
        assert_eq!(format_number(3.0, None), "3");
        assert_eq!(col_name(0), "A");
        assert_eq!(col_name(27), "AB");
        assert_eq!(cell_ref("AB12"), Some((11, 27)));
        assert_eq!(format_excel_date(45000.0, None), "2023-03-15");
    }
}
