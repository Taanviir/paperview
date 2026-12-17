//! The file types Paperview opens. build/windows/install.ps1 and uninstall.ps1 keep their
//! own copy of the extensions, so update them too.

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Kind {
    Docx,
    Pdf,
    Pptx,
    Sheet,
    Image,
    Text,
    Html,
}

pub const ALL: [Kind; 7] = [Kind::Docx, Kind::Pdf, Kind::Pptx, Kind::Sheet, Kind::Image, Kind::Text, Kind::Html];

impl Kind {
    pub fn label(self) -> &'static str {
        match self {
            Kind::Docx => "Word documents",
            Kind::Pdf => "PDF documents",
            Kind::Pptx => "PowerPoint presentations",
            Kind::Sheet => "Spreadsheets",
            Kind::Image => "Images",
            Kind::Text => "Text and Markdown",
            Kind::Html => "Web pages",
        }
    }

    /// The label for one file: "Word document".
    pub fn singular(self) -> &'static str {
        self.label().trim_end_matches('s')
    }

    pub fn exts(self) -> &'static [&'static str] {
        match self {
            Kind::Docx => &["docx"],
            Kind::Pdf => &["pdf"],
            Kind::Pptx => &["pptx"],
            Kind::Sheet => &["xlsx", "xlsm", "xls", "ods", "csv", "tsv"],
            Kind::Image => &["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif", "svg", "ico"],
            Kind::Text => &["txt", "md", "markdown"],
            Kind::Html => &["html", "htm"],
        }
    }

    /// Signing, saving and printing, by kind. Spreadsheets, text and web pages are for reading.
    pub fn can_sign(self) -> bool {
        matches!(self, Kind::Docx | Kind::Pdf | Kind::Pptx | Kind::Image)
    }

    pub fn save_label(self) -> Option<&'static str> {
        match self {
            Kind::Docx => Some("Save DOCX"),
            Kind::Pdf => Some("Save PDF"),
            Kind::Image => Some("Save image"),
            _ => None,
        }
    }

    pub fn can_print(self) -> bool {
        self.can_sign()
    }

    /// Drawn as pages that sit in the middle of the window and can carry items.
    pub fn paged(self) -> bool {
        self.can_sign()
    }

    pub fn open_failed(self) -> &'static str {
        match self {
            Kind::Docx => "This file could not be opened. Only .docx files are supported (not old .doc).",
            Kind::Pdf => "This PDF could not be opened. It may be damaged or need a password.",
            Kind::Pptx => "This presentation could not be opened. Only .pptx files are supported (not old .ppt).",
            Kind::Sheet => "This spreadsheet could not be opened.",
            Kind::Image => "This image could not be opened.",
            Kind::Text | Kind::Html => "This file could not be opened.",
        }
    }
}

pub fn ext_of(path: &str) -> String {
    let name = base_name(path);
    match name.rfind('.') {
        Some(i) if i + 1 < name.len() => name[i + 1..].to_ascii_lowercase(),
        _ => String::new(),
    }
}

pub fn kind_of(path: &str) -> Option<Kind> {
    let ext = ext_of(path);
    ALL.into_iter().find(|k| k.exts().contains(&ext.as_str()))
}

pub fn all_exts() -> Vec<&'static str> {
    ALL.iter().flat_map(|k| k.exts().iter().copied()).collect()
}

// Paths are handled as strings with either separator: Paperview runs on Windows but also
// lists \\wsl.localhost folders and runs under Linux for development.
pub fn base_name(p: &str) -> &str {
    p.rsplit(['/', '\\']).next().unwrap_or(p)
}

/// A drive root keeps its separator ("C:\\"): on Windows "C:" alone means C's current folder.
pub fn dir_name(p: &str) -> String {
    match p.rfind(['/', '\\']) {
        None => p.to_string(),
        Some(i) => {
            let head = &p[..i];
            if i == 0 || (head.len() == 2 && head.ends_with(':')) { p[..=i].to_string() } else { head.to_string() }
        }
    }
}

pub fn trim_sep(dir: &str) -> &str {
    let t = dir.trim_end_matches(['/', '\\']);
    if t.is_empty() { dir } else { t }
}

pub fn is_inside(p: &str, dir: &str) -> bool {
    let d = trim_sep(dir);
    p.len() > d.len() && p.starts_with(d) && matches!(p.as_bytes()[d.len()], b'/' | b'\\')
}

pub fn without_ext(p: &str) -> &str {
    let name_start = p.len() - base_name(p).len();
    match p[name_start..].rfind('.') {
        Some(i) if i > 0 => &p[..name_start + i],
        _ => p,
    }
}

pub fn sep_of(p: &str) -> char {
    if p.contains('\\') { '\\' } else { '/' }
}

pub fn join(dir: &str, name: &str) -> String {
    let d = trim_sep(dir);
    if d.ends_with(['/', '\\']) { format!("{d}{name}") } else { format!("{d}{}{name}", sep_of(d)) }
}

pub fn is_supported(p: &str) -> bool {
    kind_of(p).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths() {
        assert_eq!(dir_name(r"C:\a\b.docx"), r"C:\a");
        assert_eq!(dir_name(r"C:\b.docx"), r"C:\");
        assert_eq!(dir_name("/home/x/b.md"), "/home/x");
        assert_eq!(kind_of("A.DOCX"), Some(Kind::Docx));
        assert_eq!(kind_of("a.doc"), None);
        assert!(is_inside(r"C:\a\b\c.pdf", r"C:\a"));
        assert!(!is_inside(r"C:\ab\c.pdf", r"C:\a"));
        assert_eq!(without_ext(r"C:\x.y\file.tar.pdf"), r"C:\x.y\file.tar");
        assert_eq!(without_ext(r"C:\x.y\file"), r"C:\x.y\file");
    }
}
