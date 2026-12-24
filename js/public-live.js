(function() {
    const FEED = "https://strapi-backend-production-4eb8.up.railway.app/north-star/public/activity";
    const ID = /^[a-z0-9][a-z0-9-]{0,47}$/, NOT_A_PROJECT = "private-work";
    let feed = null, feedAt = 0, hist = null;
    async function activity() {
        if (Date.now() - feedAt < 6e4) return feed;
        feedAt = Date.now();
        try {
            const r = await fetch(FEED + "?m=" + Math.floor(Date.now() / 6e4), {
                cache: "no-store"
            });
            if (!r.ok) throw new Error(r.status);
            const j = await r.json();
            feed = {
                at: j.at || null,
                active: (Array.isArray(j.active) ? j.active : []).filter(x => typeof x === "string" && ID.test(x))
            };
        } catch {}
        return feed;
    }
    async function days() {
        if (hist) return hist;
        try {
            const r = await fetch("history.json", {
                cache: "no-store"
            });
            if (r.ok) hist = (await r.json()).days || {};
        } catch {}
        return hist || {};
    }
    const dayOf = t => new Date(t).toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });
    window.nsLive = async function(map) {
        const [a, H] = await Promise.all([ activity(), days() ]), P = map.projects || [], up = {}, label = {};
        for (const p of P) {
            up[p.id] = p.parent || null;
            label[p.id] = p.label;
        }
        for (const p of P) for (const c of p.children || []) if (!(c.id in up)) up[c.id] = p.id;
        const top = id => {
            if (!(id in up)) return null;
            let q = id, n = 0;
            while (up[q] && up[q] in up && n++ < 16) q = up[q];
            return q === NOT_A_PROJECT ? null : q;
        };
        const projects = ids => {
            const n = {};
            for (const id of ids || []) {
                const t = top(id);
                if (t) n[t] = (n[t] || 0) + 1;
            }
            return Object.keys(n).sort((x, y) => n[y] - n[x] || (label[x] < label[y] ? -1 : 1));
        };
        const age = a && a.at ? Date.now() - Date.parse(a.at) : Infinity, sent = a ? projects(a.active) : [], now = a && a.at && Date.now() - Date.parse(a.at) < 6e5 ? sent : [], at = {};
        for (const id of now) at[id] = 1;
        const set = n => {
            if (at[n.id]) n.status = "working"; else if (n.status === "working") n.status = "idle";
        };
        for (const p of P) {
            set(p);
            (p.children || []).forEach(set);
        }
        let last = null;
        const d = Object.keys(H).filter(k => projects(H[k]).length).sort().pop();
        if (d) last = {
            day: d,
            ids: projects(H[d])
        };
        if (sent.length && age < Infinity && (!last || dayOf(a.at) > last.day)) last = {
            day: dayOf(a.at),
            ids: sent
        };
        const moved = {};
        for (const k of Object.keys(H).sort()) for (const id of projects(H[k])) moved[id] = k;
        for (const id of sent) if (!moved[id] || dayOf(a.at) > moved[id]) moved[id] = dayOf(a.at);
        const back = n => dayOf(Date.now() - n * 864e5), recent = Object.keys(H).some(k => k >= back(1)) ? [ ...new Set([ ...Object.keys(H).filter(k => k >= back(2)).flatMap(k => H[k]), ...sent ]) ] : null;
        map.activity = {
            moved: moved,
            recent: recent,
            live: a && a.at && age < 6e5 ? "ok" : "off",
            working: now.length,
            queued: 0,
            waiting: 0,
            asleep: 0,
            workers: [],
            fleet: null,
            paused: null,
            her: {},
            at: at,
            labels: now.map(id => label[id]),
            last: last
        };
        return map;
    };
})();

(function() {
    if (window.parent === window) return;
    const post = (stage, pct) => {
        try {
            window.parent.postMessage({
                type: "ns-map-progress",
                stage: stage,
                pct: pct
            }, "*");
        } catch {}
    };
    post("boot", .45);
    const live = window.nsLive;
    if (live) window.nsLive = async function(map) {
        post("data", .8);
        return live(map);
    };
    const done = () => {
        const t = document.getElementById("ticker");
        return t && !/loading map/.test(t.textContent);
    };
    const watch = () => {
        if (done()) return post("drawn", 1);
        const t = document.getElementById("ticker");
        if (!t) return setTimeout(watch, 100);
        const mo = new MutationObserver(() => {
            if (done()) {
                mo.disconnect();
                post("drawn", 1);
            }
        });
        mo.observe(t, {
            childList: true,
            characterData: true,
            subtree: true
        });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
})();
