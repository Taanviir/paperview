// Taking pages out of a PDF, with everything that belongs to them. The page loads this with a
// <script> tag; test/pdf-pages.test.mjs checks it.
//
// pdf-lib only unlinks a page: its text and pictures stay in the file, where anyone can get at
// them. So what hangs on the page goes too, and then whatever nothing in the file uses any more.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PdfPages = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // lib: pdf-lib. doc: a PDFDocument, which is changed. indexes: the pages to take out, from 0.
  function removePages(lib, doc, indexes) {
    const { PDFArray, PDFDict, PDFHexString, PDFName, PDFNull, PDFNumber, PDFRef, PDFStream, PDFString } = lib;
    const { context, catalog } = doc;
    const N = (name) => PDFName.of(name);
    const look = (o) => (o instanceof PDFRef ? context.lookup(o) : o);
    const dictOf = (o) => ((o = look(o)) instanceof PDFDict ? o : null);
    const listOf = (o) => ((o = look(o)) instanceof PDFArray ? o.asArray() : []);

    const all = doc.getPages().map((p) => p.ref);
    const out = new Set(indexes);
    const kept = all.map((_ref, i) => i).filter((i) => !out.has(i));
    if (!kept.length) throw new Error('a PDF needs at least one page.');
    if (kept.length === all.length) return;

    const gone = new Set([...out].map((i) => all[i]));  // the refs of what goes
    const annotsOf = (i) => listOf(doc.getPage(i).node.get(N('Annots'))).filter((a) => a instanceof PDFRef);
    const shared = new Set(kept.flatMap(annotsOf));
    for (const i of out) for (const a of annotsOf(i)) if (!shared.has(a)) gone.add(a);

    // The pairs of a name tree or number tree, whose leaves hold them in one list: key, value, key, value.
    function pairs(tree, key, seen = new Set()) {
      const node = dictOf(tree);
      if (!node || seen.has(node)) return [];
      seen.add(node);
      const list = listOf(node.get(N(key))), found = [];
      for (let i = 0; i + 1 < list.length; i += 2) found.push([look(list[i]), list[i + 1]]);
      return found.concat(...listOf(node.get(N('Kids'))).map((k) => pairs(k, key, seen)));
    }

    // ---------- bookmarks ----------

    const textOf = (o) => (o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : null);
    let named = null;
    // The page a destination leads to, which can go by a name.
    function pageAt(dest) {
      let to = look(dest);
      if (to instanceof PDFName) to = look(dictOf(catalog.get(N('Dests')))?.get(to));
      else if (textOf(to) !== null) {
        named ||= new Map(pairs(dictOf(catalog.get(N('Names')))?.get(N('Dests')), 'Names').map(([k, v]) => [textOf(k), v]));
        to = look(named.get(textOf(to)));
      }
      if (to instanceof PDFDict) to = look(to.get(N('D')));
      return to instanceof PDFArray && to.size() ? to.get(0) : null;
    }
    const leadsTo = (item) => pageAt(item.get(N('Dest')) || dictOf(item.get(N('A')))?.get(N('D')));

    // Takes out the bookmarks to pages that go, and links up the rest. One with others under it
    // stays as their heading. Returns how many show under it when it's open.
    function pruneOutline(parent, seen) {
      const items = [];
      let shows = 0;
      for (let ref = parent.get(N('First')); ref instanceof PDFRef && !seen.has(ref);) {
        seen.add(ref);
        const item = dictOf(ref);
        if (!item) break;
        const next = item.get(N('Next')), had = item.has(N('First'));
        const under = had ? pruneOutline(item, seen) : 0;
        const dead = gone.has(leadsTo(item));
        if (dead) for (const k of ['Dest', 'A']) item.delete(N(k));
        if (item.has(N('First')) || !(dead || (had && !leadsTo(item)))) {
          items.push([ref, item]);
          shows += 1 + (look(item.get(N('Count')))?.asNumber?.() > 0 ? under : 0);
        }
        ref = next;
      }
      const put = (dict, key, value) => (value ? dict.set(N(key), value) : dict.delete(N(key)));
      items.forEach(([, item], i) => { put(item, 'Prev', items[i - 1]?.[0]); put(item, 'Next', items[i + 1]?.[0]); });
      put(parent, 'First', items[0]?.[0]);
      put(parent, 'Last', items.at(-1)?.[0]);
      const closed = look(parent.get(N('Count')))?.asNumber?.() < 0;
      put(parent, 'Count', shows && PDFNumber.of(closed ? -shows : shows));
      return shows;
    }
    const outline = dictOf(catalog.get(N('Outlines')));
    if (outline) {
      pruneOutline(outline, new Set());
      if (!outline.has(N('First'))) catalog.delete(N('Outlines'));
    }
    const opens = look(catalog.get(N('OpenAction')));
    if (opens && gone.has(pageAt(opens instanceof PDFDict ? opens.get(N('D')) : opens))) catalog.delete(N('OpenAction'));

    // ---------- form fields ----------

    // A field goes with the last of its boxes, and with it what was filled in.
    function pruneFields(holder, key, seen) {
      const list = listOf(holder.get(N(key)));
      const left = list.filter((ref) => {
        const field = dictOf(ref);
        if (gone.has(ref)) return false;
        if (!field?.has(N('Kids')) || seen.has(field)) return true;
        seen.add(field);
        if (pruneFields(field, 'Kids', seen)) return true;
        gone.add(ref);
        return false;
      });
      if (left.length < list.length) holder.set(N(key), context.obj(left));
      return left.length || !list.length;
    }
    const form = dictOf(catalog.get(N('AcroForm')));
    if (form) {
      pruneFields(form, 'Fields', new Set());
      if (form.has(N('CO'))) form.set(N('CO'), context.obj(listOf(form.get(N('CO'))).filter((f) => !gone.has(f))));
      form.delete(N('XFA'));  // a second copy of the whole form, filled in, which only a few readers use
    }

    // ---------- tags ----------

    // Tags, for screen readers, can hold a page's words once more. One goes when all it's about does.
    const tagged = new Map();
    function pruneTags(tag) {
      if (tagged.has(tag)) return tagged.get(tag);
      tagged.set(tag, true);
      const page = tag.get(N('Pg')), k = tag.get(N('K'));
      const list = look(k) instanceof PDFArray ? listOf(k) : k ? [k] : [];
      const left = list.filter((kid) => {
        const o = look(kid);
        if (o instanceof PDFNumber) return !gone.has(page);
        if (!(o instanceof PDFDict)) return true;
        if (!o.has(N('S'))) return !gone.has(o.get(N('Pg')) || page) && !gone.has(o.get(N('Obj')));
        if (pruneTags(o)) return true;
        gone.add(kid);
        return false;
      });
      if (left.length < list.length) tag.set(N('K'), context.obj(left));
      const stays = list.length ? left.length > 0 : !gone.has(page);
      tagged.set(tag, stays);
      return stays;
    }
    const tags = dictOf(catalog.get(N('StructTreeRoot')));
    if (tags) pruneTags(tags);

    // ---------- page numbers ----------

    // Page numbers of the PDF's own, such as i, ii, 1, 2: each page keeps the one it had.
    if (catalog.has(N('PageLabels'))) {
      const runs = pairs(catalog.get(N('PageLabels')), 'Nums').filter(([at]) => at instanceof PDFNumber).map(([at, run]) => ({ at: at.asNumber(), run: dictOf(run) })).sort((a, b) => a.at - b.at);
      const nums = [];
      let last = null;
      kept.forEach((i, at) => {
        const of = runs.findLast((r) => r.at <= i);
        if (last && last.of === of && last.i === i - 1) return void (last.i = i);
        last = { of, i };
        const label = of?.run ? of.run.clone(context) : context.obj({ S: 'D' });
        label.set(N('St'), PDFNumber.of((look(of?.run?.get(N('St')))?.asNumber?.() ?? 1) + i - (of?.at ?? 0)));
        nums.push(at, label);
      });
      catalog.set(N('PageLabels'), context.obj({ Nums: nums }));
    }

    // ---------- the pages, and what's left over ----------

    for (const i of [...out].sort((a, b) => b - a)) doc.removePage(i);

    // From what the file starts with to all that's used, dropping what still points at a page that went.
    const { Root, Info, Encrypt, ID } = context.trailerInfo;
    const used = new Set(), todo = [Root, Info, Encrypt, ID];
    while (todo.length) {
      let o = todo.pop();
      if (o instanceof PDFRef) {
        if (used.has(o)) continue;
        used.add(o);
        o = context.lookup(o);
      }
      if (o instanceof PDFStream) o = o.dict;
      if (o instanceof PDFDict) {
        for (const [key, value] of o.entries()) gone.has(value) ? o.delete(key) : todo.push(value);
      } else if (o instanceof PDFArray) {
        o.asArray().forEach((value, i) => (gone.has(value) ? o.set(i, PDFNull) : todo.push(value)));
      }
    }
    for (const [ref] of context.enumerateIndirectObjects()) if (!used.has(ref)) context.delete(ref);
  }
  return { removePages };
});
