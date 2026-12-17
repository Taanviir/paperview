//! The file list as a tree of folders under the opened folder (or the open file's own folder).
//! Folders come first, then files, both in natural order, or newest first. Any folder can be
//! folded. The filter shows only folders with matches, all open.
//!
//! A folder can hold tens of thousands of files, so the tree is rebuilt only when the files,
//! the folder, the filter or the sort change; folding and opening files reuse it.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::Arc;

use crate::settings::Sort;
use crate::util::by_name;

#[derive(Clone, Debug, PartialEq)]
pub struct Row {
    pub folder: bool,
    pub depth: usize,
    /// A folder's path from the root ("a/b"); a file's full path.
    pub key: String,
    pub name: String,
    pub ext: String,
    pub count: usize,
    pub open: bool,
    pub path: Option<String>,
}

#[derive(Default, Clone)]
pub struct Node {
    pub dirs: Vec<(String, Node)>,
    pub files: Vec<FileEntry>,
    pub count: usize,
    pub latest: f64,
}

#[derive(Clone)]
pub struct FileEntry {
    pub path: String,
    pub name: String,
    pub ext: String,
    pub full: String,
}

#[derive(Default)]
pub struct TreeCache {
    files: Option<Arc<Vec<String>>>,
    root: String,
    query: String,
    sort: Option<Sort>,
    times: Option<Arc<HashMap<String, f64>>>,
    pub top: Node,
    /// Every file in the order the tree shows them with all folders open.
    pub order: Vec<String>,
}

impl TreeCache {
    pub fn update(&mut self, files: &Arc<Vec<String>>, root: &str, query: &str, sort: Sort, times: &Arc<HashMap<String, f64>>) {
        let same = self.files.as_ref().is_some_and(|f| Arc::ptr_eq(f, files))
            && self.root == root
            && self.query == query
            && self.sort == Some(sort)
            && self.times.as_ref().is_some_and(|t| Arc::ptr_eq(t, times));
        if same {
            return;
        }
        let mut top = Building::default();
        for f in files.iter() {
            if f.len() <= root.len() || !f.starts_with(root) {
                continue;
            }
            let rel = &f[root.len() + 1..];
            if !query.is_empty() && !rel.to_lowercase().contains(query) {
                continue;
            }
            let parts: Vec<&str> = rel.split(['/', '\\']).collect();
            let mut node = &mut top;
            node.count += 1;
            for part in &parts[..parts.len() - 1] {
                node = node.dirs.entry(part.to_string()).or_default();
                node.count += 1;
            }
            let full = parts[parts.len() - 1].to_string();
            let (name, ext) = match full.rfind('.') {
                Some(i) if i > 0 => (full[..i].to_string(), full[i..].to_string()),
                _ => (full.clone(), String::new()),
            };
            node.files.push(FileEntry { path: f.clone(), name, ext, full });
        }
        let time = |p: &str| times.get(p).copied().unwrap_or(0.0);
        let mut order = Vec::new();
        self.top = top.finish(sort, &time, &mut order);
        self.order = order;
        self.files = Some(files.clone());
        self.root = root.to_string();
        self.query = query.to_string();
        self.sort = Some(sort);
        self.times = Some(times.clone());
    }

    /// The rows to show: only open folders are walked, so folding a big one makes this cheap.
    pub fn rows(&self, collapsed: &HashSet<String>, all_open: bool) -> Vec<Row> {
        let mut rows = Vec::new();
        fn walk(node: &Node, depth: usize, prefix: &str, collapsed: &HashSet<String>, all_open: bool, rows: &mut Vec<Row>) {
            for (name, child) in &node.dirs {
                let key = if prefix.is_empty() { name.clone() } else { format!("{prefix}/{name}") };
                let open = all_open || !collapsed.contains(&key);
                rows.push(Row { folder: true, depth, key: key.clone(), name: name.clone(), ext: String::new(), count: child.count, open, path: None });
                if open {
                    walk(child, depth + 1, &key, collapsed, all_open, rows);
                }
            }
            for f in &node.files {
                rows.push(Row { folder: false, depth, key: f.path.clone(), name: f.name.clone(), ext: f.ext.clone(), count: 0, open: false, path: Some(f.path.clone()) });
            }
        }
        walk(&self.top, 0, "", collapsed, all_open, &mut rows);
        rows
    }

    pub fn node(&self, key: &str) -> Option<&Node> {
        let mut node = &self.top;
        for part in key.split('/').filter(|p| !p.is_empty()) {
            node = &node.dirs.iter().find(|(n, _)| n == part)?.1;
        }
        Some(node)
    }
}

#[derive(Default)]
struct Building {
    dirs: BTreeMap<String, Building>,
    files: Vec<FileEntry>,
    count: usize,
}

impl Building {
    // By date: newest first, and folders by their newest file, so recent work rises to the
    // top at every level. Ties and unknown times fall back to the name.
    fn finish(self, sort: Sort, time: &dyn Fn(&str) -> f64, order: &mut Vec<String>) -> Node {
        let by_date = sort == Sort::Date;
        let mut dirs: Vec<(String, Node)> = Vec::new();
        let mut child_order: Vec<Vec<String>> = Vec::new();
        for (name, b) in self.dirs {
            let mut o = Vec::new();
            let n = b.finish(sort, time, &mut o);
            dirs.push((name, n));
            child_order.push(o);
        }
        let mut idx: Vec<usize> = (0..dirs.len()).collect();
        idx.sort_by(|&a, &b| {
            let d = if by_date { dirs[b].1.latest.total_cmp(&dirs[a].1.latest) } else { std::cmp::Ordering::Equal };
            d.then_with(|| by_name(&dirs[a].0, &dirs[b].0))
        });
        let mut files = self.files;
        files.sort_by(|a, b| {
            let d = if by_date { time(&b.path).total_cmp(&time(&a.path)) } else { std::cmp::Ordering::Equal };
            d.then_with(|| by_name(&a.full, &b.full))
        });
        let mut sorted_dirs = Vec::with_capacity(dirs.len());
        let mut dirs_opt: Vec<Option<(String, Node)>> = dirs.into_iter().map(Some).collect();
        for &i in &idx {
            order.append(&mut child_order[i]);
            sorted_dirs.push(dirs_opt[i].take().unwrap());
        }
        order.extend(files.iter().map(|f| f.path.clone()));
        let latest = files
            .iter()
            .map(|f| time(&f.path))
            .chain(sorted_dirs.iter().map(|d| d.1.latest))
            .fold(0.0, f64::max);
        Node { dirs: sorted_dirs, files, count: self.count, latest }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folders_first_natural_order() {
        let files = Arc::new(vec![
            "/r/b.pdf".to_string(),
            "/r/a10.pdf".into(),
            "/r/a2.pdf".into(),
            "/r/sub/x.docx".into(),
            "/r/Sub2/y.md".into(),
        ]);
        let mut t = TreeCache::default();
        t.update(&files, "/r", "", Sort::Name, &Arc::new(HashMap::new()));
        let rows = t.rows(&HashSet::new(), false);
        let names: Vec<&str> = rows.iter().map(|r| r.name.as_str()).collect();
        assert_eq!(names, ["sub", "x", "Sub2", "y", "a2", "a10", "b"]);
        assert_eq!(t.order, ["/r/sub/x.docx", "/r/Sub2/y.md", "/r/a2.pdf", "/r/a10.pdf", "/r/b.pdf"]);
        let folded = t.rows(&HashSet::from(["sub".to_string()]), false);
        assert_eq!(folded.len(), 6);
        t.update(&files, "/r", "y", Sort::Name, &Arc::new(HashMap::new()));
        assert_eq!(t.rows(&HashSet::from(["Sub2".to_string()]), true).len(), 2);
    }
}
