(function() {
    const URL = "https://susannas-mac-mini.tailc633d2.ts.net:8443/activity";
    const MIRROR = "https://strapi-backend-production-4eb8.up.railway.app/north-star/public/activity";
    const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? `http://${location.hostname}:4432/activity` : null;
    const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
    const n99 = v => Number.isInteger(v) && v >= 0 && v < 100 ? v : null;
    const TITLES = [ "Building a feature", "Fixing a bug", "Research", "Planning", "Design", "Writing", "Admin", "Maintenance", "Testing", "Routine check", "Working on a task" ];
    const STATUSES = [ "working", "waiting", "queued" ];
    const MAC = /^(Home Mac|Laptop|Mac [2-9])$/, TYPES = [ "iphone", "ipad", "phone", "glasses", "pendant", "ring", "device", "laptop", "mac-mini" ];
    const DSTATES = [ "in use", "worn", "on", "idle", "locked", "off", "away", "not connected", "no live signal yet", "unknown" ];
    const fleetClean = f => !f || typeof f !== "object" ? null : {
        machines: (Array.isArray(f.machines) ? f.machines : []).filter(m => m && MAC.test(m.label)).slice(0, 9).map(m => ({
            label: m.label,
            agents: n99(m.agents) || 0,
            up: m.up === true ? true : m.up === false ? false : null
        })),
        devices: (Array.isArray(f.devices) ? f.devices : []).filter(d => d && TYPES.includes(d.type) && DSTATES.includes(d.state)).slice(0, 12).map(d => ({
            type: d.type,
            state: d.state,
            inUse: d.inUse === true
        }))
    };
    let last = null, lastAt = 0;
    async function activity() {
        if (Date.now() - lastAt < 6e4) return last;
        lastAt = Date.now();
        const m = "?m=" + Math.floor(Date.now() / 6e4);
        const read = async u => {
            const r = await fetch(u + m, {
                cache: "no-store"
            });
            if (!r.ok) throw new Error(r.status);
            return r.json();
        };
        try {
            const j = await (LOCAL ? read(LOCAL).catch(() => read(URL)) : read(URL)).catch(() => read(MIRROR));
            {
                last = {
                    at: j.at || null,
                    active: (j.active || []).filter(x => ID.test(x)),
                    her: (Array.isArray(j.her) ? j.her : []).filter(x => typeof x === "string" && ID.test(x)).slice(0, 3),
                    planned: (j.planned || []).filter(x => ID.test(x)),
                    count: n99(j.count),
                    queued: n99(j.queued),
                    waiting: n99(j.waiting),
                    asleep: n99(j.asleep),
                    labels: (Array.isArray(j.labels) ? j.labels : []).filter(x => typeof x === "string" && /^[A-Za-z0-9 &+]{1,32}$/.test(x)).slice(0, 8),
                    workers: (Array.isArray(j.workers) ? j.workers : []).filter(w => w && TITLES.includes(w.title) && STATUSES.includes(w.status) && typeof w.area === "string" && /^[A-Za-z0-9 &+]{1,32}$/.test(w.area)).slice(0, 30).map(w => ({
                        title: w.title,
                        area: w.area,
                        status: w.status
                    })),
                    paused: j.paused && typeof j.paused === "object" ? {
                        until: typeof j.paused.until === "string" && /^[A-Za-z0-9 :]{1,32}$/.test(j.paused.until) ? j.paused.until : null
                    } : null,
                    fleet: fleetClean(j.fleet)
                };
            }
        } catch {}
        return last;
    }
    window.nsLive = async function(map) {
        const a = await activity() || {
            at: null,
            active: [],
            planned: []
        };
        const fresh = a.at && Date.now() - Date.parse(a.at) < 6e5;
        const on = new Set(fresh ? a.active : []), plan = new Set(a.planned), at = {}, her = {};
        const ids = new Set;
        for (const p of map.projects || []) {
            ids.add(p.id);
            (p.children || []).forEach(c => ids.add(c.id));
        }
        for (const id of fresh ? a.her || [] : []) if (ids.has(id)) her[id] = 1;
        const set = n => {
            if (on.has(n.id)) {
                n.status = "working";
                at[n.id] = 1;
            } else if (n.status === "working") n.status = "idle"; else if (plan.has(n.id) && !n.stage && n.status === "idle") n.status = "planned";
        };
        for (const p of map.projects || []) {
            set(p);
            (p.children || []).forEach(set);
        }
        const n = Object.keys(at).length;
        map.activity = {
            working: fresh && a.count != null ? Math.max(a.count, n) : n,
            queued: fresh ? a.queued || 0 : 0,
            waiting: fresh ? (a.waiting ?? a.asleep) || 0 : 0,
            asleep: fresh ? a.asleep || 0 : 0,
            workers: fresh ? a.workers : [],
            fleet: fresh ? a.fleet || null : null,
            labels: fresh ? a.labels || [] : [],
            paused: fresh ? a.paused || null : null,
            at: at,
            her: her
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
