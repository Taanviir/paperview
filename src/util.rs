//! Small helpers: dates, sizes and text decoding.

use std::time::SystemTime;

const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG: [&str; 12] = [
    "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
];

/// "17 Dec 2026, 16:05", in local time.
pub fn fmt_time(t: SystemTime) -> String {
    let Ok(ts) = jiff::Timestamp::try_from(t) else { return String::new() };
    let z = ts.to_zoned_datetime(jiff::tz::TimeZone::system());
    fmt_date_parts(z.year(), z.month(), z.day(), z.hour(), z.minute())
}

pub fn fmt_date_parts(year: i16, month: i8, day: i8, hour: i8, minute: i8) -> String {
    let m = MONTHS.get((month.max(1) - 1) as usize).copied().unwrap_or("");
    format!("{day} {m} {year}, {hour:02}:{minute:02}")
}

/// An ISO 8601 date from an Office file's core properties, in local time.
pub fn fmt_iso(s: &str) -> String {
    s.parse::<jiff::Timestamp>()
        .map(|ts| {
            let z = ts.to_zoned_datetime(jiff::tz::TimeZone::system());
            fmt_date_parts(z.year(), z.month(), z.day(), z.hour(), z.minute())
        })
        .unwrap_or_default()
}

/// Today written out, so it reads the same everywhere: "17 December 2026".
pub fn today_long() -> String {
    let z = jiff::ZonedDateTime::now();
    format!("{} {} {}", z.day(), MONTHS_LONG[(z.month() - 1) as usize], z.year())
}

pub fn fmt_size(n: u64) -> String {
    if n < 1024 {
        format!("{n} bytes")
    } else if n < 1024 * 1024 {
        format!("{:.1} KB", n as f64 / 1024.0)
    } else {
        format!("{:.1} MB", n as f64 / 1048576.0)
    }
}

/// UTF-8 unless the file starts with a UTF-16 byte order mark.
pub fn decode_text(bytes: &[u8]) -> String {
    let utf16 = |be: bool| {
        let units: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| if be { u16::from_be_bytes([c[0], c[1]]) } else { u16::from_le_bytes([c[0], c[1]]) })
            .collect();
        String::from_utf16_lossy(&units)
    };
    match bytes {
        [0xFF, 0xFE, ..] => utf16(false),
        [0xFE, 0xFF, ..] => utf16(true),
        [0xEF, 0xBB, 0xBF, rest @ ..] => String::from_utf8_lossy(rest).into(),
        _ => String::from_utf8_lossy(bytes).into(),
    }
}

/// Natural order, ignoring case: "file 2" before "file 10".
pub fn by_name(a: &str, b: &str) -> std::cmp::Ordering {
    let mut ai = a.chars().peekable();
    let mut bi = b.chars().peekable();
    loop {
        match (ai.peek().copied(), bi.peek().copied()) {
            (None, None) => return std::cmp::Ordering::Equal,
            (None, _) => return std::cmp::Ordering::Less,
            (_, None) => return std::cmp::Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let mut na = String::new();
                while let Some(c) = ai.peek().copied().filter(char::is_ascii_digit) {
                    na.push(c);
                    ai.next();
                }
                let mut nb = String::new();
                while let Some(c) = bi.peek().copied().filter(char::is_ascii_digit) {
                    nb.push(c);
                    bi.next();
                }
                let (ta, tb) = (na.trim_start_matches('0'), nb.trim_start_matches('0'));
                let o = ta.len().cmp(&tb.len()).then_with(|| ta.cmp(tb));
                if o != std::cmp::Ordering::Equal {
                    return o;
                }
            }
            (Some(x), Some(y)) => {
                let o = x.to_lowercase().cmp(y.to_lowercase());
                if o != std::cmp::Ordering::Equal {
                    return o;
                }
                ai.next();
                bi.next();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn natural() {
        let mut v = vec!["file 10", "File 2", "file 1"];
        v.sort_by(|a, b| by_name(a, b));
        assert_eq!(v, ["file 1", "File 2", "file 10"]);
    }

    #[test]
    fn utf16() {
        assert_eq!(decode_text(&[0xFF, 0xFE, b'h', 0, b'i', 0]), "hi");
    }
}
