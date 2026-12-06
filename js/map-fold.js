/* ── North Star — dots the build hid are no dots on any view (T10939, map review 4 B-1) ──
 * The build (loop/dot-name-guard.mjs markHidden, run by build-map) marks a RETIRED dot (archived / merged) whose label is words
 * `hide: 'words'`. Its record stays (her line is kept, her-words-guard: merge, never delete), but no view draws it: not the home map with
 * Hide done off, not a parent she opens, not search, not the public map. map.aliases sends its id to the dot it went into.
 *
 * nsFoldHidden(map) -> a copy of the map without hidden dots: a hidden sub-project's sub-projects hang under its nearest shown parent,
 * its shown leaves move to that parent too (nothing live is ever dropped). Pure; used by map.js on every map it takes in, and by tests.
 * Any future reason to hide a dot sets the same field; every view picks it up here.
 *
 * nsShortLabel(label) -> the SHORT name the map draws for a dot (T5372; moved here from map.js by T11008, map review 5 B-2): the last
 * part of a folder path, task / run codes dropped, cut at a word near 30 letters with an ellipsis; a long name of the form
 * "HEAD · MORE" draws its head (review 5 m5: "FASHION JEWELRY · TANYA…" read like a worker caption). The full label shows on hover or
 * the first tap. ONE copy: map.js draws it, loop/dot-name-guard.mjs judges it, so what she sees is what was judged.
 */
(function (root) {
  function nsFoldHidden(map) {
    if (!map || !Array.isArray(map.projects)) return map;
    const P = map.projects;
    const H = new Set(P.filter(p => p && p.hide).map(p => p.id));
    const leafHidden = P.some(p => (p.children || []).some(c => c && c.hide));
    if (!H.size && !leafHidden) return map;
    const byId = {}; P.forEach(p => { byId[p.id] = p; });
    // the nearest shown dot at or above id (null: none -- the dot becomes top-level)
    const shownUp = id => { let q = byId[id], d = 0; while (q && H.has(q.id) && d++ < 32) q = byId[q.parent]; return q && !H.has(q.id) ? q.id : null; };
    const moved = {};
    for (const p of P) if (H.has(p.id)) { const up = shownUp(p.parent); const keep = (p.children || []).filter(c => !c.hide); if (up && keep.length) (moved[up] = moved[up] || []).push(...keep); }
    const out = [];
    for (const p of P) {
      if (H.has(p.id)) continue;
      const q = Object.assign({}, p);
      if (q.parent && H.has(q.parent)) { const up = shownUp(q.parent); if (up) q.parent = up; else delete q.parent; }
      const kids = (p.children || []).filter(c => !c.hide);
      if (kids.length !== (p.children || []).length || moved[p.id]) q.children = kids.concat(moved[p.id] || []);
      out.push(q);
    }
    return Object.assign({}, map, { projects: out });
  }
  root.nsFoldHidden = nsFoldHidden;
  // T5372 (her 10:48 am 11/11 screenshot: a folder path ran across the graph): every map draws a SHORT human name
  const LABEL_MAX = 30;
  const RUN_CODE = /(^|\s)(?:[TRVQH]\d{3,6}|P\d{1,2}|[A-Z])(?=\s|$)/g;
  function nsShortLabel(s) {
    s = String(s || '').trim(); if (!s) return s;
    let t = s;
    // a folder path has 2+ slashes that are not a date (11/9, 10/25/2026) or a spaced "A / B"
    const parts = s.replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, '$1\u2215$2' + '$3').replace(/\s\/\s/g, ' \u2215 ').split('/').map(x => x.trim().replace(/\u2215/g, '/')).filter(Boolean);
    if (parts.length >= 3) {
      const step = (/^(\d+(?:\.\d+)?)\s/.exec(s) || [])[1];
      // the nearest path part that still says something once its number and task / run codes are dropped
      const said = x => x.replace(/^\d+[\s.)-]*/, '').replace(RUN_CODE, ' ').replace(/\s+/g, ' ').trim();
      let last = '';
      for (let i = parts.length - 1; i >= 0 && !last; i--) { const c = said(parts[i]); if (c && !/^\d*$/.test(c) && !/^(BEFORE|AFTER|RUNS?|TRIES|TRY|OUT|OUTPUTS?)$/i.test(c)) last = c; }
      t = (step != null ? step + ' ' : '') + (last || parts[parts.length - 1]);
    }
    // T11008 (m5): a long "HEAD · MORE" name draws its head whole, never "HEAD · MO…"
    if (t.length > LABEL_MAX) { const head = t.split(/\s+·\s+/)[0].trim(); if (head !== t && head.length >= 3 && head.length <= LABEL_MAX) return head; }
    if (t.length > LABEL_MAX) { const cut = t.slice(0, LABEL_MAX + 1); const sp = cut.lastIndexOf(' '); t = (sp > 12 ? cut.slice(0, sp) : t.slice(0, LABEL_MAX)).replace(/[\s,:;+·/-]+$/, '') + '\u2026'; }
    return t;
  }
  root.nsShortLabel = nsShortLabel;
})(typeof window !== 'undefined' ? window : globalThis);
