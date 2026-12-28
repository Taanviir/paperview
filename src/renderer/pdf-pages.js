// Putting a PDF's pages in another order, turning them, adding those of other PDFs, and taking some
// out with everything that belongs to them. The page loads this with a <script> tag; test/pdf-pages.test.mjs checks it.
//
// pdf-lib only unlinks a page: its text and pictures stay in the file, where anyone can get at
// them. So what hangs on the page goes too, and then whatever nothing in the file uses any more.
const PdfPages = (() => {
  // Ways to look around in a PDF. lib: pdf-lib. doc: a PDFDocument.
  function around(lib, doc) {
    const { PDFArray, PDFDict, PDFHexString, PDFName, PDFPageLeaf, PDFRef, PDFString } = lib;
    const { context, catalog } = doc;
    const N = (name) => PDFName.of(name);
    const look = (o) => (o instanceof PDFRef ? context.lookup(o) : o);
    const dictOf = (o) => ((o = look(o)) instanceof PDFDict ? o : null);
    const listOf = (o) => ((o = look(o)) instanceof PDFArray ? o.asArray() : []);
    const textOf = (o) => ((o = look(o)) instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : null);

    // The pages, in order, as { ref, node }. Read anew, as pdf-lib keeps the ones it saw first.
    function pagesNow() {
      const found = [];
      catalog.Pages().traverse((node, ref) => { if (node instanceof PDFPageLeaf) found.push({ ref, node }); });
      return found;
    }

    // The pairs of a name tree or number tree, whose leaves hold them in one list: key, value, key, value.
    function pairs(tree, key, seen = new Set()) {
      const node = dictOf(tree);
      if (!node || seen.has(node)) return [];
      seen.add(node);
      const list = listOf(node.get(N(key))), found = [];
      for (let i = 0; i + 1 < list.length; i += 2) found.push([look(list[i]), list[i + 1]]);
      return found.concat(...listOf(node.get(N('Kids'))).map((k) => pairs(k, key, seen)));
    }

    // Where a destination leads, which can go by a name: [page, how to show it, …].
    let named = null;
    function placeOf(dest) {
      let to = look(dest);
      if (to instanceof PDFName) to = look(dictOf(catalog.get(N('Dests')))?.get(to));
      else if (textOf(to) !== null) {
        named ||= new Map(pairs(dictOf(catalog.get(N('Names')))?.get(N('Dests')), 'Names').map(([k, v]) => [textOf(k), v]));
        to = look(named.get(textOf(to)));
      }
      if (to instanceof PDFDict) to = look(to.get(N('D')));
      return to instanceof PDFArray && to.size() ? to : null;
    }
    return { N, look, dictOf, listOf, textOf, pagesNow, pairs, placeOf };
  }

  // Takes out what nothing in the file uses. gone: the refs of what goes even if something points at it.
  function sweep(lib, doc, gone = new Set()) {
    const { PDFArray, PDFDict, PDFNull, PDFRef, PDFStream } = lib, { context } = doc;
    // From what the file starts with to all that's used, dropping what still points at what went.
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
  // The same for a document about to be saved. pdf-lib writes fonts and pictures that were added only
  // then, so they come first, or what they need would go too.
  async function dropUnused(lib, doc, gone = new Set()) {
    if (gone.size) pruneForm(lib, doc, gone);
    await doc.flush();
    sweep(lib, doc, gone);
  }

  // Takes what's gone out of the form: a field goes with the last of its boxes, and with it what was filled in.
  function pruneForm(lib, doc, gone) {
    const { N, dictOf, listOf } = around(lib, doc), { context, catalog } = doc;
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
    if (!form) return;
    pruneFields(form, 'Fields', new Set());
    if (form.has(N('CO'))) form.set(N('CO'), context.obj(listOf(form.get(N('CO'))).filter((f) => !gone.has(f))));
    form.delete(N('XFA'));  // a second copy of the whole form, filled in, which only a few readers use
  }

  // Takes the notes, links and form fields that reach into spots off a page. index: the page, from 0. spots: each the
  // four corners of an area, in the PDF's points. gone: the refs of what goes, for dropUnused.
  function eraseNotes(lib, doc, index, spots, gone) {
    const { N, look, dictOf, listOf } = around(lib, doc), { node } = doc.getPage(index);
    const boxOf = (xs, ys) => [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const areas = spots.map((s) => boxOf(s.map((p) => p[0]), s.map((p) => p[1])));
    const list = listOf(node.get(N('Annots'))), went = new Set();
    const goes = (a) => {
      const r = listOf(a?.get(N('Rect'))).map((v) => look(v)?.asNumber?.() ?? 0);
      const [x1, y1, x2, y2] = boxOf([r[0], r[2]], [r[1], r[3]]);
      // Only touching its edge isn't covering it.
      return r.length === 4 && areas.some((b) => Math.min(x2, b[2]) - Math.max(x1, b[0]) > 1 && Math.min(y2, b[3]) - Math.max(y1, b[1]) > 1);
    };
    for (const a of list) if (goes(dictOf(a))) went.add(a);
    if (!went.size) return;
    // With a note go its window and the answers to it.
    for (let size = 0; size !== went.size;) {
      size = went.size;
      for (const a of list) if (went.has(dictOf(a)?.get(N('IRT'))) || went.has(dictOf(a)?.get(N('Parent')))) went.add(a);
      for (const a of [...went]) { const popup = dictOf(a)?.get(N('Popup')); if (popup) went.add(popup); }
    }
    for (const a of went) gone.add(a);
    node.set(N('Annots'), doc.context.obj(list.filter((a) => !went.has(a))));
  }

  // doc: a PDFDocument, which is changed. order: the pages to keep, counted from 0, as they should
  // come. turns: how far to turn each page, in degrees.
  function arrangePages(lib, doc, order, turns = []) {
    const { PDFArray, PDFDict, PDFNumber, PDFRef } = lib;
    const { context, catalog } = doc;
    const { N, look, dictOf, listOf, pagesNow, pairs, placeOf } = around(lib, doc);

    if (!order.length) throw new Error('a PDF needs at least one page.');
    const pages = pagesNow();
    const stays = new Set(order.map((i) => pages[i].ref));
    const out = pages.filter((p) => !stays.has(p.ref));

    const gone = new Set(out.map((p) => p.ref));  // the refs of what goes
    const annotsOf = (p) => listOf(p.node.get(N('Annots'))).filter((a) => a instanceof PDFRef);
    const shared = new Set(order.flatMap((i) => annotsOf(pages[i])));
    for (const p of out) for (const a of annotsOf(p)) if (!shared.has(a)) gone.add(a);

    // ---------- bookmarks ----------

    const pageAt = (dest) => placeOf(dest)?.get(0);
    // An action's place, if it's in this file: one in another can go by the same name.
    const goesTo = (action) => (look(action?.get(N('S'))) === N('GoTo') ? action.get(N('D')) : undefined);
    const leadsTo = (item) => pageAt(item.get(N('Dest')) || goesTo(dictOf(item.get(N('A')))));
    const leadsOut = (item) => item.has(N('A')) && !goesTo(dictOf(item.get(N('A'))));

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
        if (item.has(N('First')) || !(dead || (had && !leadsTo(item) && !leadsOut(item)))) {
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
    if (outline && out.length) {
      pruneOutline(outline, new Set());
      if (!outline.has(N('First'))) catalog.delete(N('Outlines'));
    }
    const opens = look(catalog.get(N('OpenAction')));
    const opensAt = opens && pageAt(opens instanceof PDFDict ? goesTo(opens) : opens);
    // One that opened at its first page still does, whichever that is now.
    if (gone.has(opensAt) || (opensAt === pages[0].ref && order[0] !== 0)) catalog.delete(N('OpenAction'));

    // ---------- names of places ----------

    // Links and bookmarks can lead to a place by its name, which is often its heading.
    if (out.length) {
      const dead = (dest) => gone.has(pageAt(dest));
      for (const i of order) {
        for (const a of listOf(pages[i].node.get(N('Annots'))).map(dictOf)) {
          const action = dictOf(a?.get(N('A')));
          if (a?.has(N('Dest')) && dead(a.get(N('Dest')))) a.delete(N('Dest'));
          if (dead(goesTo(action))) a.delete(N('A'));
        }
      }
      const names = dictOf(catalog.get(N('Names'))), all = pairs(names?.get(N('Dests')), 'Names');
      const left = all.filter(([, dest]) => !dead(dest));
      if (left.length < all.length) names.set(N('Dests'), context.obj({ Names: left.flat() }));
      const older = dictOf(catalog.get(N('Dests')));
      for (const [name, dest] of older?.entries() || []) if (dead(dest)) older.delete(name);
    }

    // ---------- form fields ----------

    if (out.length) pruneForm(lib, doc, gone);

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
      const some = list.length ? left.length > 0 : !gone.has(page);
      tagged.set(tag, some);
      return some;
    }
    const tags = dictOf(catalog.get(N('StructTreeRoot')));
    if (tags && out.length) pruneTags(tags);

    // ---------- page numbers ----------

    // Page numbers of the PDF's own, such as i, ii, 1, 2: each page keeps the one it had.
    if (catalog.has(N('PageLabels'))) {
      const runs = pairs(catalog.get(N('PageLabels')), 'Nums').filter(([at]) => at instanceof PDFNumber).map(([at, run]) => ({ at: at.asNumber(), run: dictOf(run) })).sort((a, b) => a.at - b.at);
      const nums = [];
      let last = null;
      order.forEach((i, at) => {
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

    // Pages can take their size, turn and fonts from the branch of the page tree they're on. Each
    // gets its own first, and then they all go on the root, in their order.
    const root = catalog.get(N('Pages'));
    for (const i of new Set(order)) {
      const { node } = pages[i];
      for (const key of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) {
        const value = node.getInheritableAttribute(N(key));
        if (value) node.set(N(key), value);
      }
      if (turns[i]) {
        const turned = (look(node.get(N('Rotate')))?.asNumber?.() || 0) + turns[i];
        node.set(N('Rotate'), PDFNumber.of(((turned % 360) + 360) % 360));
      }
      node.set(N('Parent'), root);
    }
    look(root).set(N('Kids'), context.obj(order.map((i) => pages[i].ref)));
    look(root).set(N('Count'), PDFNumber.of(order.length));

    sweep(lib, doc, gone);
  }

  // Adds pages of another PDF after those of doc, with the links between them, their form fields and
  // their layers. other: a PDFDocument, which is changed. which: its pages to add, counted from 0.
  function appendPages(lib, doc, other, which) {
    const { PDFHexString, PDFNumber, PDFRef } = lib;
    const { context, catalog } = doc;
    const from = around(lib, other), to = around(lib, doc), { N } = to;

    // Links by name find nothing here, where nobody knows the name, so they get the place itself.
    const theirs = from.pagesNow();
    for (const i of which) {
      for (const a of from.listOf(theirs[i].node.get(N('Annots'))).map(from.dictOf)) {
        const action = a && from.dictOf(a.get(N('A')));
        for (const [dict, key] of [[a, 'Dest'], [action?.get(N('S')) === N('GoTo') ? action : null, 'D']]) {
          const place = dict?.has(N(key)) && from.placeOf(dict.get(N(key)));
          if (place) dict.set(N(key), place);
        }
      }
    }

    // Only these pages stay in the other PDF. What's copied takes along all it leads to, which would
    // else be more of it: a form field has its boxes on other pages, and those have their pages.
    arrangePages(lib, other, which);
    const copier = lib.PDFObjectCopier.for(other.context, context);
    const refs = from.pagesNow().map((p) => copier.copy(p.ref));

    const root = catalog.get(N('Pages')), tree = to.dictOf(root), kids = to.look(tree.get(N('Kids')));
    tree.set(N('Count'), PDFNumber.of(to.pagesNow().length + refs.length));
    const boxes = [];  // of form fields
    for (const ref of refs) {
      const page = to.dictOf(ref);
      page.set(N('Parent'), root);
      kids.push(ref);
      // Numbers for their tags, which stay behind. Here they'd be those of other pages.
      page.delete(N('StructParents'));
      for (const a of to.listOf(page.get(N('Annots')))) {
        const dict = to.dictOf(a);
        dict?.delete(N('StructParent'));
        if (dict?.get(N('Subtype')) === N('Widget') && a instanceof PDFRef) boxes.push(a);
      }
    }

    const form = from.dictOf(other.catalog.get(N('AcroForm')));
    if (form && boxes.length) joinForms();
    function joinForms() {
      const fields = new Set(boxes.map((ref) => {
        const seen = new Set();
        for (let up; (up = to.dictOf(ref).get(N('Parent'))) instanceof PDFRef && to.dictOf(up) && !seen.has(up); ref = up) seen.add(up);
        return ref;
      }));
      let ours = to.dictOf(catalog.get(N('AcroForm')));
      if (!ours) catalog.set(N('AcroForm'), context.register((ours = context.obj({}))));
      const list = to.listOf(ours.get(N('Fields')));
      const nameOf = (ref) => to.textOf(to.dictOf(ref)?.get(N('T'))) || '';
      const names = new Set(list.map(nameOf));
      for (const ref of fields) {
        // Two fields with one name are one field: filling in either would change both.
        const name = nameOf(ref), field = to.dictOf(ref);
        let own = name;
        for (let n = 2; names.has(own); n++) own = `${name} (${n})`;
        names.add(own);
        if (own !== name) field.set(N('T'), PDFHexString.fromText(own));
        for (const key of ['DA', 'Q']) if (!field.has(N(key)) && form.has(N(key))) field.set(N(key), copier.copy(form.get(N(key))));
        list.push(ref);
      }
      ours.set(N('Fields'), context.obj(list));
      // The fonts that fields are filled in with.
      const fonts = to.dictOf(form.has(N('DR')) && copier.copy(form.get(N('DR'))));
      if (fonts && !ours.has(N('DR'))) ours.set(N('DR'), fonts);
      else for (const [kind, set] of fonts?.entries() || []) {
        const had = to.dictOf(to.dictOf(ours.get(N('DR'))).get(kind));
        if (!had) to.dictOf(ours.get(N('DR'))).set(kind, set);
        else for (const [key, value] of to.dictOf(set)?.entries() || []) if (!had.has(key)) had.set(key, value);
      }
      if (String(from.look(form.get(N('NeedAppearances')))) === 'true') ours.set(N('NeedAppearances'), context.obj(true));
      ours.delete(N('XFA'));  // it says nothing of the new fields
    }

    // Layers, or ones that are hidden there would show here.
    const layers = to.dictOf(other.catalog.has(N('OCProperties')) && copier.copy(other.catalog.get(N('OCProperties'))));
    const had = to.dictOf(catalog.get(N('OCProperties')));
    if (layers && !had) catalog.set(N('OCProperties'), layers);
    else if (layers) {
      const add = (dict, key, more) => { if (more.length) dict.set(N(key), context.obj([...to.listOf(dict.get(N(key))), ...more])); };
      const theirs = to.listOf(layers.get(N('OCGs'))), b = to.dictOf(layers.get(N('D')));
      let a = to.dictOf(had.get(N('D')));
      if (!a) had.set(N('D'), (a = context.obj({})));
      add(had, 'OCGs', theirs);
      for (const key of ['Order', 'AS', 'RBGroups', 'Locked']) add(a, key, to.listOf(b?.get(N(key))));
      // Each is listed as shown or hidden, as what holds for the rest can differ between the two.
      const [on, off] = ['ON', 'OFF'].map((key) => new Set(to.listOf(b?.get(N(key)))));
      const rest = to.look(b?.get(N('BaseState'))) !== N('OFF');
      const shows = (layer) => !off.has(layer) && (rest || on.has(layer));
      add(a, 'ON', theirs.filter(shows));
      add(a, 'OFF', theirs.filter((layer) => !shows(layer)));
    }
  }

  // One PDF out of pages of several. files: their bytes; the first is the one the others are added to.
  // pages: { file, at, turn } for each page, as they should come, all counted from 0. attachments: whether
  // the files attached to the first PDF as a whole come along.
  async function buildPdf(lib, files, pages, { attachments = true } = {}) {
    const load = (bytes) => lib.PDFDocument.load(bytes, { updateMetadata: false });
    const doc = await load(files[0]);
    const { N, dictOf, pagesNow } = around(lib, doc);
    if (!attachments) {
      dictOf(doc.catalog.get(N('Names')))?.delete(N('EmbeddedFiles'));
      for (const key of ['AF', 'Collection']) doc.catalog.delete(N(key));
    }
    let end = pagesNow().length;
    const place = new Map();  // of an added page: where it is in doc
    for (let file = 1; file < files.length; file++) {
      const which = pages.filter((p) => p.file === file).map((p) => p.at).sort((a, b) => a - b);
      if (!which.length) continue;
      appendPages(lib, doc, await load(files[file]), which);
      for (const at of which) place.set(`${file} ${at}`, end++);
    }
    const order = pages.map((p) => (p.file ? place.get(`${p.file} ${p.at}`) : p.at)), turns = [];
    order.forEach((i, n) => (turns[i] = pages[n].turn));
    arrangePages(lib, doc, order, turns);
    return doc;
  }
  return { arrangePages, buildPdf, dropUnused, eraseNotes };
})();
if (typeof module === 'object') module.exports = PdfPages;
