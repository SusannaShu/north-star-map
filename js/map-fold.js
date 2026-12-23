(function(root) {
    function nsFoldHidden(map) {
        if (!map || !Array.isArray(map.projects)) return map;
        const P = map.projects;
        const H = new Set(P.filter(p => p && p.hide).map(p => p.id));
        const leafHidden = P.some(p => (p.children || []).some(c => c && c.hide));
        if (!H.size && !leafHidden) return map;
        const byId = {};
        P.forEach(p => {
            byId[p.id] = p;
        });
        const shownUp = id => {
            let q = byId[id], d = 0;
            while (q && H.has(q.id) && d++ < 32) q = byId[q.parent];
            return q && !H.has(q.id) ? q.id : null;
        };
        const moved = {};
        for (const p of P) if (H.has(p.id)) {
            const up = shownUp(p.parent);
            const keep = (p.children || []).filter(c => !c.hide);
            if (up && keep.length) (moved[up] = moved[up] || []).push(...keep);
        }
        const out = [];
        for (const p of P) {
            if (H.has(p.id)) continue;
            const q = Object.assign({}, p);
            if (q.parent && H.has(q.parent)) {
                const up = shownUp(q.parent);
                if (up) q.parent = up; else delete q.parent;
            }
            const kids = (p.children || []).filter(c => !c.hide);
            if (kids.length !== (p.children || []).length || moved[p.id]) q.children = kids.concat(moved[p.id] || []);
            out.push(q);
        }
        return Object.assign({}, map, {
            projects: out
        });
    }
    root.nsFoldHidden = nsFoldHidden;
    const LABEL_MAX = 30;
    const RUN_CODE = /(^|\s)(?:[TRVQH]\d{3,6}|P\d{1,2}|[A-Z])(?=\s|$)/g;
    function nsShortLabel(s) {
        s = String(s || "").trim();
        if (!s) return s;
        let t = s;
        const parts = s.replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, "$1∕$2" + "$3").replace(/\s\/\s/g, " ∕ ").split("/").map(x => x.trim().replace(/\u2215/g, "/")).filter(Boolean);
        if (parts.length >= 3) {
            const step = (/^(\d+(?:\.\d+)?)\s/.exec(s) || [])[1];
            const said = x => x.replace(/^\d+[\s.)-]*/, "").replace(RUN_CODE, " ").replace(/\s+/g, " ").trim();
            let last = "";
            for (let i = parts.length - 1; i >= 0 && !last; i--) {
                const c = said(parts[i]);
                if (c && !/^\d*$/.test(c) && !/^(BEFORE|AFTER|RUNS?|TRIES|TRY|OUT|OUTPUTS?)$/i.test(c)) last = c;
            }
            t = (step != null ? step + " " : "") + (last || parts[parts.length - 1]);
        }
        if (t.length > LABEL_MAX) {
            const head = t.split(/\s+·\s+/)[0].trim();
            if (head !== t && head.length >= 3 && head.length <= LABEL_MAX) return head;
        }
        if (t.length > LABEL_MAX) {
            const cut = t.slice(0, LABEL_MAX + 1);
            const sp = cut.lastIndexOf(" ");
            t = (sp > 12 ? cut.slice(0, sp) : t.slice(0, LABEL_MAX)).replace(/[\s,:;+·/-]+$/, "") + "…";
        }
        return t;
    }
    root.nsShortLabel = nsShortLabel;
})(typeof window !== "undefined" ? window : globalThis);
