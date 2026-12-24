const CLOUD = location.pathname.startsWith("/north-star/ui");

const MAC_ONLY = /^\/api\/(resume|skill|file|rebuild|intent|review|people)/;

let loginP = null;

function nsLogin(msg) {
    return loginP ||= new Promise(done => {
        const ov = document.createElement("div");
        ov.className = "overlay open";
        ov.style.zIndex = 60;
        ov.innerHTML = `<form class="modal" style="padding:24px;gap:12px;display:flex;flex-direction:column;width:min(380px,100%)">\n      <h2 style="font-family:var(--font-heading);font-size:24px">NORTH STAR</h2>\n      <div class="hint" id="lgMsg">${msg || "log in with your SHEYOU account"}</div>\n      <input class="lg" name="email" type="email" autocomplete="username" placeholder="email" required>\n      <input class="lg" name="password" type="password" autocomplete="current-password" placeholder="password" required>\n      <button class="topbtn primary" style="padding:12px">Log in</button></form>`;
        ov.querySelectorAll(".lg").forEach(i => Object.assign(i.style, {
            padding: "12px 14px",
            border: "1px solid var(--border)",
            borderRadius: "8px",
            fontSize: "15px",
            fontFamily: "var(--font)",
            background: "var(--bg)",
            color: "var(--text)"
        }));
        document.body.appendChild(ov);
        ov.querySelector("form").onsubmit = async e => {
            e.preventDefault();
            const f = new FormData(e.target), m = ov.querySelector("#lgMsg");
            m.textContent = "checking…";
            try {
                const r = await fetch("/north-star/login", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email: f.get("email"),
                        password: f.get("password")
                    })
                });
                const j = await r.json().catch(() => ({}));
                if (!r.ok) {
                    m.textContent = j.message || j.error || "wrong email or password";
                    return;
                }
                try {
                    localStorage.setItem("nsSecret", j.secret);
                    if (j.macHost) localStorage.setItem("nsMac", j.macHost);
                } catch {}
                ov.remove();
                loginP = null;
                done(j.secret);
            } catch {
                m.textContent = "could not reach the server";
            }
        };
    });
}

async function nsSecret(reset) {
    if (window.NS_SECRET && !reset) return window.NS_SECRET;
    let k = null;
    try {
        k = reset ? null : localStorage.getItem("nsSecret");
    } catch {}
    return k || nsLogin(reset ? "that login expired — log in again" : null);
}

window.api = async function(path, opts = {}) {
    if (!CLOUD) return fetch(path, opts);
    if (MAC_ONLY.test(path)) return new Response(JSON.stringify({
        ok: false,
        error: "only on the Mac"
    }), {
        status: 403,
        headers: {
            "Content-Type": "application/json"
        }
    });
    const go = key => fetch("/north-star" + path.replace(/^\/api/, ""), {
        ...opts,
        headers: {
            ...opts.headers || {},
            "X-North-Star-Secret": key
        }
    });
    const r = await go(await nsSecret());
    return r.status === 401 && !window.NS_SECRET ? go(await nsSecret(true)) : r;
};

window.MAC_BASE = CLOUD ? String(window.NS_TTS_BASE || "").replace(/\/+$/, "") : "";

const CO_RAW = /^https?:\/\/(?:100\.96\.162\.2|ud-mini-1[^/:]*|its-47160[^/:]*):(4403|4401)(\/[^#]*)?(#.*)?$/i;

window.coLocal = u => {
    const m = CO_RAW.exec(String(u || ""));
    return m ? (m[1] === "4403" ? "/ud" : "/co") + (m[2] || "/") + (m[3] || "") : u;
};

window.macUrl = u => {
    u = window.coLocal(u);
    return CLOUD && window.MAC_BASE && /^\/(?!\/)/.test(String(u || "")) ? window.MAC_BASE + u : u;
};

const macKnown = CLOUD && !window.MAC_BASE ? api("/api/status").then(r => r.json()).then(j => {
    const d = j && j.voice && j.voice.direct;
    if (d) window.MAC_BASE = String(d).replace(/\/+$/, "");
}).catch(() => {}) : Promise.resolve();

const QS = new URLSearchParams(location.search);

const PUBLIC = true, _qsPublic = QS.get("public") === "1", EMBED = QS.get("embed") === "1", PREVIEW = QS.get("preview") === "1";

const MINI = QS.get("mini") === "1";

const SUB = MINI && QS.get("sub") === "1", SUB_OWNER = SUB ? QS.get("owner") : null;

const WALL = QS.get("wall") === "1";

const BARE = QS.get("bare") === "1";

if (WALL) document.documentElement.classList.add("wall");

window.NS_PUBLIC = PUBLIC;

const STAGES_DEFAULT = true;

const STAGES = !PUBLIC && !EMBED && !BARE && !WALL && QS.get("still") !== "1" && QS.get("screensaver") !== "1" && (QS.has("stages") ? QS.get("stages") === "1" : STAGES_DEFAULT);

let STG = null;

const loadStages = () => STAGES && !STG ? new Promise(ok => {
    const s = document.createElement("script");
    s.src = "js/map-stages.js";
    s.onload = () => {
        STG = saver ? null : window.nsStages || null;
        ok();
    };
    s.onerror = ok;
    document.head.appendChild(s);
}) : null;

const foldHidden = d => d && window.nsFoldHidden ? window.nsFoldHidden(d) : d;

async function fetchMapData() {
    if (!PUBLIC) {
        const r = await api("/api/map", {
            cache: "no-store"
        });
        return r.ok ? r.json() : null;
    }
    try {
        const r = await fetch("map.public.json", {
            cache: "no-store"
        });
        if (r.ok) {
            const j = await r.json();
            if (j && j.public) return window.nsLive ? await window.nsLive(j) : j;
        }
    } catch {}
    return null;
    const r = await api("/api/map", {
        cache: "no-store"
    });
    if (!r.ok) return null;
    let workers = [];
    try {
        const h = await api("/api/health", {
            cache: "no-store"
        });
        if (h.ok) workers = (await h.json()).workers || [];
    } catch {}
    return window.nsPublicView(await r.json(), {
        workers: workers
    });
}

const PUBLIC_LINE = "a map of the work";

let HERE = null;

async function fetchHere() {
    if (PUBLIC) return null;
    try {
        const r = await api("/api/location", {
            cache: "no-store"
        });
        if (r.ok) {
            const l = await r.json();
            const at = Date.parse(l && l.at || "") || 0;
            HERE = l && l.lat != null ? {
                at: l.at,
                place: l.place || null,
                lat: l.lat,
                lon: l.lon,
                fresh: Date.now() - at < 12 * 36e5,
                history: (l.history || []).slice(-40)
            } : null;
        }
    } catch {}
    if (DATA) DATA.location = HERE;
    return HERE;
}

const FALLBACK = {
    hub: {
        id: "north-star",
        label: "NORTH STAR",
        why: "What I care about and what I'm building.",
        yesterday: [ "(offline — start server.js for live data)" ],
        today: []
    },
    projects: [],
    health: {},
    ticker: [ "<b>north-star</b> · offline — run: node server.js" ],
    sync: []
};

let DATA = FALLBACK;

let nodes = [], links = [], byId = {}, DETAILS = {};

const SZ = {
    hub: 30,
    project: 20,
    sub: 16,
    owned: 11,
    child: 7,
    minor: 8
};

const FONT = {
    hub: [ 900, 16, "Archivo Black" ],
    project: [ 900, 14, "Archivo Black" ],
    sub: [ 900, 12.5, "Archivo Black" ],
    owned: [ 900, 11, "Archivo Black" ],
    child: [ 500, 11.5, "Inter" ]
};

const fontKey = n => n.type === "hub" ? "hub" : n.type === "project" ? n.sub ? "sub" : "project" : n.owned ? "owned" : "child";

const fontPx = n => FONT[fontKey(n)][1] * (STILL ? 1.3 : isMobile() ? 1.22 : 1);

const fontOf = n => {
    const f = FONT[fontKey(n)];
    return `${n.stage === "plan" && !STG ? "italic " : ""}${f[0]} ${fontPx(n)}px ${f[2]}, sans-serif`;
};

const SECTORS = [ "mittens", "unique-designs", "portfolio", "fashion", "path", "marketing", "outreach", "job", "northstar", "life-inputs", "susu-map", "devhub" ];

const MINOR_KINDS = new Set([ "routine", "channel", "ptype", "convo" ]);

const DONE_FOLD_MS = 7 * 864e5;

const DONE_C = "#8C8C8C";

let RS = 1;

const RING = d => d <= 0 ? 0 : RS * (190 + (d - 1) * 120);

const MINOR_W = .5, MINOR_STAGGER = 44;

const CHAIN_DR = 26;

const stepNoOf = c => c.order != null && isFinite(+c.order) ? +c.order : (/^\s*(\d+(?:\.\d+)?)[\s.)]/.exec(c.label || "") || [])[1] != null ? +/^\s*(\d+(?:\.\d+)?)/.exec(c.label)[1] : null;

const futureOf = c => !!c.future || /\(FUTURE PLAN\)/i.test(c.label || "");

const chainOf = n => n.layout !== "chain" ? [] : [ ...n.kids || [], ...n.subs || [], ...n.top || [] ].filter(q => q.stepNo != null).sort((a, b) => a.future - b.future || a.stepNo - b.stepNo);

let TREE_TOP = [], EX = 1, EY = 1, fitK = 1;

const isOverlay = n => n.type === "intent" || n.type === "agent";

const vaOf = n => BORN && isOverlay(n) ? 0 : n.va == null ? 1 : n.va;

let ROOT = null, LEAF = null, PENDING_LEAF = null, PENDING_RING = null, HUBKIDS = [];

let LEAFMAP = false;

let FULL = {
    hub: "north-star",
    e: {}
};

let ALL_UP = {};

let STATE_LIVE = null;

const OPEN_WANT = QS.get("open");

let BIG = false, BIG_WANT = QS.get("big") === "1" && OPEN_WANT ? OPEN_WANT : null;

function indexFull(data) {
    const e = {}, hub = data.hub || {}, P = data.projects || [], ids = new Set(P.map(p => p.id));
    e[hub.id] = {
        id: hub.id,
        label: hub.label,
        type: "hub",
        up: null,
        det: hub,
        hasKids: true
    };
    P.forEach(p => {
        const up = p.parent && ids.has(p.parent) && p.parent !== p.id ? p.parent : hub.id;
        e[p.id] = {
            id: p.id,
            label: p.label,
            type: "project",
            sub: up !== hub.id,
            up: up,
            status: p.status,
            stage: p.stage || null,
            planned: p.status === "planned" && p.stage !== "plan",
            find: !!p.find,
            det: p,
            hasKids: !!(p.children || []).length
        };
    });
    P.forEach(p => {
        const up = e[p.id].up;
        if (up !== hub.id && e[up]) e[up].hasKids = true;
        (p.children || []).forEach(c => {
            if (e[c.id]) return;
            const owned = !!(c.why || c.yesterday || c.today || c.kind);
            e[c.id] = {
                id: c.id,
                label: c.label,
                type: "child",
                up: p.id,
                owned: owned,
                kind: c.kind || null,
                into: c.mergedInto || null,
                status: c.status,
                stage: c.stage || null,
                planned: c.status === "planned" && c.stage !== "plan",
                find: !!c.find,
                det: owned ? {
                    statusLine: c.statusLine || p.statusLine,
                    ...c
                } : null
            };
        });
    });
    FULL = {
        hub: hub.id,
        e: e
    };
}

const canRoot = id => !!(FULL.e[id] && FULL.e[id].type === "project" && FULL.e[id].hasKids);

function rerootData(data, id) {
    const P = data.projects || [], root = P.find(p => p.id === id);
    if (!root) return data;
    const under = new Set([ id ]);
    let grew = true;
    while (grew) {
        grew = false;
        P.forEach(p => {
            if (p.parent && under.has(p.parent) && !under.has(p.id)) {
                under.add(p.id);
                grew = true;
            }
        });
    }
    under.delete(id);
    const projects = P.filter(p => under.has(p.id)).map(p => p.parent === id ? {
        ...p,
        parent: undefined
    } : p);
    const {children: children, parent: parent, ...hub} = root;
    return {
        ...data,
        hub: {
            ...hub,
            id: root.id,
            label: root.label
        },
        hubKids: children || [],
        projects: projects
    };
}

function twoRings(data) {
    const P = data.projects || [], ids = new Set(P.map(p => p.id)), depth = {};
    const d = p => depth[p.id] ??= p.parent && ids.has(p.parent) && p.parent !== p.id ? 1 + d(P.find(q => q.id === p.parent)) : 1;
    const soon = x => {
        if (!x || !x.deadline || x.stage === "done" || x.status === "done" || x.archived || x.mergedInto || x.life) return false;
        const t = Date.parse(x.deadline + "T23:59:00");
        return t >= Date.now() - 864e5 && t - Date.now() <= 14 * 864e5;
    };
    const anc2 = p => {
        let x = p;
        for (let i = 0; x && d(x) > 2 && i < 12; i++) x = P.find(q => q.id === x.parent);
        return x && d(x) === 2 ? x : null;
    };
    const rise = {};
    for (const p of P) {
        if (d(p) < 2 || p.life) continue;
        const a = anc2(p);
        if (!a) continue;
        const up = [ ...d(p) > 2 && soon(p) ? [ {
            ...p,
            children: undefined,
            parent: undefined
        } ] : [], ...(p.children || []).filter(soon) ];
        for (const c of up) (rise[a.id] ||= []).push({
            ...c,
            pin: true,
            risen: true
        });
    }
    const projects = P.filter(p => d(p) <= 2).map(p => d(p) === 2 && (p.children || []).length && !(byIdLayout(P, p.parent) === "chain") ? {
        ...p,
        children: rise[p.id] || [],
        moreKids: p.children.length
    } : d(p) === 2 && rise[p.id] ? {
        ...p,
        children: [ ...p.children || [], ...rise[p.id] ]
    } : p);
    return projects.length === P.length && projects.every((p, i) => p === P[i]) ? data : {
        ...data,
        projects: projects
    };
}

const byIdLayout = (P, id) => (P.find(p => p.id === id) || {}).layout;

function resolveOpen(id) {
    let e = FULL.e[id];
    if (!e) return;
    if (e.into && FULL.e[e.into] && e.into !== id) {
        id = e.into;
        e = FULL.e[id];
    }
    if (e.type === "hub") {
        ROOT = null;
        return;
    }
    if (SUB && canRoot(id)) {
        ROOT = id;
        return;
    }
    if (MINI) {
        const rootOf = x => x && x !== FULL.hub && canRoot(x) ? x : null, kids = x => Object.values(FULL.e).filter(k => k.up === x).length;
        let r = rootOf(e.up);
        if (r && kids(r) < 5 && rootOf(FULL.e[r].up)) r = FULL.e[r].up;
        ROOT = r;
        PENDING_RING = id;
        return;
    }
    if (canRoot(id)) {
        ROOT = id;
        return;
    }
    const up = e.up && e.up !== FULL.hub && canRoot(e.up) ? e.up : null;
    ROOT = up;
    if (!(e.type === "child" && !e.owned)) PENDING_LEAF = id;
}

function setRoot(id, opts) {
    if (id === FULL.hub || id && !canRoot(id)) id = null;
    const changed = id !== ROOT;
    setDrawer(false);
    if (DOC) docPane(false);
    if (LEAF) {
        const wasMap = LEAFMAP;
        LEAF = null;
        LEAFMAP = false;
        renderLeafCap();
        if (!wasMap && window.closeFocus) window.closeFocus();
    }
    BIG = false;
    ROOT = id;
    hoverNode = null;
    dragNode = null;
    panelNode = null;
    if (changed) {
        buildGraph(DATA);
        nodes.forEach(n => {
            if (isOverlay(n) || n.type === "hub") return;
            n.x = n.hx * .12;
            n.y = n.hy * .12;
            n.va = 0;
        });
        userCam = 0;
        fitAll();
        if (SEARCH.q) runSearch(SEARCH.q);
        if (id && byId[id] && !MINI && !PUBLIC && !isMobile() && !(opts && opts.quiet)) {
            if (DOT_ONE) openDotOne(id); else openPanel(byId[id], "status");
        }
    }
    renderCrumbs();
    syncURL();
}

window.nsSetRoot = setRoot;

function clickDot(n) {
    if (!n) return;
    if (MINI) return miniGo(n.id);
    if (isOverlay(n)) return openPanel(n);
    if (n.type === "hub") return toggleDrawer(n);
    resultSeen(n.id);
    if (DOT_ONE && !PUBLIC) {
        let id = (agentsAt()[n.id] || []).length ? litTarget(n.id) : n.id;
        if (n.type === "child" && n.into && FULL.e[n.into] && n.into !== n.id) id = n.into;
        const e = FULL.e[id];
        if (e && e.type !== "hub") {
            const root = canRoot(id) ? id : e.up && e.up !== FULL.hub && canRoot(e.up) ? e.up : null;
            if (root !== ROOT) setRoot(root, {
                quiet: true
            }); else if (LEAF) closeLeaf();
            return openDotOne(id);
        }
    }
    if (!PUBLIC && (agentsAt()[n.id] || []).length) return openBig(litTarget(n.id));
    if (n.type === "child" && n.into && FULL.e[n.into] && n.into !== n.id) return n.into === ROOT && byId[ROOT] ? openPanel(byId[ROOT], "status") : openDot(n.into);
    if (n.type === "project" && ((n.kids || []).length || (n.subs || []).length || canRoot(n.id))) return setRoot(n.id);
    if (n.type === "child" && !n.owned) {
        const up = byId[n.up];
        return up && up.type === "hub" ? toggleDrawer(up) : setRoot(n.up);
    }
    openLeaf(n);
}

const focusOpen = () => {
    const f = document.getElementById("focus");
    return !!(f && f.classList.contains("open"));
};

function litTarget(id) {
    const c = {};
    for (const x of agentsAt()[id] || []) {
        const d = (DATA.workerAt || {})[x.id] || x.project;
        if (d && FULL.e[d]) c[d] = (c[d] || 0) + 1;
    }
    return Object.keys(c).sort((a, b) => c[b] - c[a] || (a === id ? -1 : b === id ? 1 : 0))[0] || id;
}

function openBig(id) {
    const e = FULL.e[id];
    if (!e || e.type === "hub" || PUBLIC) return;
    const root = canRoot(id) ? id : e.up && e.up !== FULL.hub && canRoot(e.up) ? e.up : null;
    if (root !== ROOT) setRoot(root);
    const n = byId[id];
    if (!n) return openDot(id);
    openLeaf(n, {
        noGraph: true,
        big: true
    });
}

window.nsOpenBig = openBig;

function openDot(id) {
    const here = byId[id];
    if (here && isOverlay(here)) return openPanel(here);
    if (PUBLIC && !FULL.e[id] && anyHide() && (DATA.projects || []).some(p => p.id === id || (p.children || []).some(c => c.id === id))) setShowDone(true);
    const e = FULL.e[id];
    if (!e) return;
    if (e.type === "hub") return setRoot(null);
    if (canRoot(id)) return setRoot(id);
    const up = e.up && e.up !== FULL.hub ? e.up : null;
    if (e.type === "child" && !e.owned) return setRoot(up);
    if (!here) setRoot(up);
    if (byId[id]) openLeaf(byId[id]);
}

window.nsOpen = openDot;

function miniGo(id) {
    for (let w = window.parent, i = 0; w && w !== window && i < 3; w = w.parent, i++) {
        try {
            if (w.nsOpen) return w.nsOpen(id);
        } catch {
            break;
        }
        if (w === w.parent) break;
    }
    const q = new URLSearchParams(location.search);
    q.delete("mini");
    q.set("open", id);
    window.open(location.pathname + "?" + q.toString(), "_blank", "noopener");
}

function leafHasPage(id, opts) {
    if (opts && opts.noGraph) return true;
    const d = DETAILS[id] || FULL.e[id] && FULL.e[id].det || {};
    return hasVisual(d) || d.view === "location" || id === "location" || d.kind === "ptype" || !!d.hasFlow || String(id).startsWith("r:") || !!((DATA.peopleAt || {})[id] || []).length;
}

function openLeaf(n, opts) {
    if (!n) return;
    BIG = !!(opts && opts.big);
    setDrawer(false);
    if (DOC) docPane(false);
    if (!leafHasPage(n.id, opts)) {
        const e = FULL.e[n.id], up = e && e.up && e.up !== FULL.hub && canRoot(e.up) ? e.up : null;
        if (up !== ROOT) setRoot(up); else if (LEAF && !LEAFMAP && window.closeFocus) window.closeFocus();
        n = byId[n.id];
        if (!n) return;
        LEAF = n.id;
        LEAFMAP = true;
        panelNode = n;
        renderLeafCap();
        renderCrumbs();
        syncURL();
        fitAll();
        return;
    }
    LEAFMAP = false;
    renderLeafCap();
    LEAF = n.id;
    panelNode = n;
    if (window.openFocus) window.openFocus(n, opts);
    renderCrumbs();
    syncURL();
}

function closeLeaf() {
    if (!LEAF) return;
    const wasMap = LEAFMAP;
    LEAF = null;
    LEAFMAP = false;
    panelNode = null;
    BIG = false;
    if (!wasMap && window.closeFocus) window.closeFocus();
    renderLeafCap();
    renderCrumbs();
    syncURL();
    if (wasMap) fitAll();
}

function leafGoal(d) {
    const r = d && d.progress && d.progress.record;
    if (!r) return "";
    const cut = (s, k) => {
        s = String(s || "");
        return s.length > k ? s.slice(0, k - 1).replace(/\s+\S*$/, "") + "…" : s;
    };
    const g = r.goal, ih = r.inherited, b = r.baseline, a = r.attempt;
    const red = r.state === "unknown" || a && a.stalled ? '<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--red);margin-right:5px"></span>' : "";
    const line = g ? `“${esc(cut(g.text, 160))}” <span class="lc-meta">${esc(cut((g.date ? g.date + " · " : "") + g.source, 90))}</span>` : ih ? `serves ${esc(ih.label || ih.from)}: “${esc(cut(ih.text, 130))}”` : r.state === "held (personal)" ? "personal: pieced together only in a personal task" : "no goal found in her words yet";
    const m = r.metric ? `<div class="lc-meta">measure: ${esc(cut(r.metric, 90))}${b && b.value != null ? " · today " + esc(String(b.value)) : ""}${r.target ? " · target " + esc(r.target) : ""}</div>` : "";
    const at = a ? `<div class="lc-meta">last attempt: ${esc(a.method || "-")}${a.decision ? " · " + esc(a.decision) : ""}${a.task ? " · " + esc(a.task) : ""}${a.stalled ? " · stalled" : ""}</div>` : "";
    const more = (r.more || []).slice(0, 5).map(l => `<div class="lc-meta" style="margin:1px 0">– ${esc(cut(l.text, 110))} <i>(${esc(cut(l.source.replace(/https?:\/\/[^ )]+/g, "").replace(/\(screenshot[^)]*\)/g, ""), 50))})</i></div>`).join("");
    return `<div class="lc-goal" style="margin-top:6px;border-top:1px solid #E5E5E5;padding-top:6px"><div class="lc-meta">${red}goal · ${esc(r.state)}</div><p style="margin:2px 0">${line}</p>${more}${m}${at}</div>`;
}

function renderLeafCap() {
    const el = document.getElementById("leafCap");
    if (!el) return;
    const e = LEAFMAP && FULL.e[LEAF];
    if (!e) {
        el.hidden = true;
        el.innerHTML = "";
        return;
    }
    const d = DETAILS[LEAF] || e.det || {}, txt = s => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
    const cut = (s, k) => s.length > k ? s.slice(0, k - 1).replace(/\s+\S*$/, "") + "…" : s;
    const why = txt(d.why || d.caption), sl = txt(d.statusLine);
    const st = e.status === "needs-you" ? "needs-you" : e.status === "working" ? "working" : e.status === "waiting" ? "waiting" : e.status === "queued" ? "queued" : "done";
    const prep = (!PUBLIC && window.nsPrepared && window.nsPrepared.openRowHtml ? window.nsPrepared.openRowHtml({
        ...d,
        id: LEAF
    }, {
        esc: esc,
        url: macUrl,
        lead: 3
    }) : "") + (!PUBLIC && window.nsPrepared && d.prepared ? window.nsPrepared.blockHtml({
        ...d,
        id: LEAF
    }, {
        esc: esc,
        url: macUrl,
        label: e.label,
        max: 3
    }) : "");
    el.innerHTML = `<div class="lc-title"><span class="dot ${st}"></span>${esc(e.label)}</div>${prep}${why ? `<p>${esc(cut(why, prep ? 120 : 220))}</p>` : ""}${sl && sl !== why ? `<div class="lc-meta">${esc(cut(sl, 120))}</div>` : ""}${PUBLIC ? "" : leafGoal(d)}`;
    el.hidden = false;
}

const hasVisual = d => !!(d && (d.embed || d.stack || d.paper || d.deadline || d.checklist || d.case || d.image || (d.cases || []).length || (d.images || []).length || (d.docs || []).some(x => x && x.thumb)));

let DOC = null;

const docSrcOf = d => d ? d.embed || d.stack || ((d.docs || []).find(x => x && x.href) || {}).href || null : null;

function docPane(on) {
    const el = document.getElementById("docPane");
    if (!el) return;
    const d = ROOT && FULL.e[ROOT] && FULL.e[ROOT].det, src = on ? docSrcOf(d) : null;
    if (src) {
        const fr = el.querySelector("iframe");
        if (el.dataset.src !== src) {
            el.dataset.src = src;
            fr.src = window.nsEmbedSrc ? window.nsEmbedSrc(src) : macUrl(src);
            if (window.nsWatchEmbed) window.nsWatchEmbed(fr, lead => {
                const c = el.querySelector(".doc-cap");
                if (c && lead && !c.textContent) c.textContent = lead;
            });
        }
        el.querySelector(".doc-title").textContent = FULL.e[ROOT].label || "";
        el.querySelector(".doc-cap").textContent = d.embedCaption || "";
        el.querySelector(".doc-full").href = macUrl(src);
        if (panel.classList.contains("open")) setDrawer(false);
    }
    const was = DOC;
    DOC = src ? ROOT : null;
    el.classList.toggle("open", !!DOC);
    document.body.classList.toggle("doc-open", !!DOC);
    const fab = document.getElementById("docFab");
    if (fab) fab.setAttribute("aria-pressed", DOC ? "true" : "false");
    if (was !== DOC) {
        setGravity();
        userCam = 0;
        fitAll();
    }
}

const DOT_ONE = !/[?&]dotone=0(&|$)/.test(location.search);

const DOT_ONE_LOAD = DOT_ONE && !/[?&]embed=1(&|$)/.test(location.search);

const typePage = (id, e) => {
    const k = e && (e.kind || e.det && e.det.kind) || "";
    return /^osg-ow-/.test(id) && id !== "osg-owners" || /^(about-me|who-[\w-]+|life-[\w-]+)$/.test(id) || /^(person|contact|place)$/.test(k) || ALL_UP[id] === "about-me" || e && e.up === "about-me" ? "dot-type" : "dot-one";
};

function openDotOne(id) {
    const el = document.getElementById("docPane"), e = FULL.e[id];
    if (!el || !e) return;
    const page = typePage(id, e);
    const src = `/${page}.html?dot=` + encodeURIComponent(id) + "&embed=1", fr = el.querySelector("iframe");
    if (el.dataset.src !== src) {
        el.dataset.src = src;
        fr.src = macUrl(src);
    }
    el.querySelector(".doc-title").textContent = e.label || id;
    el.querySelector(".doc-cap").textContent = "goal, how it is judged, progress, what it stands on";
    el.querySelector(".doc-full").href = macUrl(`/${page}.html?dot=` + encodeURIComponent(id));
    if (panel.classList.contains("open")) setDrawer(false);
    const was = DOC;
    DOC = ROOT || id;
    el.classList.add("open");
    el.classList.add("dot-one");
    document.body.classList.add("doc-open");
    if (was !== DOC) {
        setGravity();
        userCam = 0;
        fitAll();
    }
}

window.nsOpenDotOne = openDotOne;

function renderDocFab() {
    const fab = document.getElementById("docFab");
    if (!fab) return;
    const d = ROOT && FULL.e[ROOT] && FULL.e[ROOT].det, src = !STILL && (!LEAF || LEAFMAP) && docSrcOf(d);
    fab.hidden = !src;
    const lc = document.getElementById("leafCap");
    fab.style.bottom = src && LEAFMAP && isMobile() && lc && !lc.hidden ? lc.offsetHeight + 24 + "px" : "";
    if (src) fab.title = d.embedCaption ? "the plan: " + d.embedCaption : "open the plan";
}

const CODE_HOME = "code-northstar", CODE_ALL = "code-architecture-tree";

function codeDotOf(id) {
    if (!id || id === FULL.hub) return FULL.e[CODE_HOME] ? CODE_HOME : null;
    for (let x = id, n = 0; x && n < 12; x = (FULL.e[x] || {}).up, n++) {
        if (x === FULL.hub || x === CODE_ALL || String(x).startsWith("code-")) return null;
        if (FULL.e["code-" + x] && FULL.e["code-" + x].up === x) return "code-" + x;
    }
    return null;
}

const codeSrcOf = id => {
    const e = FULL.e[id];
    return e && e.det && e.det.embed || (id ? `/private/${id}.html` : null);
};

let CODE = null;

function codePane(id, src) {
    const el = document.getElementById("codePane");
    if (!el) return;
    CODE = id || null;
    if (CODE) {
        src = src || codeSrcOf(CODE);
        const fr = el.querySelector("iframe"), host = FULL.e[(FULL.e[CODE] || {}).up];
        const cap = el.querySelector(".doc-cap");
        if (el.dataset.src !== src) {
            el.dataset.src = src;
            cap.dataset.lead = "";
            fr.src = window.nsEmbedSrc ? window.nsEmbedSrc(src) : macUrl(src);
            if (window.nsWatchEmbed) window.nsWatchEmbed(fr, lead => {
                if (lead) {
                    cap.dataset.lead = lead;
                    cap.textContent = lead;
                }
            });
        }
        el.querySelector(".doc-title").textContent = CODE === CODE_ALL ? "CODE ARCHITECTURE TREE" : "CODE ARCHITECTURE" + (host ? " · " + host.label : "");
        cap.textContent = cap.dataset.lead || (CODE === CODE_ALL ? "every tree, how they are built from the code, your checklist" : "tap a branch to unfold it: every if / else, loop, gate, prompt and file line, read from the real code");
        el.querySelector(".doc-full").href = macUrl(src);
        const all = el.querySelector(".code-all");
        all.setAttribute("aria-pressed", CODE === CODE_ALL ? "true" : "false");
        all.textContent = CODE === CODE_ALL ? "this view’s tree" : "all code trees";
        if (panel.classList.contains("open")) setDrawer(false);
    }
    el.classList.toggle("open", !!CODE);
    document.body.classList.toggle("code-open", !!CODE);
    const fab = document.getElementById("codeFab");
    if (fab) fab.setAttribute("aria-pressed", CODE ? "true" : "false");
}

function reposOf(id) {
    for (let x = id || FULL.hub, n = 0; x && n < 12; x = (FULL.e[x] || {}).up, n++) {
        const d = (FULL.e[x] || {}).det;
        if (d && d.codeRepos && d.codeRepos.length) return d.codeRepos;
    }
    const home = (FULL.e.northstar || {}).det;
    return !id && home && home.codeRepos || null;
}

window.nsRepoRow = id => {
    const list = reposOf(id);
    if (!list) return "";
    const pub = list.filter(r => r.vis === "public" && r.url), priv = list.filter(r => !pub.includes(r));
    return pub.map(r => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)} ↗</a>`).join("") + (priv.length && !PUBLIC ? `<span>${priv.map(r => esc(r.name)).join(", ")} <b>private</b></span>` : "");
};

function renderRepoChip() {
    const c = document.getElementById("repoChip");
    if (!c) return;
    const h = !STILL && (!LEAF || LEAFMAP) ? window.nsRepoRow(ROOT) : "";
    c.hidden = !h;
    if (h !== c.dataset.h) {
        c.dataset.h = h;
        c.innerHTML = h;
    }
}

function renderCodeFab() {
    renderRepoChip();
    const fab = document.getElementById("codeFab");
    if (!fab) return;
    const id = null;
    fab.hidden = !id;
    fab.dataset.dot = id || "";
    if (id) {
        const host = FULL.e[(FULL.e[id] || {}).up];
        fab.title = "the code tree" + (host ? ": " + host.label : "") + " -- every if / else, loop, gate and prompt";
    }
}

{
    const f = document.getElementById("codeFab"), p = document.getElementById("codePane");
    if (f) f.onclick = () => CODE ? codePane(null) : codePane(f.dataset.dot);
    if (p) {
        p.querySelector("#codeClose").onclick = () => codePane(null);
        p.querySelector(".code-all").onclick = () => codePane(CODE === CODE_ALL ? f && f.dataset.dot || CODE_HOME : CODE_ALL);
        p.querySelector(".code-dot").onclick = ev => {
            ev.preventDefault();
            codePane(null);
            openDot(CODE_ALL);
        };
    }
}

let APP_DOORS = [];

if (location.protocol === "https:" && !PUBLIC) api("/api/app-doors", {
    cache: "no-store"
}).then(r => r.ok ? r.json() : null).then(j => {
    APP_DOORS = j && j.doors || [];
}).catch(() => {});

window.nsAppDoor = (h, doors = APP_DOORS, loc = location) => {
    const m = /^http:\/\/([^/:]+):(\d+)(\/.*)?$/.exec(String(h || ""));
    if (!m || loc.protocol !== "https:") return h;
    const d = doors.find(x => x.ip === m[1] && Number(x.port) === Number(m[2]));
    return d ? `https://${loc.hostname}:${d.port}${m[3] || "/"}` : h;
};

const appHref = h => window.nsAppDoor(window.coLocal(h));

function appOf(id) {
    for (let x = id, n = 0; x && n < 14; x = (FULL.e[x] || {}).up, n++) {
        const a = ((FULL.e[x] || {}).det || {}).app;
        if (a && a.href) return {
            ...a,
            href: appHref(a.href),
            dot: x
        };
    }
    return null;
}

let APP = null;

function appPane(a) {
    const el = document.getElementById("appPane");
    if (!el) return;
    if (a && a.href && document.documentElement.classList.contains("ns-desk-apps")) {
        const to = window.nsAppDoor(macUrl(a.href));
        try {
            if (new URL(to, location.href).origin !== location.origin) {
                window.open(to, "_blank");
                return;
            }
        } catch {}
    }
    APP = a && a.href ? a : null;
    if (APP) {
        const fr = el.querySelector("iframe"), src = window.nsAppDoor(macUrl(APP.href));
        if (el.dataset.src !== src) {
            el.dataset.src = src;
            fr.src = src;
        }
        fr.onload = () => {
            try {
                const h = fr.contentWindow.location.href;
                if (h && h !== "about:blank") el.querySelector(".doc-full").href = h;
            } catch {}
        };
        el.querySelector(".doc-title").textContent = APP.label || "APP";
        el.querySelector(".doc-cap").textContent = APP.caption || APP.href;
        el.querySelector(".doc-full").href = src;
        if (panel.classList.contains("open")) setDrawer(false);
    }
    el.classList.toggle("open", !!APP);
    document.body.classList.toggle("app-open", !!APP);
    const fab = document.getElementById("appFab");
    if (fab) fab.setAttribute("aria-pressed", APP && fab._app && APP.href === fab._app.href ? "true" : "false");
    document.querySelectorAll(".page-fab").forEach(b => b.setAttribute("aria-pressed", APP && b._app && APP.href === b._app.href ? "true" : "false"));
}

function renderAppFab() {
    const fab = document.getElementById("appFab");
    if (!fab) return;
    const a = !STILL && !PUBLIC ? appOf(LEAF || ROOT) : null;
    fab.hidden = !a;
    fab._app = a;
    const n = [ "docFab", "codeFab" ].filter(i => {
        const f = document.getElementById(i);
        return f && !f.hidden;
    }).length;
    renderPageFabs(fab, n + (a ? 1 : 0));
    if (!a) return;
    fab.title = "open " + (a.label || "the app");
    fab.setAttribute("aria-label", fab.title);
    fab.style.setProperty("--fabn", n);
}

function appsOf(id) {
    for (let x = id, n = 0; x && n < 14; x = (FULL.e[x] || {}).up, n++) {
        const l = ((FULL.e[x] || {}).det || {}).apps;
        if (Array.isArray(l) && l.length) return l.filter(a => a && a.href && !a.off && !a.phone).slice(0, 4).map(a => ({
            ...a,
            href: appHref(a.href),
            dot: x
        }));
    }
    return [];
}

const PAGE_FAB_ICON = {
    doc: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="2.5" width="12" height="15" rx="1.5"/><path d="M7 6.5h6M7 9.5h6M7 12.5h3.5"/></svg>',
    diagram: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3" width="6" height="4.5" rx="1"/><rect x="11.5" y="3" width="6" height="4.5" rx="1"/><rect x="7" y="12.5" width="6" height="4.5" rx="1"/><path d="M5.5 7.5v2.5h9V7.5M10 10v2.5"/></svg>',
    list: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5h9M7.5 10h9M7.5 15h9"/><circle cx="4" cy="5" r="1"/><circle cx="4" cy="10" r="1"/><circle cx="4" cy="15" r="1"/></svg>',
    app: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M2.5 7.5h15M5 5.5h.01M7.5 5.5h.01"/></svg>'
};

function renderPageFabs(appFab, slot) {
    document.querySelectorAll(".page-fab").forEach(b => b.remove());
    const list = !STILL && !PUBLIC ? appsOf(LEAF || ROOT) : [];
    list.forEach((a, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "doc-fab app-fab page-fab";
        b._app = a;
        b.title = "open " + (a.label || "the page");
        b.setAttribute("aria-label", b.title);
        b.setAttribute("aria-pressed", APP && APP.href === a.href ? "true" : "false");
        b.innerHTML = PAGE_FAB_ICON[a.icon] || PAGE_FAB_ICON.doc;
        b.style.setProperty("--fabn", slot + i);
        b.onclick = () => APP && APP.href === a.href ? appPane(null) : appPane(a);
        appFab.after(b);
    });
}

{
    const f = document.getElementById("appFab"), p = document.getElementById("appPane");
    if (f) f.onclick = () => APP && f._app && APP.href === f._app.href ? appPane(null) : appPane(f._app);
    if (p) p.querySelector("#appClose").onclick = () => appPane(null);
}

window.nsOpenApp = a => appPane(typeof a === "string" ? {
    href: appHref(a),
    label: "APP"
} : a || appOf(LEAF || ROOT));

document.addEventListener("click", ev => {
    const a = ev.target.closest && ev.target.closest("a[href]");
    if (!a || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    const coHere = a.origin === location.origin && /^\/(co|ud)\//.test(a.pathname);
    if (!(CO_RAW.test(a.href) || coHere) || PUBLIC) return;
    ev.preventDefault();
    appPane({
        href: appHref(a.href),
        label: (a.textContent || "").replace(/[↗\s]+$/, "").trim().slice(0, 60) || "UD APP",
        caption: a.href
    });
}, true);

window.nsOpenCode = id => codePane(id || codeDotOf(ROOT) || CODE_HOME);

window.nsOpenVisual = () => {
    const d = ROOT && FULL.e[ROOT] && FULL.e[ROOT].det;
    if (docSrcOf(d)) return docPane(!DOC);
    if (ROOT && byId[ROOT]) openLeaf(byId[ROOT], {
        noGraph: true
    });
};

function syncURL() {
    if (STILL || !window.history || !history.replaceState) return;
    const q = new URLSearchParams(location.search), id = LEAF || ROOT;
    if (id) q.set("open", id); else q.delete("open");
    if (BIG && LEAF) q.set("big", "1"); else q.delete("big");
    const s = q.toString();
    try {
        history.replaceState(history.state, "", location.pathname + (s ? "?" + s : "") + location.hash);
    } catch {}
    try {
        document.title = id && FULL.e[id] && FULL.e[id].label ? `${FULL.e[id].label} · North Star` : "North Star";
    } catch {}
}

let WGH_IDX = null, WGH_SRC = null;

function wghOf(id) {
    if (PUBLIC || !DATA) return null;
    if (WGH_SRC !== DATA) {
        WGH_SRC = DATA;
        WGH_IDX = {};
        (function walk(ns) {
            for (const p of ns || []) {
                if (p && p.progress && p.progress.wgh) WGH_IDX[p.id] = p.progress.wgh;
                walk(p && p.children);
            }
        })(DATA.projects);
    }
    return WGH_IDX[id] || null;
}

window.nsWghOf = wghOf;

function goalFor(id) {
    for (let k = id, i = 0; k && i < 16; k = FULL.e[k] && FULL.e[k].up, i++) {
        const w = wghOf(k);
        if (w && w.goal) return {
            w: wghOf(id) || {},
            g: w.goal,
            from: k === id ? null : k
        };
    }
    return {
        w: wghOf(id) || {},
        g: null,
        from: null
    };
}

function goalCard(id) {
    const clipTxt = (x, n) => {
        x = String(x || "").replace(/\s+/g, " ").trim();
        return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : x;
    };
    const {w: w, g: g, from: from} = goalFor(id);
    if (!g && !w.why) return "";
    const lab = x => esc((FULL.e[x] || {}).label || x);
    const pct = g && g.grade != null ? Math.round(g.grade * 100) : null;
    const bar = g ? `<span class="cg-bar${pct == null ? " none" : ""}"><i style="width:${pct == null ? 0 : Math.max(pct, 1)}%"></i></span><span class="cg-pct">${pct == null ? g.value == null ? "not measured" : "no number target" : pct + "%"}</span>` : "";
    const now = g && g.value != null ? ` · now ${esc(String(g.value))}${g.start != null && g.start !== g.value ? " from " + esc(String(g.start)) : ""}` : "";
    const parts = [ "why", "goal", "how" ].map(k => `<span class="cg-p${(k === "why" ? w.why : k === "goal" ? w.goal : w.how && w.how.own) ? " on" : ""}">${k}</span>`).join("");
    return `<div class="crumb-goal" id="crumbGoal" role="button" tabindex="0" title="open why / goal / how with sources">\n    <div class="cg-row"><b>GOAL</b>${from ? `<span class="cg-from">serves ${lab(from)}</span>` : ""}${parts}</div>\n    <div class="cg-text">${g ? esc(clipTxt(g.metric, 110)) + (g.target ? " · " + esc(g.target) : "") + now : "“" + esc(clipTxt(w.why.text, 110)) + "”"}</div>\n    ${bar ? `<div class="cg-row">${bar}</div>` : ""}${g && w.why ? `<div class="cg-why">why · “${esc(clipTxt(w.why.text, 90))}”</div>` : ""}</div>`;
}

function renderCrumbs() {
    renderDocFab();
    renderCodeFab();
    renderAppFab();
    const el = document.getElementById("nsCrumbs");
    if (!el) return;
    const cur = LEAF || ROOT;
    if (!cur || STILL || !FULL.e[cur]) {
        el.hidden = true;
        el.innerHTML = "";
        document.body.classList.remove("has-crumbs");
        return;
    }
    const chain = [];
    let id = cur, guard = 0;
    while (id && id !== FULL.hub && FULL.e[id] && guard++ < 12) {
        chain.unshift(id);
        id = FULL.e[id].up;
    }
    let items = [ FULL.hub, ...chain ].map(x => ({
        id: x,
        label: FULL.e[x] ? FULL.e[x].label : x
    }));
    if (isMobile() && items.length > 3) items = [ items[0], {
        id: items[items.length - 3].id,
        label: "…"
    }, ...items.slice(-2) ];
    const rd = ROOT && FULL.e[ROOT] && FULL.e[ROOT].det;
    const chip = "";
    el.innerHTML = items.map((c, i) => (i ? '<i aria-hidden="true">›</i>' : "") + (i === items.length - 1 ? `<b aria-current="page">${esc(c.label)}</b>` : `<button type="button" data-go="${esc(c.id)}">${esc(c.label)}</button>`)).join("") + chip + (LEAF && !LEAFMAP ? "" : goalCard(cur));
    el.hidden = false;
    document.body.classList.add("has-crumbs");
}

{
    const cr = document.getElementById("nsCrumbs");
    if (cr) cr.addEventListener("click", e => {
        if (e.target.closest("#crumbPlan")) {
            if (LEAF && LEAF === ROOT) closeLeaf(); else window.nsOpenVisual();
            return;
        }
        if (e.target.closest("#crumbGoal")) {
            const k = LEAF || ROOT, n = byId[k];
            if (n) openPanel(n, "status"); else if (window.nsDotView) window.nsDotView(k);
            return;
        }
        const b = e.target.closest("button[data-go]");
        if (!b) return;
        setRoot(b.dataset.go === FULL.hub ? null : b.dataset.go);
    });
}

const lsGet = k => {
    try {
        return localStorage.getItem(k);
    } catch {
        return null;
    }
};

const LSK = {
    done: "nsHideDone",
    idle: "nsHideQuiet",
    life: "nsHideLife"
};

const HIDE = PUBLIC ? {
    done: false,
    idle: false,
    life: false
} : {
    done: QS.get("done") !== "1" && lsGet(LSK.done) !== "0",
    idle: QS.get("done") !== "1" && QS.get("quiet") !== "1" && lsGet(LSK.idle) !== "0",
    life: QS.get("done") !== "1" && QS.get("life") !== "1" && lsGet(LSK.life) !== "0"
};

const anyHide = () => HIDE.done || HIDE.idle || HIDE.life;

let SHOW_DONE = !anyHide();

function publicHide(full) {
    const P = full.projects || [], recent = new Set((full.activity || {}).recent || []), up = new Map(P.map(p => [ p.id, p.parent ])), stay = new Set([ full.hub && full.hub.id ]);
    for (let k = ROOT, i = 0; k && i < 16; k = up.get(k), i++) stay.add(k);
    const isDone = x => x.stage === "done" || x.status === "done", out = x => isDone(x) ? HIDE.done : HIDE.idle && !recent.has(x.id);
    let list = P.map(p => ({
        ...p,
        children: (p.children || []).filter(c => p.id === ROOT || !out(c))
    })), n = P.reduce((s, p) => s + (p.children || []).length, 0) - list.reduce((s, p) => s + p.children.length, 0);
    for (let more = true; more; ) {
        const has = new Set(list.map(p => p.parent)), next = list.filter(p => stay.has(p.id) || p.parent === ROOT && ROOT || p.children.length || has.has(p.id) || !out(p));
        more = next.length < list.length;
        n += list.length - next.length;
        list = next;
    }
    if (HIDE.done) for (let gone = new Set(list.filter(p => isDone(p) && !stay.has(p.id) && !(ROOT && p.parent === ROOT)).map(p => p.id)); gone.size; ) {
        n += list.filter(p => gone.has(p.id)).reduce((s, p) => s + 1 + p.children.length, 0);
        const next = new Set(list.filter(p => gone.has(p.parent) && !gone.has(p.id)).map(p => p.id));
        list = list.filter(p => !gone.has(p.id));
        gone = next;
    }
    return {
        data: {
            ...full,
            projects: list
        },
        hidden: n,
        life: 0
    };
}

if (PUBLIC && window.matchMedia) matchMedia("(max-width:640px)").addEventListener("change", e => {
    if (e.matches && anyHide()) setShowDone(true);
});

let SEEN = null;

const drawnIds = () => nodes.filter(n => !n.minor && !isOverlay(n)).map(n => n.id);

function publicButtons() {
    const now = drawnIds(), was = HIDE.done || HIDE.idle, changes = k => {
        const h = {
            ...HIDE
        };
        HIDE[k] = true;
        const d = publicHide(DATA).data;
        Object.assign(HIDE, h);
        const left = new Set(d.projects.flatMap(p => [ p.id, ...p.children.map(c => c.id) ]));
        return now.some(id => id !== FULL.hub && !left.has(id));
    };
    for (const [id, k] of [ [ "fDone", "done" ], [ "fIdle", "idle" ] ]) {
        const b = document.getElementById(id);
        if (b) b.hidden = k === "idle" && !(DATA.activity || {}).recent ? true : !HIDE[k] && !changes(k);
    }
    const left = was && SEEN ? SEEN.filter(id => !FULL.e[id]).length : 0, n = document.getElementById("fCount");
    if (n) n.textContent = left ? `${left} hidden` : "";
}

window.nsFilter = k => {
    if (PUBLIC && !HIDE.done && !HIDE.idle) SEEN = drawnIds();
    HIDE[k] = !HIDE[k];
    if (!PUBLIC) try {
        localStorage.setItem(LSK[k], HIDE[k] ? "1" : "0");
    } catch {}
    SHOW_DONE = !anyHide();
    buildGraph(DATA);
    renderDoneToggle();
    if (SEARCH.q) runSearch(SEARCH.q);
};

let DONE_HIDDEN = 0;

function setShowDone(on) {
    SHOW_DONE = !!on;
    HIDE.done = HIDE.idle = HIDE.life = !SHOW_DONE;
    if (!PUBLIC) try {
        for (const k in LSK) localStorage.setItem(LSK[k], HIDE[k] ? "1" : "0");
    } catch {}
    buildGraph(DATA);
    renderDoneToggle();
    if (SEARCH.q) runSearch(SEARCH.q);
}

function renderDoneToggle() {
    window.NS_SHOW_DONE = SHOW_DONE;
    for (const [id, k, word] of [ [ "fDone", "done", "Hide done" ], [ "fIdle", "idle", PUBLIC ? "Hide quiet for 3 days" : "Hide idle" ], [ "fLife", "life", "Hide life" ] ]) {
        const b = document.getElementById(id);
        if (!b) continue;
        b.setAttribute("aria-pressed", HIDE[k] && !SHOW_DONE ? "true" : "false");
        b.querySelector(".sd-label").textContent = word;
    }
    if (PUBLIC) return;
    const n = document.getElementById("fCount");
    if (n) n.textContent = DONE_HIDDEN ? `${DONE_HIDDEN} hidden` : "";
}

window.nsShowDone = setShowDone;

function buildGraph(full) {
    const F = PUBLIC ? null : window.nsDoneFilter;
    if (F && !SHOW_DONE && !buildGraph.opened && OPEN_WANT && full !== FALLBACK) {
        const id0 = full.aliases && full.aliases[OPEN_WANT] || OPEN_WANT;
        const hit = (full.projects || []).find(p => p.id === id0 || (p.children || []).some(c => c.id === id0));
        if (hit && HIDE.done && (hit.id === id0 ? hit.stage === "done" || hit.status === "done" || hit.archived : F.leafPast(hit.children.find(c => c.id === id0), Date.now(), {
            done: true,
            idle: false
        }))) SHOW_DONE = true;
        buildGraph.want = id0;
    }
    ALL_UP = upIndex(full);
    if (F && !SHOW_DONE) {
        const r = F.hideDone(full, {
            done: HIDE.done,
            idle: HIDE.idle,
            life: HIDE.life,
            root: ROOT,
            want: buildGraph.opened ? null : buildGraph.want
        });
        DONE_HIDDEN = r.hidden + r.life;
        full = r.data;
    } else if (F) DONE_HIDDEN = 0; else if (PUBLIC) {
        DONE_HIDDEN = 0;
        if (!SHOW_DONE) {
            const r = publicHide(full);
            DONE_HIDDEN = r.hidden;
            full = r.data;
        }
    }
    renderDoneToggle();
    indexFull(full);
    const want = OPEN_WANT && !FULL.e[OPEN_WANT] && full.aliases && full.aliases[OPEN_WANT] ? full.aliases[OPEN_WANT] : OPEN_WANT;
    if (!buildGraph.opened && full !== FALLBACK && want && FULL.e[want]) {
        buildGraph.opened = true;
        resolveOpen(want);
        buildGraph.openNow = !!ROOT && (ROOT === want || ROOT === FULL.e[want].into);
    }
    if (ROOT && !canRoot(ROOT)) ROOT = null;
    window.NS_ROOT = ROOT;
    renderCrumbs();
    const data = twoRings(ROOT ? rerootData(full, ROOT) : full);
    nodes = [];
    links = [];
    byId = {};
    DETAILS = {};
    HUBKIDS = [];
    const push = n => {
        nodes.push(n);
        byId[n.id] = n;
        return n;
    };
    const hubN = push({
        id: data.hub.id,
        label: data.hub.label,
        type: "hub",
        depth: 0,
        x: 0,
        y: 0,
        hx: 0,
        hy: 0,
        vx: 0,
        vy: 0,
        r: SZ.hub,
        va: 1,
        vt: 1,
        kids: [],
        subs: [],
        layout: data.hub.layout || null
    });
    DETAILS[data.hub.id] = data.hub;
    const P = data.projects || [], ids = new Set(P.map(p => p.id)), subsOf = {};
    P.forEach(p => {
        if (p.parent && ids.has(p.parent)) (subsOf[p.parent] ||= []).push(p);
    });
    const top = P.filter(p => !p.parent || !ids.has(p.parent) && !p.mergedInto);
    const rank = p => {
        const i = SECTORS.indexOf(p.id);
        return i < 0 ? 100 + P.indexOf(p) : i;
    };
    top.sort((a, b) => rank(a) - rank(b));
    const addKid = (p, n, c, depth) => {
        if (byId[c.id]) return;
        if (c.rehomed && !c.rehomed.keep) return;
        if (c.mergedInto && c.mergedInto === p.id) return;
        const owned = !!(c.why || c.yesterday || c.today || c.kind);
        const k = push({
            id: c.id,
            label: c.label,
            type: "child",
            parent: p.id,
            up: p.id,
            depth: depth + 1,
            owned: owned,
            kind: c.kind || null,
            pin: !!c.pin,
            stage: c.stage || null,
            planned: c.status === "planned" && c.stage !== "plan",
            find: !!c.find,
            live: !!c.live,
            status: p.status === "dormant" || p.parked ? "dormant" : c.status,
            activity: c.activity || null,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            r: owned ? SZ.owned : SZ.child
        });
        k.done = c.stage === "done";
        k.merged = !!c.mergedInto;
        k.into = c.mergedInto || null;
        k.doneOld = !!c.archived || k.merged || k.done && !!c.doneAt && Date.now() - Date.parse(c.doneAt) > DONE_FOLD_MS;
        k.loud = !k.done && !k.doneOld && (k.status === "needs-you" || k.status === "working" || k.pin || k.live);
        k.fold = !k.loud && (!owned || MINOR_KINDS.has(k.kind) || k.planned || k.doneOld || k.kind === "howto" && !ROOT);
        if (n.layout === "chain" && !k.doneOld) {
            k.stepNo = stepNoOf(c);
            k.future = futureOf(c);
            if (k.stepNo != null) k.fold = false;
        }
        links.push({
            s: p.id,
            t: c.id
        });
        if (owned) DETAILS[c.id] = {
            statusLine: c.statusLine || p.statusLine,
            ...c
        };
        n.kids.push(k);
    };
    const make = (p, depth, up, seen) => {
        if (seen.has(p.id)) return null;
        seen.add(p.id);
        if (p.rehomed && !p.rehomed.keep) return null;
        const n = push({
            id: p.id,
            label: p.label,
            type: "project",
            sub: depth > 1,
            depth: depth,
            up: up,
            status: p.status,
            activity: p.activity || null,
            folder: p.folder,
            done: p.stage === "done",
            stage: p.stage || null,
            planned: p.status === "planned" && p.stage !== "plan",
            find: !!p.find,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            r: depth > 1 ? SZ.sub : SZ.project,
            kids: [],
            subs: [],
            layout: p.layout || null,
            stepNo: up && byId[up] && byId[up].layout === "chain" ? stepNoOf(p) : null,
            future: futureOf(p),
            retired: !!(p.archived || p.mergedInto || p.kind === "holding")
        });
        links.push({
            s: up,
            t: p.id,
            sub: depth > 1
        });
        DETAILS[p.id] = p;
        (p.children || []).forEach(c => addKid(p, n, c, depth));
        (subsOf[p.id] || []).forEach(q => {
            const s = make(q, depth + 1, p.id, seen);
            if (s) n.subs.push(s);
        });
        return n;
    };
    const seen = new Set;
    TREE_TOP = top.map(p => make(p, 1, data.hub.id, seen)).filter(Boolean);
    hubN.top = TREE_TOP;
    (data.hubKids || []).forEach(c => addKid(data.hub, hubN, c, 0));
    HUBKIDS = hubN.kids.slice();
    [ ...data.projects || [], {
        children: data.hubKids || []
    } ].forEach(p => (p.children || []).forEach(c => (c.links || []).forEach(t => {
        if (byId[c.id] && byId[t]) links.push({
            s: c.id,
            t: t,
            cross: true,
            faint: c.kind === "ptype" || c.kind === "howto",
            vision: byId[t].type === "hub"
        });
    })));
    (data.projects || []).forEach(p => (p.links || []).forEach(t => {
        if (byId[p.id] && byId[t]) links.push({
            s: p.id,
            t: t,
            cross: true
        });
    }));
    {
        const drawn = new Set(links.map(l => [ l.s, l.t ].sort().join("|")));
        [ ...data.projects || [], ...(data.projects || []).flatMap(p => p.children || []) ].forEach(p => (p.nextDoor || []).forEach(x => {
            const k = [ p.id, x.to ].sort().join("|");
            if (x.score < 2 || drawn.has(k) || !byId[p.id] || !byId[x.to]) return;
            drawn.add(k);
            links.push({
                s: p.id,
                t: x.to,
                cross: true,
                faint: true,
                nextDoor: true
            });
        }));
    }
    nodes.forEach(n => {
        const ch = chainOf(n);
        if (!ch.length) return;
        const real = ch.filter(q => !q.future), lastReal = real[real.length - 1];
        ch.forEach((q, i) => {
            const from = q.future ? lastReal || n : i ? ch[i - 1] : n;
            const l = links.find(x => x.s === n.id && x.t === q.id);
            if (!l) return;
            l.s = from.id;
            l.chain = true;
            if (q.future) l.dash = [ 5, 4 ];
        });
    });
    links = links.map(l => ({
        ...l,
        s: byId[l.s],
        t: byId[l.t]
    })).filter(l => l.s && l.t);
    nodes.forEach(n => {
        n.lw = measure(n);
    });
    layoutHomes();
    nodes.forEach(n => {
        if (isOverlay(n)) return;
        n.vt = n.minor ? 0 : 1;
        n.va = n.vt;
        const at = n.minor ? byId[n.up] : n;
        n.x = at.hx;
        n.y = at.hy;
    });
    if (window.syncOverlay) window.syncOverlay(true);
    for (let i = 0; i < 300; i++) step();
    fitAll();
    if (buildGraph.openNow && ROOT && byId[ROOT] && !MINI && !PUBLIC && !isMobile()) {
        buildGraph.openNow = false;
        setTimeout(() => DOT_ONE_LOAD ? openDotOne(ROOT) : openPanel(byId[ROOT], "status"), 0);
    }
    if (BIG_WANT && !PUBLIC && !MINI) {
        const id = BIG_WANT;
        BIG_WANT = null;
        buildGraph.openNow = false;
        PENDING_LEAF = null;
        let k = 0;
        const go = () => {
            if (DOT_ONE_LOAD) return openDotOne(id);
            if (LEAF === id && BIG && focusOpen()) return;
            if (LEAF && LEAF !== id) return;
            openBig(id);
            if (++k < 12) setTimeout(go, 700);
        };
        setTimeout(go, 0);
    }
    if (PENDING_LEAF && byId[PENDING_LEAF]) {
        const id = PENDING_LEAF;
        PENDING_LEAF = null;
        setTimeout(() => {
            if (DOT_ONE_LOAD && !PUBLIC) return openDotOne(id);
            if (byId[id]) openLeaf(byId[id]);
        }, 400);
    }
    if (PENDING_RING && byId[PENDING_RING]) {
        LEAF = PENDING_RING;
        LEAFMAP = true;
        panelNode = byId[LEAF];
        PENDING_RING = null;
        fitAll();
    }
}

const weightOf = n => n.minor ? MINOR_W : n.type === "project" ? n._w : 1;

const SPAN = n => n.minor ? 16 : n.type === "project" ? n.depth === 1 ? 64 : 58 : n.owned ? 40 : 32;

const NAME_FLOOR = 10;

let CROWD = new Set, CROWD_SUBS = new Set;

const redIn = n => n.status === "needs-you" || (n.kids || []).some(k => k.status === "needs-you") || (n.subs || []).some(redIn);

const openKids = n => (n.kids || []).filter(k => !k.minor).length, openSubs = n => (n.subs || []).filter(q => !q.minor).length;

function nameFloorPx(k) {
    let m = Infinity;
    for (const n of nodes) if (!isOverlay(n) && !n.minor && n.type !== "hub") m = Math.min(m, fontPx(n));
    return isFinite(m) ? m * k : Infinity;
}

function layoutHomes() {
    if (PUBLIC) LABSIG = "-";
    if (STG) STG.before();
    layoutMap();
    if (STG) STG.after();
    if (PUBLIC && DATA.projects && FULL.e) publicButtons();
}

function layoutMap() {
    CROWD = new Set;
    CROWD_SUBS = new Set;
    layoutOnce();
    if (MINI || !nodes.length) return;
    for (let i = 0; i < 120; i++) {
        if (nameFloorPx(fitCam().k) >= NAME_FLOOR - .05) break;
        const pick = (cnt, done) => {
            let best = null, bn = 1;
            for (const n of nodes) {
                if (n.type !== "project" || n.minor || done.has(n.id) || isOverlay(n)) continue;
                const c = cnt(n);
                if (c > bn || c === bn && best && (n.depth || 0) > (best.depth || 0)) {
                    best = n;
                    bn = c;
                }
            }
            return best;
        };
        const g = pick(openKids, CROWD);
        if (g) {
            CROWD.add(g.id);
            layoutOnce();
            continue;
        }
        const a = pick(openSubs, CROWD_SUBS);
        if (!a) break;
        CROWD_SUBS.add(a.id);
        layoutOnce();
    }
}

window.nsLabelTries = () => LABTRY;

window.nsCrowd = () => ({
    leaves: [ ...CROWD ],
    subs: [ ...CROWD_SUBS ]
});

function layoutOnce() {
    const hub = nodes[0];
    if (!hub) return;
    const A = avail(), asp = A.h / Math.max(1, A.w);
    const compact = STILL || isMobile() && !ROOT;
    const glance = saver && !STILL && !ROOT;
    nodes.forEach(n => {
        if (n.type !== "child") return;
        n.minor = n.fold || glance || compact && !n.loud || CROWD.has(n.up) && n.status !== "needs-you";
        n.r = n.minor ? SZ.minor : n.owned ? SZ.owned : SZ.child;
    });
    const keep = n => {
        const subs = n.subs.map(keep).some(Boolean);
        const k = subs || n.kids.some(c => !c.minor) || !n.done && [ "needs-you", "working", "waiting" ].includes(n.status);
        const live = subs || n.kids.some(c => !c.minor);
        n.minor = glance && n.sub || compact && n.sub && !k || !!n.retired && n.sub && !live || n.sub && CROWD_SUBS.has(n.up) && !redIn(n);
        return n.minor ? false : k || !n.sub;
    };
    TREE_TOP.forEach(keep);
    const W8 = n => n._w = Math.max(1, n.subs.reduce((s, q) => s + (W8(q), weightOf(q)), 0) + n.kids.reduce((s, k) => s + (k.minor ? MINOR_W : 1), 0));
    const TOP = [ ...HUBKIDS.filter(k => !k.minor), ...HUBKIDS.filter(k => k.minor), ...TREE_TOP ];
    TREE_TOP.forEach(W8);
    const itemsOf = n => n.type === "project" ? [ ...n.kids.filter(k => !k.minor), ...n.kids.filter(k => k.minor), ...n.subs ] : [];
    let dotsOnly = false;
    const ownArc = n => {
        const R = RING(n.depth);
        if (!R) return 0;
        if (n.minor || n.ang == null) return SPAN(n) / R;
        const named = !dotsOnly && tierOf(n, true) <= 3;
        const h = fontPx(n) * 1.18 + 3, lw = (n.lw || 0) + 10, d = 2 * n.r + 5, side = sidesOf(n, Math.cos(n.ang), Math.sin(n.ang))[0];
        let bw = !named ? d : side === "L" || side === "R" ? d + lw : Math.max(d, lw), bh = !named ? d : side === "L" || side === "R" ? Math.max(d, h) : d + h + 4;
        n._stag = named && n.depth >= 2 && (side === "a" || side === "b") ? bh : 0;
        if (n._stag) bw = Math.max(d, bw / 2);
        const sx = R * EX * Math.abs(Math.sin(n.ang)), sy = R * EY * Math.abs(Math.cos(n.ang));
        const arc = Math.min(sx > 1e-6 ? bw / sx : Infinity, sy > 1e-6 ? bh / sy : Infinity);
        return isFinite(arc) ? arc : SPAN(n) / R;
    };
    const NEED = n => {
        const own = ownArc(n);
        if (n.minor && n.type === "project") {
            itemsOf(n).forEach(NEED);
            return n._need = own;
        }
        let open = 0;
        itemsOf(n).forEach(q => {
            const k = NEED(q);
            if (!(q.minor && q.type !== "project")) open += k; else q._need = 0;
        });
        return n._need = Math.max(own, open);
    };
    const split = (items, span) => {
        const N = items.reduce((s, q) => s + q._need, 0) || 1, Wt = items.reduce((s, q) => s + weightOf(q), 0) || 1;
        return span >= N ? items.map(q => q._need + (span - N) * weightOf(q) / Wt) : items.map(q => q._need * span / N);
    };
    const tot = Math.PI * 2;
    let share = [], a = 0, a00 = 0;
    const RSMAX = Math.max(1, Math.min(3, Math.min(A.w, A.h) / (2 * RING(2) / RS * 1.25 * .85)));
    const plan = () => {
        RS = 1;
        for (let i = 0; i < 10; i++) {
            TOP.forEach(NEED);
            const N = TOP.reduce((s, q) => s + q._need, 0);
            if (N <= tot * .98 || RS >= RSMAX) break;
            RS = Math.min(RSMAX, RS * N / (tot * .96));
        }
        dotsOnly = false;
        if (TOP.reduce((s, q) => s + q._need, 0) > tot * .98) {
            dotsOnly = true;
            for (let i = 0; i < 10; i++) {
                TOP.forEach(NEED);
                const N = TOP.reduce((s, q) => s + q._need, 0);
                if (N <= tot * .98 || RS >= 3) break;
                RS = Math.min(3, Math.max(RS, RS * N / (tot * .96)));
            }
        }
        share = split(TOP, tot);
        const big = share.indexOf(Math.max(...share));
        let before = 0;
        for (let i = 0; i < big; i++) before += share[i];
        a00 = a = 0 - (before + share[big] / 2) / tot * Math.PI * 2;
    };
    const put = (n, ang, R) => {
        n.ang = ang;
        n.hx = Math.cos(ang) * R * EX;
        n.hy = Math.sin(ang) * R * EY;
    };
    let narrowRun = 0;
    let stagN = {};
    const place = (n, a0, a1, dr = 0) => {
        if (n._stag && n.layout !== "chain" && !(byId[n.up] && byId[n.up].layout === "chain")) {
            const c = stagN[n.depth] = (stagN[n.depth] || 0) + 1;
            if (!(c % 2)) dr += n._stag;
        } else if (n.depth >= 2) stagN[n.depth] = 0;
        let R = RING(n.depth) + dr;
        if (n.depth === 1 && !dr) {
            if (a1 - a0 < .42) {
                if (narrowRun++ % 2) R += 62;
            } else narrowRun = 0;
        }
        put(n, (a0 + a1) / 2, R);
        layItems(n, itemsOf(n), a0, a1, dr);
    };
    const layItems = (n, items, a0, a1, dr) => {
        const ch = chainOf(n).filter(q => items.includes(q));
        if (ch.length) {
            const side = items.filter(q => !ch.includes(q)), G = {
                type: "project",
                _need: ch.reduce((s, q) => s + q._need, 0),
                _w: ch.reduce((s, q) => s + weightOf(q), 0)
            }, sh = split([ G, ...side ], a1 - a0), c1 = a0 + sh[0];
            const real = ch.filter(q => !q.future), fut = ch.filter(q => q.future), m = real.length + (fut.length ? 1 : 0);
            const per = (c1 - a0) / Math.max(1, m + (fut.length > 1 ? fut.length - 1 : 0));
            let cur = a0;
            ch.forEach((q, i) => {
                const j = q.future ? real.length : i, b0 = cur, b1 = cur + per;
                cur = b1;
                if (q.type === "project") return place(q, b0, b1, dr + j * CHAIN_DR);
                put(q, (b0 + b1) / 2, RING(n.depth + 1) + dr + j * CHAIN_DR);
            });
            return layRing(n, side, c1, a1, dr, sh.slice(1));
        }
        layRing(n, items, a0, a1, dr, split(items, a1 - a0));
    };
    const layRing = (n, items, a0, a1, dr, sh) => {
        let cur = a0, mi = 0;
        items.forEach((q, i) => {
            const b0 = cur, b1 = cur + sh[i];
            cur = b1;
            if (q.type === "project") return place(q, b0, b1, dr);
            put(q, (b0 + b1) / 2, RING(n.depth + 1) + dr + (q.minor && mi++ % 2 ? MINOR_STAGGER : 0));
        });
    };
    const all = () => {
        a = a00;
        narrowRun = 0;
        stagN = {};
        if (chainOf(hub).length) return layItems(hub, TOP, -Math.PI * .8, Math.PI * 1.2, 0);
        TOP.forEach((n, i) => {
            const span = share[i] / tot * Math.PI * 2;
            place(n, a, a + span);
            a += span;
        });
    };
    EX = EY = 1;
    RS = 1;
    nodes.forEach(n => {
        if (!isOverlay(n)) delete n.ang;
    });
    plan();
    all();
    for (let pass = 0; pass < 6; pass++) {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        nodes.forEach(n => {
            if (isOverlay(n) || n.minor || n.hx == null) return;
            const hw = Math.max(n.r, (n.lw || 0) / 2);
            x0 = Math.min(x0, n.hx - hw);
            x1 = Math.max(x1, n.hx + hw);
            y0 = Math.min(y0, n.hy - n.r);
            y1 = Math.max(y1, n.hy + n.r + fontPx(n) * 1.4);
        });
        const want = A.w / A.h / Math.max(.2, (x1 - x0) / Math.max(1, y1 - y0));
        EX = Math.min(1.6, Math.max(.4, EX * Math.sqrt(want)));
        EY = 1 / EX;
        plan();
        all();
    }
    nodes.forEach(n => {
        if (isOverlay(n)) return;
        if (n.hx == null) {
            n.hx = n.x;
            n.hy = n.y;
        }
    });
}

let hoverGroup = null, hoverGroupT = 0;

const groupOf = n => !n ? null : n.minor ? n.up : n.type === "project" ? n.id : n.type === "child" ? n.up : null;

function unfolded() {
    const E = new Set, now = performance.now();
    E.all = !STILL && cam.k > fitK * 1.6;
    if (hoverNode && !isOverlay(hoverNode)) {
        hoverGroup = groupOf(hoverNode);
        hoverGroupT = now;
    }
    if (hoverGroup && now - hoverGroupT < 700 && !CROWD.has(hoverGroup) && !CROWD_SUBS.has(hoverGroup)) E.add(hoverGroup);
    if (panelNode && byId[panelNode.id] === panelNode) E.add(groupOf(panelNode));
    if (LEAFMAP && byId[LEAF]) E.add(groupOf(byId[LEAF]));
    if (!dayLit()) SEARCH.hits.forEach(n => {
        if (byId[n.id] === n) E.add(groupOf(n));
    });
    return E;
}

const showLabel = n => isOverlay(n) || !!n.lab;

const shortLabel = s => window.nsShortLabel(s);

let tipNode = null, tipAt = 0;

const TIP_MS = 4e3;

const fullShown = n => n === hoverNode || n === tipNode && Date.now() - tipAt < TIP_MS;

function txtOf(n) {
    const L = n.label || "";
    if (n.shortOf !== L) {
        n.shortOf = L;
        n.short = shortLabel(L);
    }
    return fullShown(n) ? L : n.short;
}

let measureCtx = null;

function measure(n) {
    measureCtx ||= document.createElement("canvas").getContext("2d");
    measureCtx.font = fontOf(n);
    return measureCtx.measureText(txtOf(n)).width;
}

function tierOf(n, home) {
    if (n.type === "hub") return 0;
    if (STG) {
        const t = STG.tier(n);
        if (t != null) return t;
    }
    if (n.type === "project" && n.minor) return 5;
    if (n.type === "project" && n.status === "dormant" && (STILL || isMobile())) return 4;
    if (n.type === "project") return n.sub ? 2 : 1;
    if (n.kind === "code" && n.depth === 1 && n.up && String(n.id) === "code-" + n.up) return 2;
    if (n.status === "needs-you" || n.status === "working" || n.pin || n.live) return 3;
    if (!home && !STILL && (agentsAt()[n.id] || []).length) return 3;
    return n.minor ? 5 : 4;
}

function labRect(n, pos, x, y) {
    if (pos[1] > "1" && pos[1] < "5") {
        const B = labRect(n, pos[0] + (pos[2] || ""), x, y), d = (pos[0] === "b" ? 1 : -1) * (fontPx(n) * 1.18 + 2) * (pos[1] - 1);
        return {
            ...B,
            pos: pos,
            t: B.t + d,
            b: B.b + d
        };
    }
    const R0 = n.r + (LEAFMAP && n.id === LEAF ? 9 : 0) + (PUBLIC && (agentsAt()[n.id] || []).length ? 9 : 0);
    const w = n.lw || txtOf(n).length * 6, h = fontPx(n) * 1.18, g = n.type === "hub" ? 8 : 5;
    if (pos === "b") return {
        pos: pos,
        al: "center",
        l: x - w / 2,
        r: x + w / 2,
        t: y + R0 + g,
        b: y + R0 + g + h,
        tx: x
    };
    if (pos === "a") {
        const t = y - R0 - g - h - (n.type === "project" ? 5 : 2);
        return {
            pos: pos,
            al: "center",
            l: x - w / 2,
            r: x + w / 2,
            t: t,
            b: t + h,
            tx: x
        };
    }
    if (pos === "a>" || pos === "b>" || pos === "a<" || pos === "b<") {
        const B = labRect(n, pos[0], x, y), right = pos[1] === ">";
        return right ? {
            ...B,
            pos: pos,
            al: "left",
            l: x - n.r,
            r: x - n.r + w,
            tx: x - n.r
        } : {
            ...B,
            pos: pos,
            al: "right",
            l: x + n.r - w,
            r: x + n.r,
            tx: x + n.r
        };
    }
    if (pos === "R") return {
        pos: pos,
        al: "left",
        l: x + R0 + g,
        r: x + R0 + g + w,
        t: y - h / 2,
        b: y + h / 2,
        tx: x + R0 + g
    };
    return {
        pos: pos,
        al: "right",
        l: x - R0 - g - w,
        r: x - R0 - g,
        t: y - h / 2,
        b: y + h / 2,
        tx: x - R0 - g
    };
}

const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

function sidesOf(n, x, y) {
    if (STG && STG.under(n)) return [ "b", "a", x >= 0 ? "R" : "L", x >= 0 ? "L" : "R" ];
    const sideSub = n.type === "project" && n.sub && n.ang != null && Math.abs(Math.cos(n.ang)) > .42;
    if (n.type === "hub" || n.type === "project" && !sideSub) return [ "b", "a", x >= 0 ? "R" : "L", x >= 0 ? "L" : "R" ];
    const c = Math.cos(n.ang || 0), s = Math.sin(n.ang || 0), out = c >= 0 ? "R" : "L", inn = c >= 0 ? "L" : "R";
    if (Math.abs(c) > .42) return [ out, s >= 0 ? "b" : "a", s >= 0 ? "a" : "b", inn ];
    return s >= 0 ? [ "b", out, inn, "a" ] : [ "a", out, inn, "b" ];
}

function capWidth(n) {
    let w = STG ? STG.lineW(n) : 0;
    if (n.live && DATA.location && DATA.location.place) w = Math.max(w, (16 + DATA.location.place.split(",")[0].length) * 5.2);
    return w;
}

function capLines(n) {
    let k = STG && STG.line(n) ? 1 : 0;
    if (n.live && DATA.location && DATA.location.fresh && !STILL) k++;
    return k;
}

const LABMEM = new Map;

let LABSIG = "";

const LAB_KEEP = 60;

const tie = (n, R, x, y) => {
    if (!(R.pos[1] > "1" && R.pos[1] < "5")) return null;
    const up = R.pos[0] === "a", t = up ? R.b + 1 : y + n.r + 4, b = up ? y - n.r - 4 : R.t - 2;
    return b > t ? {
        l: x - 1.5,
        r: x + 1.5,
        t: t,
        b: b
    } : null;
};

const LABFIRST = new Map, LABKEPT = new Map, LABMAX = 400;

let LABTRY = 0, LABKEY = "";

function labMemCheck(vis, z) {
    const sig = (ROOT || "") + "|" + (z < 1.3 ? 0 : z < 1.6 ? 1 : 2) + "|" + vis.map(n => n.id).sort().join(",");
    if (sig !== LABSIG || STG && STG.moving()) {
        LABSIG = sig;
        LABMEM.clear();
        if (PUBLIC) {
            LABFIRST.clear();
            LABTRY = 0;
            LABKEY = sig + vis.map(n => [ Math.round(n.hx), Math.round(n.hy), Math.round(n.lw || 0) ]).join(";");
            const k = LABKEPT.get(LABKEY);
            if (k) {
                LABTRY = k.n;
                k.first.forEach((v, id) => LABFIRST.set(id, v));
            }
        }
    }
}

function placeLabels(forced, home) {
    const z = home ? 1 : cam.k / (fitK || 1);
    const pos = n => home ? [ n.hx, n.hy ] : [ n.x, n.y ];
    const vis = nodes.filter(n => !isOverlay(n) && (home ? !n.minor : vaOf(n) > .5));
    if (!home) labMemCheck(vis, z);
    const remember = !home && !(forced && forced.size) && !(PUBLIC && vis.some(n => Math.abs(n.x - n.hx) + Math.abs(n.y - n.hy) > 1));
    const obst = [];
    vis.forEach(n => {
        const [x, y] = pos(n), m = n.r + (PUBLIC ? (agentsAt()[n.id] || []).length ? 8 : 4 : 2);
        obst.push({
            l: x - m,
            r: x + m,
            t: y - m,
            b: y + m,
            id: n.id
        });
        if (!home && n.sat) obst.push({
            ...n.sat,
            id: n.id
        });
        if (!home && herOn(n.id) && !(STILL && n.type === "child")) obst.push({
            l: x - 32,
            r: x + 32,
            t: y - n.r - 30,
            b: y - n.r - 12,
            id: "her"
        });
    });
    if (!home) nodes.forEach(n => {
        if (isOverlay(n)) {
            const w = txtOf(n).length * 3;
            obst.push({
                l: n.x - Math.max(n.r, w),
                r: n.x + Math.max(n.r, w),
                t: n.y - n.r,
                b: n.y + n.r + 18,
                id: n.id
            });
        }
    });
    const want = vis.map(n => {
        let t = tierOf(n, home);
        if (STILL && t >= 4) t = 99; else if (t === 4 && z < 1.3 && isMobile() && !ROOT) t = 99; else if (t === 5 && z < 1.6) t = 99;
        if (forced && forced.has(n.id)) t = forced.get(n.id);
        return [ t, n ];
    }).filter(([t, n]) => t < 99 && !bareHides(n)).sort((a, b) => a[0] - b[0] || (PUBLIC ? (LABFIRST.get(b[1].id) || 0) - (LABFIRST.get(a[1].id) || 0) : 0) || b[1].r - a[1].r);
    const placed = [], out = new Map;
    const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    for (const [t, n] of want) {
        const [x, y] = pos(n), caps = home ? 0 : capLines(n), cw = caps ? capWidth(n) : 0;
        const rect = side => {
            const R = labRect(n, side, x, y);
            if (!caps) return R;
            if (side[0] === "b") {
                R.cap = {
                    l: Math.min(R.l, x - cw / 2),
                    r: Math.max(R.r, x + cw / 2),
                    t: R.b,
                    b: R.b + caps * 13
                };
            } else R.cap = {
                l: x - cw / 2,
                r: x + cw / 2,
                t: y + n.r + 5,
                b: y + n.r + 5 + caps * 13
            };
            return R;
        };
        const sides = sidesOf(n, x, y);
        for (const v of [ "a", "b" ]) if (sides.includes(v)) sides.push(v + ">", v + "<");
        if (caps) sides.sort((a, b) => (a === "b" ? -1 : 0) - (b === "b" ? -1 : 0));
        const prev = home ? undefined : LABMEM.get(n.id);
        if (prev && sides.includes(prev)) {
            sides.splice(sides.indexOf(prev), 1);
            sides.unshift(prev);
        }
        let best = null, bestA = 1e12;
        for (const side of sides) {
            const R = rect(side), parts = R.cap ? [ R, R.cap ] : [ R ];
            const A = parts.reduce((s, Q) => s + placed.reduce((u, p) => u + 2 * area(p, Q), 0) + obst.reduce((u, o) => u + (o.id !== n.id ? area(o, Q) : 0), 0), STG && !home ? STG.stray(n, R) : 0);
            if (A < bestA) {
                best = R;
                bestA = A;
            }
            if (!A || side === prev && A <= LAB_KEEP) break;
        }
        if (PUBLIC && t !== -2) {
            const strays = Q => {
                if (Q.pos === "L" || Q.pos === "R") return false;
                const mx = (Q.l + Q.r) / 2, my = (Q.t + Q.b) / 2, me = Math.hypot(x - mx, y - my) - n.r;
                return vis.some(q => {
                    if (q === n) return false;
                    const [qx, qy] = pos(q);
                    return Math.hypot(qx - mx, qy - my) - q.r < me;
                });
            };
            if (bestA > 3 || tierOf(n, home) > 1 && strays(best)) {
                let low = 1e12;
                [ ...sides, "b2", "a2", "b2>", "b2<", "a2>", "a2<", "b3", "a3", "b3>", "b3<", "a3>", "a3<", ...LABTRY > 200 ? [ "b4", "a4", "b4>", "b4<", "a4>", "a4<" ] : [] ].forEach((side, i) => {
                    const R = rect(side), T = LABTRY >= LABMAX ? null : tie(n, R, x, y), A = placed.reduce((u, p) => u + 2 * area(p, R) + (T ? 2 * area(p, T) : 0), 0) + obst.reduce((u, o) => u + (o.id !== n.id ? area(o, R) : 0), 0);
                    const c = A * 4 + (A > 3 ? 500 : 0) + (side[1] > "1" && side[1] < "5" ? 60 : strays(R) ? 90 : 0) + i * 3 - (side === prev ? 25 : 0);
                    if (c < low) {
                        low = c;
                        best = R;
                        bestA = A;
                    }
                });
            }
        }
        if (STG && !home && t !== -2 && bestA > 3 && tierOf(n, home) < 2) {
            const cost = Q => STG.stray(n, Q) + (Q.cap ? [ Q, Q.cap ] : [ Q ]).reduce((s, B) => s + placed.reduce((u, p) => u + 2 * area(p, B), 0) + obst.reduce((u, o) => u + (o.id !== n.id ? area(o, B) : 0), 0), 0);
            const q = STG.nudge(sides, rect, cost) || (STG.atWork(n) ? STG.nudge(sides.filter(v => v[0] !== "b"), v => {
                const R = rect(v);
                delete R.cap;
                return R;
            }, cost) : null);
            if (q) {
                best = q;
                bestA = 0;
            } else if (placed.some(p => [ best, best.cap ].some(B => B && area(p, B) > 3))) {
                if (remember) LABMEM.delete(n.id);
                continue;
            }
        }
        if (bestA > (prev && best && best.pos === prev ? LAB_KEEP : PUBLIC && LABTRY >= LABMAX ? 20 : 3) && !(t === -2 || tierOf(n, home) <= 1 || n.status === "needs-you")) best = null;
        if (best) {
            placed.push(best);
            if (best.cap) placed.push(best.cap);
            const T = PUBLIC && tie(n, best, x, y);
            if (T) placed.push(T);
            out.set(n, best);
        }
        if (remember) LABMEM.set(n.id, best ? best.pos : null);
    }
    if (PUBLIC && remember) {
        const miss = want.filter(([, n]) => !n.minor && !out.has(n));
        if (miss.length && LABTRY < LABMAX) {
            LABTRY++;
            LABMEM.clear();
            if (LABTRY < 20) miss.forEach(([, n]) => LABFIRST.set(n.id, (LABFIRST.get(n.id) || 0) + 1)); else {
                let r = LABTRY * 7919;
                for (const [, n] of want) {
                    r = r * 1103515245 + 12345 & 2147483647;
                    LABFIRST.set(n.id, r / 2147483647);
                }
            }
            return placeLabels(forced, home);
        }
        if (LABTRY && !LABKEPT.has(LABKEY)) {
            if (LABKEPT.size > 40) LABKEPT.clear();
            LABKEPT.set(LABKEY, {
                n: LABTRY,
                first: new Map(LABFIRST)
            });
        }
    }
    return out;
}

async function loadData() {
    if (CLOUD) await Promise.race([ macKnown, new Promise(r => setTimeout(r, 3e3)) ]);
    try {
        const d = await (CLOUD ? fetchLive() : fetchMapData());
        if (d) DATA = foldHidden(d);
    } catch {}
    if (STAGES) await loadStages();
    await Promise.race([ fetchHere(), new Promise(r => setTimeout(r, 1500)) ]);
    if (!PUBLIC) {
        if (window.nsPulse && !CLOUD) nsPulse([ "location" ], () => fetchHere(), {
            minGapMs: 15e3,
            fallbackMs: 6e4
        }); else setInterval(fetchHere, 6e4);
    }
    if (DATA.cloud) tick(`<b>north-star</b> · from the Mac ${ago(DATA.cloud.pushedAt)}`);
    buildGraph(DATA);
    renderChrome();
    if (!PUBLIC && !CLOUD) {
        loadResults();
        const live = () => {
            renderChrome();
            loadResults();
        };
        if (window.nsPulse) nsPulse([ "state" ], live, {
            minGapMs: 2e4,
            fallbackMs: 6e4
        }); else setInterval(live, 6e4);
    }
    window.nsReady = true;
    window.nsMapData = () => DATA;
}

function bendOf(l) {
    const mx = (l.s.x + l.t.x) / 2, my = (l.s.y + l.t.y) / 2, len = Math.hypot(l.t.x - l.s.x, l.t.y - l.s.y), m = Math.hypot(mx, my);
    if (m < 1) return [ mx - (l.t.y - l.s.y) * .2, my + (l.t.x - l.s.x) * .2 ];
    return [ mx + mx / m * len * .22, my + my / m * len * .22 ];
}

window.nsLayout = () => {
    const on = n => isOverlay(n) || vaOf(n) > .5;
    return {
        nodes: nodes.filter(on),
        links: links.filter(l => on(l.s) && on(l.t)),
        cam: cam,
        W: W,
        H: H,
        DPR: DPR,
        details: DETAILS,
        fontOf: fontOf,
        fontPx: fontPx,
        showLabel: showLabel,
        bend: bendOf,
        ready: !!window.nsReady
    };
};

const canvas = document.getElementById("map");

const ctx = canvas.getContext("2d");

let W = 0, H = 0, DPR = 1;

let cam = {
    x: 0,
    y: 0,
    k: 1
};

let hoverNode = null, dragNode = null, panning = false, moved = false;

let saver = false;

const isMobile = () => W < 700;

function setGravity() {
    if (!nodes.length) return;
    nodes.forEach(n => {
        if (!isOverlay(n)) n.lw = measure(n);
    });
    layoutHomes();
}

function avail() {
    if (MINI) return {
        top: 10,
        bot: 10,
        side: 8,
        rx: 0,
        w: Math.max(50, W - 16),
        h: Math.max(50, H - 20)
    };
    if (WALL) {
        const cr = document.getElementById("nsCrumbs");
        const top = cr && !cr.hidden ? cr.getBoundingClientRect().bottom + 10 : 16, bot = 130;
        return {
            top: top,
            bot: bot,
            side: 16,
            rx: 0,
            w: Math.max(50, W - 32),
            h: Math.max(50, H - top - bot)
        };
    }
    const bar = document.getElementById("topbar"), tk = document.getElementById("ticker");
    const clock = document.querySelector(".saver-clock .sub"), cap = document.getElementById("stillCap");
    let top = saver ? (clock ? clock.getBoundingClientRect().bottom : 90) + 16 : (bar ? bar.offsetHeight : 60) + 8;
    let bot = saver ? 24 : (tk ? tk.offsetHeight : 34) + 52;
    if (!saver && !STILL) for (const ab of document.querySelectorAll(".askbar, #repoChip, .ns-time")) {
        const r = ab.getBoundingClientRect(), cs = getComputedStyle(ab);
        if (r.height > 0 && cs.display !== "none" && +cs.opacity > .05) bot = Math.max(bot, Math.round(canvas.getBoundingClientRect().bottom - r.top) + 8);
    }
    let side = isMobile() ? 6 : 16;
    const crumbs = document.getElementById("nsCrumbs");
    if (!saver && !STILL && crumbs && !crumbs.hidden) {
        top = Math.max(top, crumbs.getBoundingClientRect().bottom + 10);
        bot = 20;
    }
    const lc = document.getElementById("leafCap");
    if (LEAFMAP && lc && !lc.hidden && !saver && !STILL) bot = Math.max(bot, lc.offsetHeight + 28);
    let rx = 0;
    if (DOC && !saver && !STILL) {
        if (PUBLIC ? W <= 640 : isMobile()) bot = Math.round(H * .58) + 12; else rx = Math.round(W / 2);
    }
    if (panelRx && !saver && !STILL) rx = Math.max(rx, panelRx);
    if (saverCalOn() && document.body.classList.contains("saver-cal-on")) rx = saverCalW();
    if (STILL) {
        top = H * LOCKTOP;
        side = 8;
        const sg = document.getElementById("stillGlance");
        if (sg && !sg.hidden && sg.offsetHeight) top = sg.getBoundingClientRect().bottom + 10;
        const ct = cap && cap.offsetHeight ? cap.getBoundingClientRect().top : H * .72;
        bot = H - ct + 8;
    }
    return {
        top: top,
        bot: bot,
        side: side,
        rx: rx,
        w: Math.max(50, W - side * 2 - rx),
        h: Math.max(50, H - top - bot)
    };
}

function resize() {
    DPR = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    setGravity();
    fitAll();
}

window.addEventListener("resize", resize);

let BORN = null;

const unborn = n => {
    if (!BORN || n.type === "hub" || isOverlay(n)) return false;
    for (let k = n, i = 0; k && k.type !== "hub" && i < 8; k = byId[k.up], i++) {
        const c = BORN.created[k.id];
        if (c && c > BORN.day) return true;
    }
    return false;
};

window.nsBorn = (created, day) => {
    BORN = day ? {
        created: created || {},
        day: day
    } : null;
};

let DAYHITS = null;

const dayLit = () => !!DAYHITS && SEARCH.hits === DAYHITS && DAYHITS.length > 0;

const drawnFor = id => {
    let k = id;
    for (let i = 0; k && i < 16; i++) {
        const n = byId[k];
        if (n && !n.minor) return n;
        k = upOf(k);
    }
    return null;
};

window.nsLight = ids => {
    if (PUBLIC) {
        SEARCH.q = "";
        SEARCH.hits = DAYHITS = [ ...new Set((ids || []).map(drawnFor).filter(Boolean)) ];
        return;
    }
    const s = new Set(ids || []);
    SEARCH.q = "";
    SEARCH.hits = Object.values(FULL.e).filter(e => s.has(e.id)).map(e => byId[e.id] || e);
};

function step() {
    const E = unfolded(), AT = agentsAt();
    for (const n of nodes) {
        if (isOverlay(n)) continue;
        const nb = unborn(n);
        n.vt = !nb && (!n.minor || E.all || E.has(n.up) || !STILL && !saver && (AT[n.id] || []).length) ? 1 : 0;
        const up = n.minor || nb ? byId[n.up] : null;
        const tx = n.vt || !up ? n.hx : up.x, ty = n.vt || !up ? n.hy : up.y;
        if (n !== dragNode) {
            n.x += (tx - n.x) * .2;
            n.y += (ty - n.y) * .2;
            if (Math.abs(tx - n.x) < .05) n.x = tx;
            if (Math.abs(ty - n.y) < .05) n.y = ty;
        }
        n.va += (n.vt - n.va) * .2;
        if (Math.abs(n.vt - n.va) < .01) n.va = n.vt;
    }
    const OV = nodes.filter(isOverlay);
    if (!OV.length) return;
    for (const a of OV) {
        for (const b of nodes) {
            if (a === b || vaOf(b) < .5) continue;
            let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
            if (d2 < 1) {
                dx = .7;
                dy = .7;
                d2 = 1;
            }
            const d = Math.sqrt(d2), f = (isOverlay(b) ? 900 : 1600) / d2;
            a.vx += dx / d * f;
            a.vy += dy / d * f;
        }
    }
    links.forEach(l => {
        if (!l.overlay) return;
        const rest = l.rest || 110, dx = l.t.x - l.s.x, dy = l.t.y - l.s.y, d = Math.max(1, Math.hypot(dx, dy)), f = (d - rest) * .02;
        if (isOverlay(l.s)) {
            l.s.vx += dx / d * f;
            l.s.vy += dy / d * f;
        }
        if (isOverlay(l.t)) {
            l.t.vx -= dx / d * f;
            l.t.vy -= dy / d * f;
        }
    });
    OV.forEach(n => {
        n.vx -= n.x * 8e-4;
        n.vy -= n.y * 8e-4;
        if (n === dragNode) {
            n.vx = 0;
            n.vy = 0;
            return;
        }
        n.vx *= .82;
        n.vy *= .82;
        n.x += n.vx;
        n.y += n.vy;
    });
}

function fitAll() {
    if (!nodes.length) return;
    const c = fitCam();
    cam.k = c.k;
    fitK = cam.k;
    cam.x = c.x;
    cam.y = c.y;
}

function fitCam() {
    return STG ? STG.fit(fitCamMap) : fitCamMap();
}

function fitCamMap() {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    const boxes = [];
    const grow = (l, r, t, b) => {
        minX = Math.min(minX, l);
        maxX = Math.max(maxX, r);
        minY = Math.min(minY, t);
        maxY = Math.max(maxY, b);
        boxes.push([ l, r, t, b ]);
    };
    nodes.forEach(n => {
        if (isOverlay(n) || n.minor) return;
        const m = n.r + 9;
        grow(n.hx - m, n.hx + m, n.hy - m, n.hy + m);
    });
    for (const [n, R] of placeLabels(null, true)) if (!bareHides(n)) grow(R.l, R.r, R.t, R.b);
    if (STILL && STILL_LAB) for (const [n, R] of STILL_LAB) if (!bareHides(n)) {
        const dx = n.hx - n.x, dy = n.hy - n.y;
        grow(R.l + dx, R.r + dx, R.t + dy, R.b + dy);
    }
    nodes.forEach(n => {
        if (!isOverlay(n)) return;
        const w = Math.max(n.r, txtOf(n).length * 3.1);
        grow(n.x - w, n.x + w, n.y - n.r, n.y + n.r + 16);
    });
    const A = avail(), cap = ROOT ? 1.5 : 2.4;
    const fit = (l, t, w, h) => {
        const k = Math.min(w / (maxX - minX), h / (maxY - minY), cap);
        return {
            k: k,
            x: l + w / 2 - W / 2 - (minX + maxX) / 2 * k,
            y: t + h / 2 - H / 2 - (minY + maxY) / 2 * k
        };
    };
    let c = fit(A.side, A.top, A.w, A.h);
    const lg = document.querySelector(".legend"), cv = canvas.getBoundingClientRect();
    const lr = lg && !saver && !STILL && !MINI && getComputedStyle(lg).display !== "none" ? lg.getBoundingClientRect() : null;
    if (lr && lr.width > 0 && lr.height > 0) {
        const L = {
            l: lr.left - cv.left - 6,
            r: lr.right - cv.left + 6,
            t: lr.top - cv.top - 6,
            b: lr.bottom - cv.top + 6
        };
        const under = q => boxes.some(([l, r, t, b]) => {
            const sl = W / 2 + q.x + l * q.k, sr = W / 2 + q.x + r * q.k, st = H / 2 + q.y + t * q.k, sb = H / 2 + q.y + b * q.k;
            return sl < L.r && sr > L.l && st < L.b && sb > L.t;
        });
        if (under(c)) {
            const mx = (minX + maxX) / 2, my = (minY + maxY) / 2, cx0 = c.x + mx * c.k, cy0 = c.y + my * c.k, x1 = W - A.side - (A.rx || 0);
            let best = null;
            for (let sc = .98; sc >= .6 && !best; sc -= .02) {
                const k = c.k * sc, l0 = W / 2 + cx0 + (minX - mx) * k, r0 = W / 2 + cx0 + (maxX - mx) * k, t0 = H / 2 + cy0 + (minY - my) * k;
                const dxMax = x1 - r0, dyMax = t0 - A.top;
                for (let dx = 0; dx <= dxMax && !best; dx += 6) for (let dy = 0; dy <= dyMax && !best; dy += 6) {
                    const q = {
                        k: k,
                        x: cx0 - mx * k + dx,
                        y: cy0 - my * k - dy
                    };
                    if (l0 + dx >= A.side - 1 && !under(q)) best = q;
                }
            }
            if (best) c = best;
        }
    }
    return c;
}

const STILL = new URLSearchParams(location.search).get("still") === "1";

let STILL_LAB = null;

const LOCKTOP = (() => {
    const v = parseFloat(new URLSearchParams(location.search).get("locktop"));
    return v >= .2 && v <= .5 ? v : .27;
})();

const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

let t0 = performance.now();

function drawStar(cx, cy, spikes, outerR, innerR) {
    let rot = Math.PI / 2 * 3, x = cx, y = cy;
    const stepA = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
        x = cx + Math.cos(rot) * outerR;
        y = cy + Math.sin(rot) * outerR;
        ctx.lineTo(x, y);
        rot += stepA;
        x = cx + Math.cos(rot) * innerR;
        y = cy + Math.sin(rot) * innerR;
        ctx.lineTo(x, y);
        rot += stepA;
    }
    ctx.lineTo(cx, cy - outerR);
    ctx.closePath();
}

const CALM = STILL || window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

function blueprint(n, t, a) {
    const r = n.r, big = n.type === "project";
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = "#FFF";
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, 7);
    ctx.fill();
    ctx.clip();
    const g = big ? 4.2 : 3.4;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = .6;
    ctx.globalAlpha = a * .26;
    ctx.beginPath();
    for (let d = -r; d <= r; d += g) {
        ctx.moveTo(n.x + d, n.y - r);
        ctx.lineTo(n.x + d, n.y + r);
        ctx.moveTo(n.x - r, n.y + d);
        ctx.lineTo(n.x + r, n.y + d);
    }
    ctx.stroke();
    ctx.globalAlpha = a * .55;
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(n.x - r, n.y);
    ctx.lineTo(n.x + r, n.y);
    ctx.moveTo(n.x, n.y - r);
    ctx.lineTo(n.x, n.y + r);
    ctx.stroke();
    if (!CALM) {
        const ph = ((t * .14 + (n.x + n.y) * .0013) % 1 + 1) % 1, cx = n.x - r * 2 + ph * r * 4;
        const gr = ctx.createLinearGradient(cx - r * .7, n.y - r, cx + r * .7, n.y + r);
        gr.addColorStop(0, "rgba(255,255,255,0)");
        gr.addColorStop(.5, "rgba(255,255,255,0.85)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = a;
        ctx.fillStyle = gr;
        ctx.fillRect(n.x - r, n.y - r, r * 2, r * 2);
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = "#000";
    ctx.setLineDash([]);
    ctx.lineWidth = big ? 1.3 : 1.1;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, 7);
    ctx.stroke();
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r + (big ? 3.4 : 2.8), 0, 7);
    ctx.stroke();
    ctx.restore();
}

const WAIT_C = "#B7791F";

function queueGlyph(n, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = "rgba(0,0,0,.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r + 4, 0, 7);
    ctx.stroke();
    const s = n.type === "project" ? 1.2 : n.minor ? .75 : 1, cx = n.x + n.r * .72, cy = n.y - n.r * .72, g = 3.4 * s;
    ctx.fillStyle = "#FFF";
    ctx.beginPath();
    ctx.arc(cx, cy, 6.2 * s, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#000";
    for (const k of [ -1, 0, 1 ]) {
        ctx.beginPath();
        ctx.arc(cx + k * g, cy, 1.25 * s, 0, 7);
        ctx.fill();
    }
    ctx.restore();
}

function waitGlyph(n, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.setLineDash([ 3, 3 ]);
    ctx.strokeStyle = WAIT_C;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r + 4, 0, 7);
    ctx.stroke();
    ctx.setLineDash([]);
    const s = n.type === "project" ? 1.2 : n.minor ? .75 : 1, w = 7 * s, h = 9 * s, cx = n.x + n.r * .72, cy = n.y - n.r * .72;
    ctx.fillStyle = "#FFF";
    ctx.beginPath();
    ctx.arc(cx, cy, h * .72, 0, 7);
    ctx.fill();
    ctx.fillStyle = WAIT_C;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - h / 2);
    ctx.lineTo(cx + w / 2, cy - h / 2);
    ctx.lineTo(cx + w * .08, cy);
    ctx.lineTo(cx + w / 2, cy + h / 2);
    ctx.lineTo(cx - w / 2, cy + h / 2);
    ctx.lineTo(cx - w * .08, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function planGlyph(n) {
    const s = n.type === "project" ? 1.25 : n.minor ? .8 : 1, w = 8 * s, h = 10 * s, f = 3 * s;
    const x = n.x + n.r * .72 - w / 2, y = n.y - n.r * .72 - h / 2;
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineJoin = "round";
    ctx.fillStyle = "#FFF";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - f, y);
    ctx.lineTo(x + w, y + f);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w - f, y);
    ctx.lineTo(x + w - f, y + f);
    ctx.lineTo(x + w, y + f);
    ctx.stroke();
    ctx.lineWidth = .8;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
        const ly = y + h * (.45 + i * .18);
        ctx.moveTo(x + 1.8 * s, ly);
        ctx.lineTo(x + w - (i === 2 ? 3.4 : 1.8) * s, ly);
    }
    ctx.stroke();
    ctx.restore();
}

function doneGlyph(n) {
    const s = n.type === "project" ? 1.2 : n.minor ? .75 : 1, cx = n.x + n.r * .72, cy = n.y - n.r * .72, h = 4.6 * s;
    ctx.save();
    ctx.globalAlpha = Math.min(1, ctx.globalAlpha * 2.2);
    ctx.setLineDash([]);
    ctx.fillStyle = "#FFF";
    ctx.beginPath();
    ctx.arc(cx, cy, h * 1.25, 0, 7);
    ctx.fill();
    ctx.strokeStyle = DONE_C;
    ctx.lineWidth = 1.5 * s;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - h * .8, cy + h * .05);
    ctx.lineTo(cx - h * .2, cy + h * .62);
    ctx.lineTo(cx + h * .85, cy - h * .6);
    ctx.stroke();
    ctx.restore();
}

function appGlyph(n, onBlack) {
    const w = Math.min(13, n.r * .78), h = w * .78, x = n.x - w / 2, y = n.y - h / 2;
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = onBlack ? STG ? "#FFF" : "#BDBDBD" : "#8C8C8C";
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    if (!onBlack) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
    }
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.moveTo(x, y + h * .3);
    ctx.lineTo(x + w, y + h * .3);
    ctx.stroke();
    ctx.restore();
}

function bareHides(n) {
    return BARE && n.type !== "hub" && !(FULL.e[n.id] && FULL.e[n.id].det && FULL.e[n.id].det.visibility === "public");
}

function labelText(n, color) {
    const L = n.lab;
    if (!L) return;
    if (bareHides(n)) return;
    ctx.font = fontOf(n);
    ctx.textAlign = L.al;
    ctx.textBaseline = "top";
    const T = txtOf(n);
    let X = n.x + L.dx;
    if (T !== n.short) {
        const tw = ctx.measureText(T).width, a = toWorld(0, 0), z = toWorld(W, H), l0 = L.al === "left" ? X : L.al === "right" ? X - tw : X - tw / 2;
        X += Math.max(0, a.x + 4 - l0) - Math.max(0, l0 + tw - (z.x - 4));
    }
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeText(T, X, n.y + L.dy);
    ctx.fillStyle = color;
    ctx.fillText(T, X, n.y + L.dy);
    const w = ctx.measureText(T).width;
    if (Math.abs(w - (n.lw || 0)) > .5) n.lw = w;
}

function satellites(n) {
    const all = n.kids ? [ ...n.kids, ...n.subs || [] ].filter(k => k.minor && vaOf(k) < .5) : [];
    if (!all.length) {
        n.sat = null;
        return;
    }
    const folded = all.filter(k => !k.doneOld), old = STILL || isMobile() && !ROOT ? 0 : all.length - folded.length;
    const R = n.r + 5.5, shown = Math.min(folded.length, 6), out = (n.hx || 0) >= 0 ? 1 : -1, w0 = old ? 64 : 14, two = old && folded.length ? 12 : 0;
    const spot = (side, up, far) => {
        const tx = far ? n.x + side * 6 : n.x + side * (R + 5), ty = far ? up ? n.y - R - 10 - two : n.y + R + 10 : up ? n.y - Math.sin(.3) * R - two : n.y + Math.sin(.3) * R;
        return {
            side: side,
            up: up,
            far: !!far,
            tx: tx,
            ty: ty,
            box: {
                l: side > 0 ? tx : tx - w0,
                r: side > 0 ? tx + w0 : tx,
                t: ty - 6,
                b: ty + two + 6
            }
        };
    };
    const ov = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    const cost = (S, tight) => {
        let A = 0;
        const mD = tight ? 3 : 16, mS = tight ? 2 : 10;
        for (const q of nodes) {
            if (isOverlay(q) || vaOf(q) < .5) continue;
            if (q !== n) {
                const m = q.r + mD;
                A += ov(S.box, {
                    l: q.x - m,
                    r: q.x + m,
                    t: q.y - m,
                    b: q.y + m
                });
                if (q.sat && !q.satMute) A += 2 * ov(S.box, {
                    l: q.sat.l - mS,
                    r: q.sat.r + mS,
                    t: q.sat.t - mS,
                    b: q.sat.b + mS
                });
            }
            const L = q.lab;
            if (L && q.lw) {
                const X = q.x + L.dx, l = L.al === "left" ? X : L.al === "right" ? X - q.lw : X - q.lw / 2, h = fontPx(q) * 1.18;
                A += 2 * ov(S.box, {
                    l: l,
                    r: l + q.lw,
                    t: q.y + L.dy,
                    b: q.y + L.dy + h
                });
            }
        }
        return A;
    };
    const cands = [ spot(out, false), spot(out, true), spot(-out, false), spot(-out, true), spot(out, false, true), spot(out, true, true) ];
    let pick = cands[0], pc = cost(pick);
    for (const c of cands.slice(1)) {
        const k = cost(c);
        if (k < pc - .5) {
            pick = c;
            pc = k;
        }
    }
    const prev = n.satAt && cands.find(c => c.side === n.satAt.side && c.up === n.satAt.up && c.far === n.satAt.far);
    if (prev && prev !== pick && cost(prev) <= pc + 4) pick = prev;
    n.satAt = {
        side: pick.side,
        up: pick.up,
        far: pick.far
    };
    const mute = cost(pick, true) > .5 && !(hoverNode && groupOf(hoverNode) === n.id);
    n.satMute = mute;
    const side = pick.side, c0 = side > 0 ? pick.up ? -.3 : .3 : Math.PI + (pick.up ? .3 : -.3), tx = pick.tx, ty = pick.ty;
    ctx.font = "500 9px JetBrains Mono, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = side > 0 ? "left" : "right";
    if (folded.length) {
        const red = !STG && folded.some(k => k.status === "needs-you"), wait = !STG && !red && folded.some(k => k.status === "waiting");
        ctx.fillStyle = red ? css("--red") || "#D32F2F" : wait ? WAIT_C : "#8C8C8C";
        for (let i = 0; i < shown; i++) {
            const a = c0 + side * (i - (shown - 1) / 2) * .34;
            ctx.beginPath();
            ctx.arc(n.x + Math.cos(a) * R, n.y + Math.sin(a) * R, 1.9, 0, 7);
            ctx.fill();
        }
        ctx.fillStyle = PUBLIC ? "#6E6E6E" : "#8C8C8C";
        if (!mute) ctx.fillText(String(folded.length), tx, ty);
    }
    if (old && !mute) {
        const dy = folded.length ? ty + 12 : ty, cx = tx + side * 3.5;
        ctx.save();
        ctx.strokeStyle = DONE_C;
        ctx.lineWidth = 1.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(cx - 3, dy);
        ctx.lineTo(cx - 1, dy + 2.2);
        ctx.lineTo(cx + 3.2, dy - 2.6);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = DONE_C;
        ctx.fillText(`${all.every(k => !k.doneOld || k.merged) ? "merged" : "done"} · ${old}`, tx + side * 10, dy);
    }
    n.sat = {
        ...pick.box,
        l: Math.min(pick.box.l, side > 0 ? n.x + n.r : pick.box.l),
        r: Math.max(pick.box.r, side > 0 ? pick.box.r : n.x - n.r)
    };
}

function draw() {
    const t = (performance.now() - t0) / 1e3;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2 + cam.x, H / 2 + cam.y);
    ctx.scale(cam.k, cam.k);
    const focus = hoverNode || LEAFMAP && byId[LEAF] || (panelNode && byId[panelNode.id] === panelNode ? panelNode : null);
    const HITS = SEARCH.hits.filter(n => byId[n.id] === n);
    const searchOn = !hoverNode && HITS.length > 0;
    const lit = hoverNode ? [ hoverNode ] : searchOn ? HITS : focus ? [ focus ] : [];
    const near = new Set;
    lit.forEach(f => {
        near.add(f.id);
        links.forEach(l => {
            if (l.s === f) near.add(l.t.id);
            if (l.t === f) near.add(l.s.id);
        });
    });
    const day = searchOn && dayLit();
    if (day) {
        near.clear();
        lit.forEach(f => {
            for (let k = f.id, i = 0; k && i < 16; k = upOf(k), i++) near.add(k);
        });
        near.add(FULL.hub);
    }
    const ownLit = OWNERS_ON() ? window.nsOwners.drawUnder(ctx, {
        calm: !!STG,
        noMarks: !!STG && STG.noMarks(),
        nodes: STG ? nodes.filter(n => !n.extra) : nodes,
        data: DATA,
        isOverlay: isOverlay,
        vaOf: vaOf,
        ring: RING(1),
        cam: cam,
        drawnUp: drawnUp,
        root: ROOT,
        hub: nodes.find(n => n.type === "hub"),
        clear: boxClear
    }) : null;
    if (ownLit && !hoverNode) ownLit.forEach(id => near.add(id));
    const dimOn = !!hoverNode || searchOn || !!ownLit;
    links.forEach(l => {
        const from = STG ? STG.lineFrom(l) : l.s;
        const a = Math.min(vaOf(from), vaOf(l.t));
        if (a < .02) return;
        if (STG && (l.cross || l.vision || l.faint) && !l.overlay && !(dimOn && near.has(l.s.id) && near.has(l.t.id))) return;
        const dim = dimOn && !(near.has(l.s.id) && near.has(l.t.id));
        const lt = l.faint && near.has(l.s.id) && near.has(l.t.id) && !!(focus || searchOn);
        ctx.globalAlpha = a;
        ctx.strokeStyle = dim ? "#F0F0F0" : l.chain ? "#9A9A9A" : l.overlay ? "#8A8A8A" : l.vision ? "#9A9A9A" : l.faint ? lt ? "#9A9A9A" : "#ECECEC" : l.cross ? "#CFCFCF" : STG ? "#BEBEBE" : "#DADADA";
        ctx.lineWidth = l.chain ? 1.5 : l.s.type === "hub" ? 1.6 : l.vision ? 1.3 : l.faint ? 1 : 1.1;
        ctx.setLineDash(l.dash || (l.vision ? [ 6, 5 ] : l.faint ? [ 1.5, 4 ] : l.cross ? [ 4, 5 ] : []));
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        if ((l.cross || l.vision || l.faint) && !l.overlay) {
            const [cx, cy] = bendOf(l);
            ctx.quadraticCurveTo(cx, cy, l.t.x, l.t.y);
        } else ctx.lineTo(l.t.x, l.t.y);
        ctx.stroke();
        ctx.setLineDash([]);
    });
    ctx.globalAlpha = 1;
    const LIVEAT = PUBLIC ? {} : agentsAt();
    [ ...nodes.filter(n => !LIVEAT[n.id]), ...nodes.filter(n => LIVEAT[n.id]) ].forEach(n => {
        const va = vaOf(n);
        if (va < .02) return;
        const dim = dimOn && !near.has(n.id);
        ctx.globalAlpha = (dim ? .22 : 1) * va;
        if (n.type === "hub") {
            ctx.fillStyle = "#000";
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.r, 0, 7);
            ctx.fill();
            ctx.fillStyle = "#FFF";
            if (window.NSStar) NSStar.fill(ctx, n.x, n.y, n.r * 1.56); else {
                drawStar(n.x, n.y, 5, n.r * .52, n.r * .22);
                ctx.fill();
            }
        } else if (n.type === "intent" || n.type === "agent") {
            if (n.type === "intent" && /^(done|dismissed|closed)$/.test(n.status || "")) return;
            window.drawOverlayNode(ctx, n, t, dim);
        } else if (STG) {
            const f = STG.dot(n, !!LIVEAT[n.id], dim, va);
            ctx.globalAlpha = (dim ? .22 : 1) * va;
            if (n.r >= 8 && f !== "done" && (DETAILS[n.id] || {}).app) appGlyph(f === "waiting" ? {
                x: n.x + n.r,
                y: n.y + n.r * .7,
                r: n.r * .8
            } : n, f === "working");
            if (n.live && DATA.location && DATA.location.fresh) youAreHere(n, t);
        } else if (n.type === "project" || n.owned) {
            const lw = liveWord(n, LIVEAT[n.id]), st = statusNow(n, LIVEAT[n.id]);
            if (lw === "research") {
                ctx.save();
                ctx.strokeStyle = "#000";
                ctx.lineWidth = 1.4;
                ctx.setLineDash([ 2, 3.5 ]);
                ctx.lineDashOffset = -t * 12;
                ctx.beginPath();
                ctx.arc(n.x, n.y, n.r + 5, 0, 7);
                ctx.stroke();
                ctx.restore();
            } else if (lw) {
                const p = (Math.sin(t * 2.4 + n.x) + 1) / 2;
                ctx.strokeStyle = `rgba(0,0,0,${.25 * (1 - p)})`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(n.x, n.y, n.r + 4 + p * 7, 0, 7);
                ctx.stroke();
            }
            const dormant = n.status === "dormant";
            const plan = n.stage === "plan" && !dormant;
            const planned = !plan && (n.planned || n.status === "planned");
            const done = !!n.done && !dormant;
            const a0 = (dim ? .22 : 1) * va;
            ctx.globalAlpha = a0 * (dormant ? .32 : done ? .42 : 1);
            const agentOn = !!LIVEAT[n.id] && !dormant;
            ctx.fillStyle = agentOn ? "#000" : "#FFF";
            ctx.strokeStyle = dormant ? "#BBB" : planned || done ? "#9A9A9A" : "#000";
            ctx.lineWidth = n.type === "project" ? n.sub ? 2 : 2.4 : n.minor ? 1.3 : 1.6;
            if (planned) ctx.lineWidth = n.type === "project" ? 1.7 : 1.3;
            if (plan && !agentOn) blueprint(n, t, a0); else {
                ctx.beginPath();
                ctx.arc(n.x, n.y, n.r, 0, 7);
                ctx.fill();
                ctx.stroke();
            }
            {
                const wg = !PUBLIC && !STILL && wghOf(n.id);
                if (wg && wg.goal) {
                    const R = n.r + 3.2;
                    ctx.save();
                    ctx.globalAlpha = a0;
                    ctx.setLineDash([]);
                    ctx.strokeStyle = "#D6D6D6";
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(n.x, n.y, R, 0, 7);
                    ctx.stroke();
                    if (wg.goal.grade != null && wg.goal.grade > 0) {
                        ctx.strokeStyle = "#000";
                        ctx.lineWidth = 2.4;
                        ctx.beginPath();
                        ctx.arc(n.x, n.y, R, -Math.PI / 2, -Math.PI / 2 + Math.max(.04, wg.goal.grade) * Math.PI * 2);
                        ctx.stroke();
                    }
                    ctx.restore();
                }
            }
            if (n.find) {
                ctx.fillStyle = "#555";
                ctx.font = `700 ${Math.round(n.r * 1.15)}px Inter, sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("?", n.x, n.y + .5);
            }
            if (n.kind === "ptype") {
                ctx.fillStyle = "#000";
                for (let k = 0; k < 3; k++) {
                    const a = k * 2.094 - Math.PI / 2 + t * .25;
                    ctx.beginPath();
                    ctx.arc(n.x + Math.cos(a) * n.r * .45, n.y + Math.sin(a) * n.r * .45, 1.5, 0, 7);
                    ctx.fill();
                }
            }
            if (n.kind === "code") {
                const u = n.r * .5;
                ctx.strokeStyle = "#000";
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(n.x - u, n.y);
                ctx.lineTo(n.x - u * .1, n.y);
                ctx.moveTo(n.x - u * .1, n.y - u * .8);
                ctx.lineTo(n.x - u * .1, n.y + u * .8);
                ctx.moveTo(n.x - u * .1, n.y - u * .8);
                ctx.lineTo(n.x + u, n.y - u * .8);
                ctx.moveTo(n.x - u * .1, n.y + u * .8);
                ctx.lineTo(n.x + u, n.y + u * .8);
                ctx.stroke();
            }
            if (!PUBLIC && !BARE && n.r >= 8 && (DETAILS[n.id] || {}).app) appGlyph(n, agentOn);
            if (n.live && DATA.location && DATA.location.fresh) youAreHere(n, t);
            if (done && st !== "working") doneGlyph(n); else if (plan && ![ "working", "needs-you", "waiting" ].includes(st)) planGlyph(n); else if (st === "waiting" && !dormant) waitGlyph(n, a0); else if (st === "queued" && !dormant) queueGlyph(n, a0); else if (st && !dormant) {
                const dc = st === "working" ? "#000" : st === "needs-you" ? css("--red") || "#D32F2F" : st === "done" ? "#999" : "#CCC";
                const dr = n.type === "project" ? 5.2 : n.minor ? 3.2 : 4;
                ctx.fillStyle = dc;
                ctx.beginPath();
                ctx.arc(n.x + n.r * .72, n.y - n.r * .72, dr, 0, 7);
                ctx.fill();
                ctx.strokeStyle = "#FFF";
                ctx.lineWidth = 1.6;
                ctx.stroke();
            }
            {
                const dd = DETAILS[n.id] || {}, rc = !PUBLIC && dd.progress?.record;
                if (rc && (rc.state === "unknown" || rc.attempt?.stalled) || !PUBLIC && dd.gap) {
                    ctx.fillStyle = css("--red") || "#D32F2F";
                    ctx.beginPath();
                    ctx.arc(n.x + n.r * .72, n.y + n.r * .72, 3.4, 0, 7);
                    ctx.fill();
                    ctx.strokeStyle = "#FFF";
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                }
            }
            const owe = n.type === "project" && window.PEOPLE_OWED && window.PEOPLE_OWED[n.id];
            if (owe) {
                const bx = n.x - n.r * .95, by = n.y - n.r * .95, br = 9.5;
                ctx.fillStyle = css("--red") || "#D32F2F";
                ctx.beginPath();
                ctx.arc(bx, by, br, 0, 7);
                ctx.fill();
                ctx.fillStyle = "#FFF";
                ctx.font = "700 11px Inter, sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(String(owe), bx, by + .5);
            }
        } else {
            if (n.done) ctx.globalAlpha *= .45;
            ctx.fillStyle = LIVEAT[n.id] ? "#000" : dim ? "#E5E5E5" : "#999";
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.r, 0, 7);
            ctx.fill();
            if (n.done && !n.minor) doneGlyph(n);
        }
        if (n.type !== "intent" && n.type !== "agent") {
            ctx.globalAlpha = (dim ? .22 : 1) * va;
            satellites(n);
        }
        ctx.globalAlpha = 1;
    });
    if (STG) {
        const RA = resAt();
        for (const n of nodes) if (RA[n.id] && vaOf(n) > .5) STG.news(n, dimOn && !near.has(n.id) ? .22 : 1);
        resTip(hoverNode && !dragNode ? hoverNode : null);
    } else if (!BARE) {
        const RA = PUBLIC ? {} : resAt();
        PILLS = [];
        const pri = n => LIVEAT[n.id] ? 0 : n === hoverNode ? 0 : statusNow(n) === "needs-you" ? 1 : RA[n.id] ? 2 : 3;
        for (const n of nodes.filter(n => (n.type === "project" || n.owned) && !isOverlay(n)).sort((a, b) => pri(a) - pri(b))) {
            const va = vaOf(n);
            if (va < .5) continue;
            const a = (dimOn && !near.has(n.id) ? .22 : 1) * va, rows = LIVEAT[n.id], lw = liveWord(n, rows), st = statusNow(n, rows), rc = RA[n.id];
            const hov = hoverNode === n, dormant = n.status === "dormant";
            if (rc) resultBadge(n, rc, t, a);
            if (lw) statePill(n, lw, lw === "research" ? "research" : "dark", a); else if (st === "needs-you" && !dormant) statePill(n, "needs you", "red", a); else if (rc) statePill(n, "new", "dark", a); else if (hov) {
                const w = n.stage === "plan" && !dormant && ![ "needs-you", "waiting" ].includes(st) ? PUBLIC ? "written plan" : "plan" : n.done ? "done" : PUBLIC && st === "idle" ? "no work shown now" : STATE_WORD[st] || "idle";
                statePill(n, w, w === "waiting" ? "amber" : "light", a);
            }
        }
        resTip(hoverNode && !dragNode ? hoverNode : null);
    }
    drawFlashes();
    const lf = LEAFMAP && byId[LEAF];
    if (lf && vaOf(lf) > .3) {
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(lf.x, lf.y, lf.r + 7, 0, 7);
        ctx.stroke();
        if (!CALM) {
            const p = t * .7 % 1;
            ctx.globalAlpha = .35 * (1 - p);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(lf.x, lf.y, lf.r + 7 + p * 14, 0, 7);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.arc(lf.x, lf.y, Math.max(3, lf.r * .45), 0, 7);
        ctx.fill();
        ctx.restore();
    }
    const pick0 = SEARCH.hits[SEARCH.sel];
    if (!day && pick0 && byId[pick0.id] === pick0 && !hoverNode && vaOf(pick0) > .3) {
        ctx.save();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1.6 / Math.max(.6, cam.k);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(pick0.x, pick0.y, pick0.r + 9, 0, 7);
        ctx.stroke();
        ctx.restore();
    }
    const forced = new Map;
    if (dimOn || focus) near.forEach(id => forced.set(id, -1));
    lit.forEach(f => forced.set(f.id, -2));
    if (day) forced.clear();
    if (!dimOn && focus) {
        forced.clear();
        forced.set(focus.id, -2);
    }
    const L = placeLabels(forced, false);
    if (STILL) STILL_LAB = L;
    if (PUBLIC) for (const [n, R] of L) if (R.pos[1] > "1" && R.pos[1] < "5") {
        const T = tie(n, R, n.x, n.y);
        if (!T) continue;
        const y1 = T.t, y2 = T.b;
        ctx.globalAlpha = (dimOn && !near.has(n.id) ? .22 : 1) * vaOf(n);
        ctx.strokeStyle = "#8A8A8A";
        ctx.lineWidth = .9;
        ctx.beginPath();
        ctx.moveTo(n.x, y1);
        ctx.lineTo(n.x, y2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    nodes.forEach(n => {
        if (isOverlay(n)) return;
        const R = L.get(n);
        n.lab = R ? {
            dx: R.tx - n.x,
            dy: R.t - n.y,
            al: R.al,
            pos: R.pos
        } : null;
    });
    nodes.forEach(n => {
        if (isOverlay(n)) return;
        const va = vaOf(n);
        if (va < .02) return;
        const dim = dimOn && !near.has(n.id);
        if (n.lab) {
            const dormant = n.status === "dormant", plan = n.stage === "plan" && !dormant, planned = !plan && (n.planned || n.status === "planned");
            const box = n.type === "project" || n.owned;
            ctx.globalAlpha = (dim ? .22 : 1) * va * (box ? dormant ? .32 : n.done && !PUBLIC ? .75 : 1 : n.done && !PUBLIC ? .75 : 1);
            const col = n.type === "hub" ? dim ? "#CCC" : "#000" : n.done && !dim ? PUBLIC ? "#757575" : "#9A9A9A" : box ? dim || dormant ? "#BBB" : planned ? "#8A8A8A" : plan ? "#2A2A2A" : "#000" : dim ? "#DDD" : "#666";
            if (STG) {
                ctx.globalAlpha = (dim ? .3 : 1) * va;
                labelText(n, STG.ink(n, dim));
            } else labelText(n, col);
            ctx.globalAlpha = 1;
        }
        if (STG && !dim && va > .5) STG.caption(n);
        if (!dim && va > .5 && (!STG || n === hoverNode)) agentCaption(n, t);
        if (!dim && va > .5) herMark(n, t);
    });
    if (OWNERS_ON()) window.nsOwners.drawOver(ctx, {
        cam: cam,
        mittensPath: MITTENS_PATH,
        calm: !!STG
    });
}

const OWNERS_ON = () => !!window.nsOwners && !PUBLIC && !BARE && (!MINI || SUB) && !STILL && !WALL;

if (SUB_OWNER) addEventListener("load", () => window.nsOwners && window.nsOwners.pin(SUB_OWNER));

function openOwnerPage(folder, name) {
    const id = "osg-ow-" + String(folder).toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (MINI) {
        for (let w = window.parent, i = 0; w && w !== window && i < 3; w = w.parent, i++) {
            try {
                if (w.nsOpenOwner) return w.nsOpenOwner(folder, name);
            } catch {
                break;
            }
            if (w === w.parent) break;
        }
        try {
            window.parent.location.href = "/dot-type.html?dot=" + encodeURIComponent(id) + (window.parent !== window ? "&embed=1" : "");
        } catch {
            window.open("/dot-type.html?dot=" + encodeURIComponent(id), "_blank", "noopener");
        }
        return;
    }
    const el = document.getElementById("docPane");
    if (!el) return;
    const src = "/dot-type.html?dot=" + encodeURIComponent(id) + "&embed=1", fr = el.querySelector("iframe");
    if (el.dataset.src !== src) {
        el.dataset.src = src;
        fr.src = macUrl(src);
    }
    el.querySelector(".doc-title").textContent = name || folder;
    el.querySelector(".doc-cap").textContent = "its goal, the dots it covers, its conversation";
    el.querySelector(".doc-full").href = macUrl("/dot-type.html?dot=" + encodeURIComponent(id));
    if (panel.classList.contains("open")) setDrawer(false);
    const was = DOC;
    DOC = ROOT || id;
    el.classList.add("open");
    el.classList.add("dot-one");
    document.body.classList.add("doc-open");
    if (was !== DOC) {
        setGravity();
        userCam = 0;
        fitAll();
    }
}

window.nsOpenOwner = openOwnerPage;

const underY = n => n.lab && n.lab.pos[0] === "b" ? n.y + n.lab.dy + fontPx(n) * 1.18 + 1 : n.y + n.r + 6;

let AT = {}, atSig = "", atT = 0;

function upIndex(data) {
    const u = {}, hub = data && data.hub && data.hub.id || null, P = data && data.projects || [];
    for (const p of P) {
        u[p.id] = p.parent && p.parent !== p.id ? p.parent : hub;
        for (const c of p.children || []) if (!(c.id in u)) u[c.id] = p.id;
    }
    return u;
}

const upOf = k => FULL.e[k] && FULL.e[k].up || ALL_UP[k] || null;

const drawnUp = id => {
    for (let k = id, i = 0; k && i < 16; k = upOf(k), i++) if (byId[k]) return k;
    return null;
};

window.drawnUp = drawnUp;

const working = n => !!(agentsAt()[n.id] || []).length;

function agentsAt() {
    if (performance.now() - atT < 400) return AT;
    atT = performance.now();
    if (PUBLIC) {
        const at = DATA.activity && DATA.activity.at || {}, sig = JSON.stringify(at) + Object.keys(byId).length;
        if (sig === atSig) return AT;
        atSig = sig;
        AT = {};
        for (const [id, n] of Object.entries(at)) {
            const k = drawnUp(id) || (FULL.e[id] ? id : FULL.hub);
            if (k) (AT[k] ||= []).push(...Array.from({
                length: n
            }, (_, i) => ({
                id: "agent" + i,
                label: "agent"
            })));
        }
        return AT;
    }
    const w = LIVE.workers || [], sig = w.map(x => x.id + x.now).join("|") + Object.keys(byId).length + (saver ? "s" : "");
    if (sig === atSig) return AT;
    atSig = sig;
    AT = {};
    for (const x of w) {
        if (!String(x.kind || "").startsWith("owner-")) continue;
        let id = (DATA.workerAt || {})[x.id] || x.project || null;
        if (id && !FULL.e[id] && id.startsWith("r:")) id = null;
        if (!id && x.kind === "routine" && FULL.e["r:" + x.id]) id = "r:" + x.id;
        if (!id || !(FULL.e[id] || ALL_UP[id])) id = FULL.e["ns-talk"] ? "ns-talk" : FULL.hub; else if (!byId[id]) id = drawnUp(id) || id;
        if (saver && !STILL && byId[id]) {
            for (let i = 0; i < 16 && byId[id] && byId[id].minor && byId[id].up && byId[byId[id].up]; i++) id = byId[id].up;
        }
        (AT[id] ||= []).push(x);
    }
    return AT;
}

setInterval(() => {
    atSig = "";
    atT = 0;
}, 1e3);

const RESEARCH_RE = /\b(research|find out|look (it )?up|compare|investigat\w*|figure out|sources?|papers?|landscape|options for|survey)\b/i;

function liveWord(n, rows) {
    if (!rows || !rows.length) return null;
    return n.activity === "research" || rows.every(x => RESEARCH_RE.test(String(x.label || ""))) ? "research" : "working";
}

function statusNow(n, rows) {
    if (rows && rows.length) return "working";
    if (n.status === "working" && STATE_LIVE && !n.live && !PUBLIC) return n.stage === "done" ? "done" : "idle";
    return n.status;
}

const STATE_WORD = {
    plan: "plan",
    planned: "planned",
    waiting: "waiting",
    queued: "queued",
    done: "done",
    dormant: "parked",
    "needs-you": "needs you",
    idle: "idle"
};

let PILLS = [];

let LEG_W = [], LEG_AT = -1e9;

function legendWorld() {
    if (performance.now() - LEG_AT < 250) return LEG_W;
    LEG_AT = performance.now();
    LEG_W = [];
    if (MINI || STILL || saver) return LEG_W;
    const cv = canvas.getBoundingClientRect();
    for (const sel of [ ".legend", ".askbar", "#ticker", "#topbar", ...STG ? [ "#repoChip", ".ns-time" ] : [] ]) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < .05) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const a = toWorld(r.left - cv.left - 6, r.top - cv.top - 6), b = toWorld(r.right - cv.left + 6, r.bottom - cv.top + 6);
        LEG_W.push({
            l: a.x,
            t: a.y,
            r: b.x,
            b: b.y
        });
    }
    return LEG_W;
}

function boxClear(B, count) {
    let hits = 0;
    for (const LG of legendWorld()) if (B.r > LG.l && B.l < LG.r && B.b > LG.t && B.t < LG.b) {
        if (!count) return false;
        hits += STG ? 12 : 3;
    }
    for (const q of nodes) {
        if (isOverlay(q) || vaOf(q) < .3) continue;
        if (B.r > q.x - q.r && B.l < q.x + q.r && B.b > q.y - q.r && B.t < q.y + q.r) {
            if (!count) return false;
            hits++;
        }
        const L = q.lab;
        if (L && q.lw) {
            const X = q.x + L.dx, ll = L.al === "left" ? X : L.al === "right" ? X - q.lw : X - q.lw / 2, lh = fontPx(q) * 1.18;
            if (B.r > ll && B.l < ll + q.lw && B.b > q.y + L.dy && B.t < q.y + L.dy + lh) {
                if (!count) return false;
                hits++;
            }
        }
    }
    for (const P of PILLS) if (B.r > P.l && B.l < P.r && B.b > P.t && B.t < P.b) {
        if (!count) return false;
        hits++;
    }
    if (STG) for (const P of STG.boxes()) if (B.r > P.l && B.l < P.r && B.b > P.t && B.t < P.b) {
        if (!count) return false;
        hits += 6;
    }
    return count ? hits : true;
}

function statePill(n, word, kind, a, k) {
    const fs = (n.type === "project" && !n.minor ? 8.6 : 7.6) / Math.min(1, Math.max(.55, cam.k)), T = String(word).toUpperCase();
    ctx.save();
    ctx.globalAlpha = a;
    ctx.setLineDash([]);
    ctx.font = `700 ${fs}px JetBrains Mono, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(T).width + fs * 1.3, h = fs * 1.75, x = n.x - w / 2;
    const clear = (l, t) => {
        const B = {
            l: l - 2,
            r: l + w + 2,
            t: t - 2,
            b: t + h + 2
        };
        if (legendWorld().some(LG => B.r > LG.l && B.l < LG.r && B.b > LG.t && B.t < LG.b)) return false;
        for (const q of nodes) {
            if (isOverlay(q) || vaOf(q) < .3) continue;
            if (q !== n && B.r > q.x - q.r && B.l < q.x + q.r && B.b > q.y - q.r && B.t < q.y + q.r) return false;
            const L = q.lab;
            if (L && q.lw) {
                const X = q.x + L.dx, ll = L.al === "left" ? X : L.al === "right" ? X - q.lw : X - q.lw / 2, lh = fontPx(q) * 1.18;
                if (B.r > ll && B.l < ll + q.lw && B.b > q.y + L.dy && B.t < q.y + L.dy + lh) return false;
            }
        }
        for (const P of PILLS) if (B.r > P.l && B.l < P.r && B.b > P.t && B.t < P.b) return false;
        return true;
    };
    const spots = [ [ x, n.y - n.r - 9 - h - (k || 0) ], [ x, n.y + n.r + 7 ], [ n.x + n.r + 8, n.y - h / 2 ], [ n.x - n.r - 8 - w, n.y - h / 2 ] ];
    const at = spots.find(([l, t]) => clear(l, t)) || (hoverNode === n ? spots[0] : null);
    if (!at) {
        ctx.restore();
        return;
    }
    const y = at[1], cx = at[0] + w / 2;
    PILLS.push({
        l: at[0],
        r: at[0] + w,
        t: y,
        b: y + h
    });
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(at[0], y, w, h, h / 2); else ctx.rect(at[0], y, w, h);
    const red = css("--red") || "#D32F2F";
    ctx.fillStyle = kind === "dark" ? "#000" : kind === "red" ? red : "#FFF";
    ctx.fill();
    if (kind === "light" || kind === "amber" || kind === "research") {
        ctx.strokeStyle = kind === "amber" ? WAIT_C : kind === "research" ? "#000" : "#9A9A9A";
        ctx.lineWidth = 1;
        if (kind === "research") ctx.setLineDash([ 2, 2 ]);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.fillStyle = kind === "dark" || kind === "red" ? "#FFF" : kind === "amber" ? WAIT_C : kind === "light" ? "#555" : "#000";
    ctx.fillText(T, cx, y + h / 2 + .5);
    ctx.restore();
}

let RES_RAW = {}, RES_AT = {}, resSig = "";

function resAt() {
    const sig = Object.keys(RES_RAW).join("|") + "#" + Object.keys(byId).length + (ROOT || "");
    if (sig === resSig) return RES_AT;
    resSig = sig;
    RES_AT = {};
    for (const [dot, r] of Object.entries(RES_RAW)) {
        const id = byId[dot] ? dot : drawnUp(dot);
        if (!id || byId[id] && byId[id].type === "hub") continue;
        const c = RES_AT[id] ||= {
            n: 0,
            at: "",
            dots: []
        };
        c.n += r.n || 1;
        c.dots.push(dot);
        if (String(r.at) > c.at) Object.assign(c, {
            at: r.at,
            title: r.title,
            thumb: r.thumb,
            owner: r.owner
        });
    }
    return RES_AT;
}

async function loadResults() {
    if (PUBLIC || CLOUD) return;
    try {
        const r = await api("/api/map/results", {
            cache: "no-store"
        });
        if (r.ok) {
            RES_RAW = (await r.json()).dots || {};
            resSig = "";
        }
    } catch {}
}

function resultSeen(id) {
    if (PUBLIC || CLOUD || !id) return;
    const hit = resAt()[id], dots = hit ? hit.dots : RES_RAW[id] ? [ id ] : [];
    for (const d of dots) {
        delete RES_RAW[d];
        api("/api/map/results", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                dot: d
            })
        }).catch(() => {});
    }
    if (dots.length) {
        resSig = "";
        resTip(null);
    }
}

function resultBadge(n, c, t, a) {
    const s = n.type === "project" && !n.minor ? 1.15 : .9, bx = n.x - n.r * .78, by = n.y + n.r * .78, br = 6.4 * s;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.setLineDash([]);
    if (!CALM) {
        const p = (t * .45 + n.x * .001) % 1;
        if (p < .5) {
            ctx.strokeStyle = `rgba(0,0,0,${.5 * (1 - p * 2)})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(bx, by, br + p * 16, 0, 7);
            ctx.stroke();
        }
    }
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#FFF";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#FFF";
    ctx.font = `700 ${7.6 * s}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.n > 9 ? "9+" : String(c.n), bx, by + .4);
    ctx.restore();
}

let RES_TIP_EL = null, resTipFor = null;

function resTip(n) {
    const c = n && resAt()[n.id];
    if (!c) {
        if (RES_TIP_EL && resTipFor) {
            RES_TIP_EL.style.display = "none";
            resTipFor = null;
        }
        return;
    }
    if (!RES_TIP_EL) {
        RES_TIP_EL = document.createElement("div");
        RES_TIP_EL.className = "res-tip";
        document.body.appendChild(RES_TIP_EL);
    }
    if (resTipFor !== n.id + c.at) {
        resTipFor = n.id + c.at;
        const ago = (() => {
            const m = Math.round((Date.now() - Date.parse(c.at)) / 6e4);
            return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
        })();
        RES_TIP_EL.innerHTML = `${c.thumb ? `<img src="${esc(c.thumb)}" alt="">` : ""}<div class="rt-k">NEW RESULT${c.n > 1 ? " · " + c.n : ""} · ${esc(ago)}</div><div class="rt-t">${esc(String(c.title || "").slice(0, 120))}</div><div class="rt-o">Click the dot to open it</div>`;
    }
    const sx = W / 2 + cam.x + n.x * cam.k, sy = H / 2 + cam.y + n.y * cam.k, r = n.r * cam.k, left = sx + r + 14 + 236 > W ? sx - r - 14 - 236 : sx + r + 14;
    RES_TIP_EL.style.display = "block";
    RES_TIP_EL.style.left = Math.max(6, left) + "px";
    RES_TIP_EL.style.top = Math.max(60, Math.min(H - 220, sy - 60)) + "px";
}

window.agentsOn = id => agentsAt()[id] || [];

const herOn = id => PUBLIC ? !!(DATA.activity && DATA.activity.her || {})[id] : (DATA.herAt || []).includes(id);

window.herOn = herOn;

function herMark(n, t) {
    if (BARE || !herOn(n.id) || STILL && n.type === "child") return;
    const R = n.r + 12 + Math.sin(t * 1.6) * 1.5;
    ctx.save();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = .55 + .35 * Math.sin(t * 1.6);
    ctx.beginPath();
    ctx.arc(n.x, n.y, R, 0, 7);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = "600 10px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const y = n.y - R - 4;
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeText("SUSANNA", n.x, y);
    ctx.fillStyle = "#000";
    ctx.fillText("SUSANNA", n.x, y);
    ctx.restore();
}

function agentCaption(n, t) {
    const on = agentsAt()[n.id];
    if (!on || !on.length) return;
    if (STILL && n.type === "child") return;
    const R = n.r + 7;
    ctx.save();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(n.x, n.y, R, t * 2.2, t * 2.2 + 1.4);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.arc(n.x, n.y, R, 0, 7);
    ctx.stroke();
    for (let i = 1; i < Math.min(on.length, 4); i++) {
        const a0 = t * 2.2 + 1.4 + i * .5;
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = "#000";
        ctx.beginPath();
        ctx.arc(n.x, n.y, R, a0, a0 + .18);
        ctx.stroke();
    }
    if (n === hoverNode && !PUBLIC) {
        const a = on[0], txt = `${a.label}${a.now ? " · " + a.now : ""}${on.length > 1 ? `  +${on.length - 1}` : ""}`;
        const cut = txt.length > 44 ? txt.slice(0, 43) + "…" : txt;
        ctx.font = "500 10px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        const y = underY(n);
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeText(cut, n.x, y);
        ctx.fillStyle = "#000";
        ctx.fillText(cut, n.x, y);
    }
    ctx.restore();
}

function youAreHere(n, t) {
    ctx.save();
    for (let k = 0; k < 2; k++) {
        const p = (t * .6 + k * .5) % 1;
        ctx.strokeStyle = `rgba(0,0,0,${.35 * (1 - p)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3 + p * 16, 0, 7);
        ctx.stroke();
    }
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(n.x, n.y, 3, 0, 7);
    ctx.fill();
    const place = DATA.location.place;
    if (place && !STILL) {
        const txt = "you are here · " + place.split(",")[0];
        ctx.font = "italic 500 10px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        const y = underY(n);
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = 3;
        ctx.strokeText(txt, n.x, y);
        ctx.fillStyle = "#333";
        ctx.fillText(txt, n.x, y);
    }
    ctx.restore();
}

let userCam = 0;

function loop(t) {
    requestAnimationFrame(loop);
    const quiet = dragNode ? 0 : Date.now() - lastActive;
    if (quiet > 2e4 && t - lastFrame < (quiet > 18e4 ? 1e3 : 125)) return;
    lastFrame = t || 0;
    step();
    if (!dragNode && Date.now() - userCam > 6e4 && ++fitTick % 30 === 0) fitAll();
    draw();
}

let fitTick = 0, lastFrame = -1e9;

function toWorld(px, py) {
    return {
        x: (px - W / 2 - cam.x) / cam.k,
        y: (py - H / 2 - cam.y) / cam.k
    };
}

function pick(px, py, skip) {
    const p = toWorld(px, py);
    let best = null, bd = 1e9;
    nodes.forEach(n => {
        if (n === skip || vaOf(n) < .5) return;
        const d = Math.hypot(n.x - p.x, n.y - p.y);
        const hit = n.r + (WALL ? 30 : n.type === "child" ? 12 : 8) / cam.k;
        if (d < hit && d < bd) {
            best = n;
            bd = d;
        }
    });
    return best;
}

function pointer(e) {
    const r = canvas.getBoundingClientRect();
    const s = e.touches ? e.touches[0] : e;
    return {
        x: s.clientX - r.left,
        y: s.clientY - r.top
    };
}

let lastP = null, downP = null, downMark = null;

const KMIN = .25, kMax = () => Math.max(2.5, fitK * 4);

function zoomAt(px, py, k) {
    const w = toWorld(px, py);
    cam.k = Math.min(kMax(), Math.max(KMIN, k));
    cam.x = px - W / 2 - w.x * cam.k;
    cam.y = py - H / 2 - w.y * cam.k;
    userCam = Date.now();
}

const PTRS = new Map;

let pinch = null;

const gap2 = () => {
    const [a, b] = [ ...PTRS.values() ];
    return {
        d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2
    };
};

canvas.addEventListener("pointerdown", e => {
    const p = pointer(e);
    PTRS.set(e.pointerId, p);
    canvas.setPointerCapture(e.pointerId);
    if (PTRS.size === 2) {
        const g = gap2();
        pinch = {
            d: g.d,
            k: cam.k,
            x: g.x,
            y: g.y
        };
        dragNode = null;
        panning = false;
        moved = true;
        return;
    }
    moved = false;
    downP = p;
    downMark = OWNERS_ON() ? window.nsOwners.hit(toWorld(p.x, p.y)) : null;
    const n = downMark ? null : pick(p.x, p.y);
    if (n) {
        dragNode = n;
    } else {
        panning = true;
    }
    canvas.classList.add("dragging");
    lastP = p;
});

canvas.addEventListener("pointermove", e => {
    const p = pointer(e);
    if (PTRS.has(e.pointerId)) PTRS.set(e.pointerId, p);
    if (pinch && PTRS.size >= 2) {
        const g = gap2();
        cam.x += g.x - pinch.x;
        cam.y += g.y - pinch.y;
        pinch.x = g.x;
        pinch.y = g.y;
        zoomAt(g.x, g.y, pinch.k * g.d / pinch.d);
        return;
    }
    const far = downP && Math.hypot(p.x - downP.x, p.y - downP.y) > 4;
    if (dragNode) {
        if (far || moved) {
            const w = toWorld(p.x, p.y);
            dragNode.x = w.x;
            dragNode.y = w.y;
            moved = true;
        }
        if (WALL && moved) hoverNode = pick(p.x, p.y, dragNode);
    } else if (panning) {
        if (far || moved) {
            cam.x += p.x - lastP.x;
            cam.y += p.y - lastP.y;
            moved = true;
            userCam = Date.now();
        }
    } else if (!WALL) {
        const mk = OWNERS_ON() ? window.nsOwners.hit(toWorld(p.x, p.y)) : null;
        if (OWNERS_ON()) window.nsOwners.setHover(mk && mk.folder);
        const n = mk ? null : pick(p.x, p.y);
        hoverNode = n;
        canvas.style.cursor = n || mk ? "pointer" : "grab";
    }
    if (moved || !downP || far) lastP = p;
});

function pointerEnd(e) {
    PTRS.delete(e.pointerId);
    if (pinch) {
        if (PTRS.size < 2) pinch = null;
        if (!PTRS.size) {
            dragNode = null;
            panning = false;
            canvas.classList.remove("dragging");
        }
        return;
    }
    canvas.classList.remove("dragging");
    if (e.type === "pointercancel") {
        dragNode = null;
        panning = false;
        downP = null;
        return;
    }
    if (saver) {
        const n = dragNode && !moved && !isOverlay(dragNode) ? dragNode : null;
        const lit = n && !PUBLIC && (agentsAt()[n.id] || []).length ? litTarget(n.id) : null;
        exitSaver();
        dragNode = null;
        panning = false;
        downP = null;
        if (lit) openBig(lit); else if (n && byId[n.id]) clickDot(n);
        return;
    }
    if (dragNode && !moved) {
        if (e.pointerType !== "mouse" && !WALL && !MINI && dragNode.short && dragNode.short !== dragNode.label && !(tipNode === dragNode && Date.now() - tipAt < TIP_MS)) {
            tipNode = dragNode;
            tipAt = Date.now();
            hoverNode = dragNode;
            const t = dragNode;
            setTimeout(() => {
                if (tipNode === t && Date.now() - tipAt >= TIP_MS - 50) {
                    tipNode = null;
                    if (hoverNode === t) hoverNode = null;
                }
            }, TIP_MS);
        } else {
            tipNode = null;
            clearSearch();
            clickDot(dragNode);
        }
    } else if (WALL && dragNode && moved && lastP) {
        const t = pick(lastP.x, lastP.y, dragNode);
        hoverNode = null;
        if (t) window.dispatchEvent(new CustomEvent("ns-drop", {
            detail: {
                from: dragNode.id,
                to: t.id,
                fromLabel: dragNode.label,
                toLabel: t.label
            }
        }));
    } else if (panning && !moved && downMark) {
        const m = downMark;
        if (e.pointerType !== "mouse") window.nsOwners.setHover(m.folder, 4e3);
        openOwnerPage(m.folder, m.name);
    } else if (panning && !moved) {
        setDrawer(false);
        if (LEAFMAP) closeLeaf();
    }
    dragNode = null;
    panning = false;
    downP = null;
    downMark = null;
}

canvas.addEventListener("pointerup", pointerEnd);

canvas.addEventListener("pointercancel", pointerEnd);

canvas.addEventListener("pointerleave", e => {
    if (e.pointerType === "mouse" && !dragNode) {
        hoverNode = null;
        if (window.nsOwners) window.nsOwners.setHover(null);
    }
});

canvas.addEventListener("wheel", e => {
    if (MINI && !e.ctrlKey) return;
    e.preventDefault();
    const p = pointer(e), f = e.ctrlKey ? Math.exp(-e.deltaY * .01) : e.deltaY < 0 ? 1.1 : .9;
    zoomAt(p.x, p.y, cam.k * f);
}, {
    passive: false
});

const SEARCH = {
    q: "",
    hits: [],
    sel: 0,
    all: 0
};

const searchEl = document.getElementById("nsSearch"), hitsEl = document.getElementById("nsHits"), countEl = document.getElementById("nsCount");

const plainLow = x => String(x == null ? "" : x).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").toLowerCase();

const wordsOf = x => x.split(/[^a-z0-9À-￿]+/).filter(Boolean);

function pathOf(n) {
    const out = [];
    let id = n.id, d = 0;
    while (id && FULL.e[id] && d < 8) {
        const e = FULL.e[id];
        if (e.type === "hub" && out.length) break;
        out.unshift(e.label);
        id = e.up;
        d++;
    }
    return out.length ? out : [ n.label ];
}

function textOf(n) {
    const d = FULL.e[n.id] && FULL.e[n.id].det || DETAILS[n.id] || {};
    return plainLow([ d.why, d.statusLine, d.caption ].filter(Boolean).join(" · "));
}

function scoreToken(n, tok) {
    const L = plainLow(n.label), id = String(n.id).toLowerCase(), T = textOf(n);
    if (L === tok) return 120;
    if (L.startsWith(tok)) return 100;
    if (wordsOf(L).some(w => w.startsWith(tok))) return 85;
    if (L.includes(tok)) return 70;
    if (wordsOf(id).some(w => w.startsWith(tok))) return 55;
    if (id.includes(tok)) return 45;
    if (wordsOf(T).some(w => w.startsWith(tok))) return 30;
    if (T.includes(tok)) return 20;
    return 0;
}

function runSearch(q) {
    SEARCH.q = q;
    SEARCH.sel = 0;
    const toks = plainLow(q).trim().split(/\s+/).filter(Boolean);
    if (!toks.length) {
        SEARCH.hits = [];
        SEARCH.all = 0;
        return renderHits();
    }
    const typeRank = n => n.type === "hub" ? 0 : n.type === "project" ? n.sub ? 2 : 1 : n.minor ? 4 : 3;
    const scored = [];
    for (const e of Object.values(FULL.e)) {
        const n = byId[e.id] || e;
        let s = 0, ok = true, name = true;
        for (const t of toks) {
            const v = scoreToken(n, t);
            if (!v) {
                ok = false;
                break;
            }
            s += v;
            if (v < 70) name = false;
        }
        if (ok) scored.push([ s, n, name ]);
    }
    const R = window.nsSearchRank, rk = x => ({
        s: x[0],
        id: x[1].id,
        name: x[2]
    });
    scored.sort((a, b) => (R ? R.compare(rk(a), rk(b)) : b[0] - a[0]) || typeRank(a[1]) - typeRank(b[1]) || String(a[1].label).localeCompare(String(b[1].label)));
    const made = !PUBLIC && window.nsPrepared ? window.nsPrepared.hits(DATA, q) : [];
    SEARCH.all = scored.length + made.length;
    SEARCH.hits = [ ...made, ...scored.slice(0, 40).map(x => x[1]) ];
    renderHits();
    searchRecord(q);
}

let recT = 0;

function searchRecord(q) {
    clearTimeout(recT);
    const w = q.trim();
    if (PUBLIC || w.length < 3) return;
    recT = setTimeout(async () => {
        const r = await fetch("/api/dot-view?id=" + encodeURIComponent("all:find:" + w), {
            cache: "no-store"
        }).then(r => r.ok ? r.json() : null).catch(() => null);
        if (!r || !r.hits || !r.hits.length || SEARCH.q.trim() !== w) return;
        const day = t => new Date(t).toLocaleDateString("en-US", {
            timeZone: "America/New_York",
            month: "short",
            day: "numeric"
        });
        const rec = r.hits.map(x => ({
            doc: true,
            rec: true,
            id: "rec:" + x.id,
            label: x.title,
            href: x.href,
            type: {
                unproven: "closed, not proven",
                said: "done, by its owner’s word"
            }[x.kind] || x.kind,
            where: [ day(x.at), x.who, x.what ].filter(Boolean).join(" · ").slice(0, 150)
        })), dots = SEARCH.hits.filter(h => !h.rec);
        SEARCH.hits = [ ...dots.slice(0, 5), ...rec, ...dots.slice(5) ];
        SEARCH.all += rec.length;
        renderHits();
    }, 250);
}

const SVG_PLAN = `<svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round"><path d="M.5.5h5.5l2.5 2.5v6.5h-8z"/><path d="M6 .5v2.5h2.5M2 5.2h5M2 7.2h3.4" stroke-width=".8"/></svg>`;

window.NS_SVG_PLAN = SVG_PLAN;

const SVG_DOT = c => `<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="3.2" ${c}/></svg>`;

function renderHits() {
    const H = SEARCH.hits, on = SEARCH.q.trim().length > 0;
    countEl.hidden = !on;
    countEl.textContent = String(SEARCH.all);
    searchEl.setAttribute("aria-expanded", on && document.activeElement === searchEl ? "true" : "false");
    if (!on || document.activeElement !== searchEl) {
        hitsEl.hidden = true;
        hitsEl.innerHTML = "";
        return;
    }
    const toks = plainLow(SEARCH.q).trim().split(/\s+/).filter(Boolean);
    hitsEl.innerHTML = H.length ? H.slice(0, 12).map((n, i) => {
        if (n.doc) return `<div class="hit hit-doc${i === SEARCH.sel ? " on" : ""}" role="option" aria-selected="${i === SEARCH.sel}" data-i="${i}" data-id="${esc(n.id)}">\n      <span class="hit-dot">${SVG_PLAN}</span><span class="hit-txt"><span class="hit-path"><b>${esc(n.label)}</b> <i>${esc(n.type)}</i></span><span class="hit-why">${esc(n.where)}</span></span></div>`;
        const path = pathOf(n), last = path.pop();
        const st = n.status === "needs-you" && !PUBLIC ? 'fill="var(--red)"' : n.status === "working" ? 'fill="currentColor"' : n.status === "waiting" ? 'fill="#B7791F"' : n.status === "queued" ? 'fill="none" stroke="currentColor" stroke-dasharray="1.5 2"' : n.stage === "plan" ? null : n.planned || n.status === "planned" ? 'fill="none" stroke="#9A9A9A"' : 'fill="none" stroke="currentColor"';
        let why = "";
        if (!toks.every(t => plainLow(n.label).includes(t) || String(n.id).toLowerCase().includes(t))) {
            const T = textOf(n), at = T.indexOf(toks.find(t => T.includes(t)) || "");
            if (at >= 0) why = (at > 24 ? "…" : "") + T.slice(Math.max(0, at - 24), at + 60).trim() + "…";
        }
        return `<div class="hit${i === SEARCH.sel ? " on" : ""}" role="option" aria-selected="${i === SEARCH.sel}" data-i="${i}" data-id="${esc(n.id)}">\n      <span class="hit-dot"${st ? "" : ' title="plan made, not acted on"'}>${st ? SVG_DOT(st) : SVG_PLAN}</span><span class="hit-txt"><span class="hit-path">${path.map(x => esc(x) + " <i>›</i> ").join("")}<b>${esc(last)}</b></span>${why ? `<span class="hit-why">${esc(why)}</span>` : ""}</span></div>`;
    }).join("") + (SEARCH.all > 12 ? `<div class="hit-more">${SEARCH.all - 12} more — keep typing</div>` : "") : `<div class="hit-none">nothing on the map called that</div>`;
    hitsEl.hidden = false;
    const cur = hitsEl.querySelector(".hit.on");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({
        block: "nearest"
    });
}

function clearSearch(blur) {
    if (!searchEl) return;
    searchEl.value = "";
    runSearch("");
    if (blur) searchEl.blur();
}

function openHit(i) {
    const n = SEARCH.hits[i == null ? SEARCH.sel : i];
    if (!n) return;
    clearSearch(true);
    if (n.doc) {
        window.open(macUrl(n.href), "_blank", "noopener");
        return;
    }
    openDot(n.id);
}

window.nsSearch = q => {
    searchEl.value = q;
    runSearch(q);
    return SEARCH.hits.map(n => n.id);
};

if (searchEl) {
    searchEl.addEventListener("input", () => runSearch(searchEl.value));
    searchEl.addEventListener("focus", () => {
        if (saver) exitSaver();
        renderHits();
    });
    searchEl.addEventListener("blur", () => setTimeout(renderHits, 150));
    searchEl.addEventListener("keydown", e => {
        const n = Math.min(SEARCH.hits.length, 12);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!n) return;
            SEARCH.sel = (SEARCH.sel + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
            renderHits();
        } else if (e.key === "Enter") {
            e.preventDefault();
            openHit();
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            clearSearch(true);
        }
    });
    hitsEl.addEventListener("pointerdown", e => {
        const h = e.target.closest(".hit");
        if (!h) return;
        e.preventDefault();
        openHit(+h.dataset.i);
    });
    hitsEl.addEventListener("pointermove", e => {
        const h = e.target.closest(".hit");
        if (h && +h.dataset.i !== SEARCH.sel) {
            SEARCH.sel = +h.dataset.i;
            hitsEl.querySelectorAll(".hit").forEach(x => x.classList.toggle("on", x === h));
        }
    });
    document.addEventListener("keydown", e => {
        if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target.closest && e.target.closest('input,textarea,[contenteditable="true"]')) return;
        e.preventDefault();
        searchEl.focus();
        searchEl.select();
    });
}

const panel = document.getElementById("panel");

const pTitle = document.getElementById("pTitle"), pStatus = document.getElementById("pStatus"), pBody = document.getElementById("pBody");

pStatus.onclick = () => pStatus.classList.toggle("show");

let panelNode = null;

let panelTab = null;

const hasFlow = t => t.id.startsWith("r:") || !!(DETAILS[t.id] && DETAILS[t.id].hasFlow);

const PW = {
    pw: [ 400, 300 ],
    pww: [ 820, 420 ]
};

const store = {
    get: k => {
        try {
            return localStorage.getItem(k);
        } catch {
            return null;
        }
    },
    set: (k, v) => {
        try {
            localStorage.setItem(k, v);
        } catch {}
    }
};

function applyPW() {
    for (const [k, [def]] of Object.entries(PW)) document.documentElement.style.setProperty("--" + k, (+store.get("ns." + k) || def) + "px");
    syncPanelW();
}

var panelRx = 0;

function syncPanelW() {
    const open = panel.classList.contains("open");
    const w = open ? panel.getBoundingClientRect().width + (panel.classList.contains("mini") ? 32 : 0) : 0;
    const mini = panel.classList.contains("mini");
    document.documentElement.style.setProperty("--toph", document.getElementById("topbar").getBoundingClientRect().height + "px");
    document.documentElement.style.setProperty("--pnow", "0px");
    const rx = PUBLIC && open && !isMobile() && panelNode && panelNode.id === "__agents" ? Math.round(w) : 0;
    if (rx !== panelRx) {
        panelRx = rx;
        setGravity();
        userCam = 0;
        fitAll();
    }
    document.documentElement.style.setProperty("--pfab", (open && !mini && !isMobile() ? Math.round(panel.getBoundingClientRect().width) : 0) + "px");
    const pbtn = document.getElementById("panelBtn");
    if (pbtn) pbtn.setAttribute("aria-pressed", open ? "true" : "false");
    document.documentElement.style.setProperty("--pcard", "0px");
    document.documentElement.style.setProperty("--minih", (open && panel.classList.contains("mini") ? panel.getBoundingClientRect().height : 34) + "px");
}

function openPanel(n, tab) {
    if (!n) return;
    if (n.type === "intent" || n.type === "agent") {
        panelNode = n;
        panel.classList.remove("wide", "mini");
        setDrawer(true);
        document.getElementById("pTabs").style.display = "none";
        syncPanelW();
        return window.renderOverlayPanel(n);
    }
    if (!tab) return clickDot(n);
    if (tab === "fold") return setDrawer(false);
    const target = n.type === "child" && !n.owned && byId[n.parent] ? byId[n.parent] : n;
    document.getElementById("pTabs").style.display = PUBLIC ? "none" : "";
    panelTab = tab;
    if (panelTab === "skill" && !target.id.startsWith("r:")) panelTab = "status";
    if (panelTab === "flow" && !hasFlow(target)) panelTab = "status";
    panelNode = target;
    const d = DETAILS[target.id];
    if (!d) return;
    pTitle.textContent = target.label;
    const opLine = !PUBLIC && window.nsDotProgress && window.nsDotProgress.statusHtml && window.nsDotProgress.statusHtml(target.id);
    pStatus.classList.remove("on-demand");
    pStatus.innerHTML = opLine || `<span class="dot ${target.status || ""}"></span><span>${target.status === "queued" && d.queuedLine ? esc(d.queuedLine) + (d.statusLine ? " · " + d.statusLine : "") : d.statusLine || "—"}</span>`;
    document.querySelectorAll("#pTabs .tab").forEach(b => {
        b.classList.toggle("on", b.dataset.tab === panelTab);
        b.disabled = b.dataset.tab === "flow" && !hasFlow(target) || b.dataset.tab === "skill" && !target.id.startsWith("r:");
    });
    if (!PUBLIC && panelMode() !== "words") {
        const tabs = [ ...document.querySelectorAll("#pTabs .tab") ];
        tabs.forEach(b => {
            b.hidden = b.disabled;
        });
        if (tabs.filter(b => !b.disabled).length < 2) document.getElementById("pTabs").style.display = "none";
    } else document.querySelectorAll("#pTabs .tab").forEach(b => {
        b.hidden = false;
    });
    panel.classList.remove("mini");
    panel.classList.toggle("wide", panelTab === "flow" || panelTab === "skill");
    setDrawer(true);
    requestAnimationFrame(syncPanelW);
    setTimeout(syncPanelW, 340);
    if (panelTab !== "status") {
        window.renderFlowPanel(target, panelTab);
        return;
    }
    let html = "";
    const PMODE = PUBLIC ? "words" : panelMode();
    if (!PUBLIC && window.nsDotProgress) html += window.nsDotProgress.slot(target.id);
    if (!PUBLIC && window.nsPrepared && window.nsPrepared.openRowHtml) html += window.nsPrepared.openRowHtml({
        ...target,
        ...d
    }, {
        esc: esc,
        url: macUrl,
        nameOf: id => FULL.e[id] && FULL.e[id].label || id
    });
    if (!PUBLIC && window.nsPrepared) html += window.nsPrepared.blockHtml(d.prepared || d.docs ? {
        ...target,
        ...d
    } : null, {
        esc: esc,
        url: macUrl,
        label: target.label,
        nameOf: id => FULL.e[id] && FULL.e[id].label || id
    });
    if (PMODE === "glance" && window.nsGlance) html += window.nsGlance(glanceOf(target, d));
    if (!PUBLIC) html += `<div class="facts-slot" data-dot="${esc(target.id)}"><p style="margin:8px 2px;font-size:12px;color:var(--text-muted)">Now · reading the live record…</p></div>`;
    {
        const st = PUBLIC ? d.goalStory || target.goalStory : d.progress && d.progress.story;
        if (st && window.nsStoryBlock) html += window.nsStoryBlock(st, PUBLIC, PUBLIC ? String(d.why || "").replace(/<[^>]+>/g, "").split(/(?<=[.!?])\s/)[0] : null);
    }
    {
        const wg = !PUBLIC && wghOf(target.id);
        if (wg && window.nsWghBlock) html += PMODE === "words" ? window.nsWghBlock(wg) : `<details class="card fold" data-fold="wgh"><summary>Why · goal · how <span class="n">${wg.parts} of 3</span></summary><div class="fold-body">${window.nsWghBlock(wg)}</div></details>`;
    }
    if (!PUBLIC && Array.isArray(d.files) && d.files.length && window.nsFilesBlock) html += window.nsFilesBlock(d.files);
    if (!PUBLIC && window.nsNextDoorBlock) html += window.nsNextDoorBlock(target.id, d.nextDoor || target.nextDoor);
    const isNow = !!(ROOT && target.id === ROOT && window.nsDotView);
    if (isNow) html += `<div class="now-view" data-dot="${esc(target.id)}">${nowHtml(window.nsDotView.build(DATA, target.id))}</div>`;
    if (d.asks && d.asks.length && !isNow) html += `<div class="card"><h4>Needs you — ${d.asks.length} question${d.asks.length > 1 ? "s" : ""}</h4><ul>${d.asks.map(a => `<li class="hot"><b>${esc(a.title)}</b></li>`).join("")}</ul>\n      <div class="ask" style="cursor:pointer" onclick="openInbox('${target.id}')"><svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg> Answer in the inbox</div></div>`;
    {
        const whyRest = PUBLIC && (d.goalStory || target.goalStory) ? String(d.why || "").split(/(?<=[.!?])\s/).slice(1).join(" ").trim() : d.why;
        if (whyRest) html += `<div class="card why"><h4>Why</h4><p>${whyRest}</p></div>`;
    }
    if (!PUBLIC && Array.isArray(d.rows) && d.rows.length) html += `<details class="card fold" data-fold="rows"><summary>${esc(d.rowsTitle || "Rows")} <span class="n">${d.rows.length}</span></summary><div class="fold-body"><ul>${d.rows.map(r => `<li>${r.href ? `<a href="${esc(macUrl ? macUrl(r.href) : r.href)}" target="_blank">${esc(r.name)}</a>` : `<b>${esc(r.name)}</b>`}${r.at ? ` <span class="n">${esc(String(r.at).slice(0, 10))}</span>` : ""}${r.note ? ` -- ${esc(r.note)}` : ""}${(r.links || []).length ? ` <span class="n">${r.links.map(l => esc(FULL.e[l] && FULL.e[l].label || l)).join(" · ")}</span>` : ""}</li>`).join("")}</ul></div></details>`;
    if (d.ideas && d.ideas.length) html += `<div class="card"><h4>From Talk</h4><ul>${d.ideas.map(x => `<li><b>${esc(new Date(x.at).toLocaleDateString("en-US", {
        month: "numeric",
        day: "numeric"
    }))}</b> ${esc(x.text)}</li>`).join("")}</ul></div>`;
    if (d.pointers && d.pointers.length) html += `<div class="card live-refs" data-dot="${esc(target.id)}"><h4>Live</h4><ul>${d.pointers.map(() => '<li style="color:var(--text-muted)">reading…</li>').join("")}</ul></div>`;
    if (d.refs && d.refs.length) html += `<div class="card"><h4>Read</h4><ul>${d.refs.map(r => `<li><a href="${esc(macUrl(r.href))}" target="_blank" rel="noopener">${esc(r.label)}</a></li>`).join("")}</ul></div>`; else if (d.portfolio && d.portfolio.onPortfolio === false && target.id !== "portfolio") html += `<div class="card"><h4>Portfolio</h4><p>Not on the portfolio yet${d.portfolio.note ? ` — ${esc(d.portfolio.note)}` : ""}.</p></div>`;
    if (d.yesterday && d.yesterday.length) html += `<div class="card"><h4>${d.kind === "routine" ? "Runs today" : d.kind === "convo" ? "Last said" : "Yesterday"}</h4><ul>${d.yesterday.map(x => `<li>${x}</li>`).join("")}</ul></div>`;
    if (d.today && d.today.length || d.ask) html += `<div class="card"><h4>Today's goal</h4><ul>${(d.today || []).map(x => `<li class="${/you/i.test(x) ? "hot" : ""}">${x}</li>`).join("")}</ul>\n      ${d.ask ? `<div class="ask"><svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg> ${d.ask}</div>` : ""}</div>`;
    if (d.blocked && d.blocked.length) html += `<div class="card"><h4>Blocked — and why</h4><ul>${d.blocked.map(x => `<li class="hot">${x}</li>`).join("")}</ul></div>`;
    if (d.run) {
        const r = d.run, dur = r.endedAt ? Math.round((r.endedAt - r.startedAt) / 6e4) + " min" : "running";
        const when = new Date(r.startedAt).toLocaleString("en-US", {
            weekday: "short",
            hour: "numeric",
            minute: "2-digit"
        });
        const counts = Object.entries(r.counts || {}).map(([k, v]) => `<span class="chip"><b>${v}</b>&nbsp;${k}</span>`).join(" ");
        html += `<div class="card"><h4>Last run</h4><ul>\n      <li><b>${r.status}</b> · ${when} · ${dur} · ${r.toolUses} tool calls${r.model ? " · " + r.model.replace("claude-", "") : ""}</li>\n      ${counts ? `<li>${counts}</li>` : ""}\n      ${r.note ? `<li>${r.note}</li>` : ""}\n      ${r.summary ? `<li style="white-space:pre-wrap">${r.summary.replace(/</g, "&lt;")}</li>` : ""}\n    </ul></div>`;
    }
    if (d.links && d.links.length) html += `<div class="card"><h4>Touches</h4><ul>${d.links.map(l => `<li><b onclick="jumpTo('${l}')" style="cursor:pointer">${byId[l] && byId[l].label || l}</b></li>`).join("")}</ul></div>`;
    if (ROOT && target.id === ROOT && hasVisual(d)) html += `<div class="panel-actions"><button class="topbtn primary" onclick="nsOpenVisual()">${d.embed ? "Open the plan" : "Open its pictures"}</button></div>`;
    const folder = d.folder || target.parent && DETAILS[target.parent] && DETAILS[target.parent].folder;
    if (target.id !== FULL.hub && (folder || d.resume)) {
        html += `<div class="panel-actions">\n      ${folder ? `<button class="topbtn" onclick="location.href='http://localhost:4000/#folder=${folder}'">Open in Dev Hub</button>` : ""}\n      ${d.resume ? `<button class="topbtn primary" onclick="resumeConvo('${d.resume.cliSessionId}','${d.resume.cwd}')">Resume in Terminal</button>` : ""}\n    </div>`;
    }
    if (!isNow && !PUBLIC && target.id !== FULL.hub) html += `<div class="code-slot" data-dot="${esc(target.id)}"></div>`;
    pBody.innerHTML = html;
    if (PMODE !== "words") {
        foldCards(pBody);
        wireGlance(pBody);
        const sp = pStatus.lastElementChild;
        if (sp) {
            pStatus.title = sp.textContent;
            pStatus.classList.add("on-demand");
        }
    } else pStatus.classList.remove("on-demand");
    const live = pBody.querySelector(".live-refs");
    if (live) fillLiveRefs(live);
    const cs = pBody.querySelector(".code-slot");
    if (cs) fetch(macUrl("/api/dot-view?id=" + encodeURIComponent(cs.dataset.dot)), {
        cache: "no-store"
    }).then(r => r.ok ? r.json() : null).then(v => {
        applyFacts(pBody, v);
        if (v && v.code && cs.isConnected) {
            cs.innerHTML = codeCard(v.code);
            if (PMODE !== "words") foldCards(cs);
        }
    }).catch(() => {});
    const nowEl = pBody.querySelector(".now-view");
    if (nowEl) fillNow(nowEl);
    const fsl = pBody.querySelector(".facts-slot");
    if (fsl && !cs && !nowEl) fetch(macUrl("/api/dot-view?id=" + encodeURIComponent(fsl.dataset.dot)), {
        cache: "no-store"
    }).then(r => r.ok ? r.json() : null).then(v => applyFacts(pBody, v)).catch(() => applyFacts(pBody, null));
}

function applyFacts(root, v) {
    if (!PUBLIC && window.nsDotProgress) window.nsDotProgress.apply(root, v);
    if (!PUBLIC && window.nsOwnerTimeline) window.nsOwnerTimeline.apply(root, v);
    const sl = root && root.querySelector(".facts-slot");
    if (!sl || !sl.isConnected) return;
    if (!v || v.id !== sl.dataset.dot) {
        if (!v) sl.innerHTML = '<p style="margin:8px 2px;font-size:12px;color:var(--red)">Now · could not read the live record</p>';
        return;
    }
    const F = v.facts && !v.facts.error ? v.facts : null;
    sl.innerHTML = F ? factsCard(F) : `<p style="margin:8px 2px;font-size:12px;color:var(--red)">Now · ${esc(v.facts && v.facts.error || "no facts for this dot")}</p>`;
    if (!F) return;
    const set = (k, n) => {
        const b = root.querySelector(`.gl-tile[data-gl="${k}"]`);
        if (b) {
            b.querySelector("b").textContent = n;
            b.classList.toggle(k === "needs" ? "red" : "wait", n > 0 && k !== "working");
        }
    };
    set("needs", F.blocked.filter(x => x.hers).reduce((n, x) => n + x.ids.length, 0));
    set("working", F.running.length);
    set("waiting", F.blocked.filter(x => !x.hers).reduce((n, x) => n + x.ids.length, 0));
}

function panelMode() {
    const q = QS.get("panel");
    if (q && /^(glance|fold|words)$/.test(q)) {
        store.set("ns.panel", q);
        return q;
    }
    const m = store.get("ns.panel");
    return /^(fold|words)$/.test(m || "") ? m : "glance";
}

function glanceOf(target, d) {
    const {w: w, g: g, from: from} = goalFor(target.id), lw = d.liveWork || {}, pr = d.progress || {}, L = pr.loop;
    const ST = [ "plan", "research", "design", "prototype", "experiment", "measure" ], AL = {
        implement: "prototype",
        learn: "measure"
    };
    const cur = L && L.stages && L.stages.length ? L.stages[L.stages.length - 1] : null, stg = cur && cur.stage || AL[pr.stage] || pr.stage, at = ST.indexOf(stg);
    const needs = (d.asks || []).length + (lw.cards || 0);
    return {
        goal: g,
        goalFrom: from ? (FULL.e[from] || {}).label || from : null,
        parts: {
            why: w.why && w.why.text,
            goal: w.goal && w.goal.metric,
            how: w.how && ((w.how.steps || [])[0] || {}).text || w.how && w.how.state
        },
        nums: [ {
            k: "needs",
            label: "needs you",
            n: needs,
            tone: "red",
            tip: needs + " open question" + (needs === 1 ? "" : "s") + " or card" + (needs === 1 ? "" : "s") + " waiting for you on this dot"
        }, {
            k: "working",
            label: "working",
            n: lw.working || 0,
            tip: (lw.working || 0) + " agent" + (lw.working === 1 ? "" : "s") + " running on this dot now"
        }, {
            k: "waiting",
            label: "waiting",
            n: lw.queued || 0,
            tone: "wait",
            tip: (lw.queued || 0) + " job" + (lw.queued === 1 ? "" : "s") + " queued or waiting on this dot"
        } ],
        stage: at >= 0 ? {
            at: at,
            round: cur && cur.round,
            needs: L && L.needs,
            done: (L && L.stages || []).filter(x => x.done && x.round === (cur && cur.round || 1)).map(x => x.stage)
        } : null
    };
}

function foldCards(root) {
    root.querySelectorAll("div.card").forEach(c => {
        if (c.closest("details.fold")) return;
        const h = c.querySelector(":scope > h4");
        if (!h) return;
        const det = document.createElement("details"), sum = document.createElement("summary"), body = document.createElement("div");
        const hot = !!c.querySelector("li.hot") || /^(needs you|blocked)/i.test(h.textContent), n = c.querySelectorAll(":scope > ul > li").length;
        det.className = "card fold" + (hot ? " hot" : "") + (c.classList.contains("code-card") ? " code-card" : "");
        det.open = hot || c.classList.contains("open-row");
        const title = h.textContent.replace(/\s+/g, " ").trim();
        det.dataset.fold = /^needs you/i.test(title) ? "needs" : /^working/i.test(title) ? "working" : /^(waiting|next)/i.test(title) ? "waiting" : title.toLowerCase().split(/[^a-z]+/)[0];
        sum.innerHTML = esc(title.replace(/\s*[—·-]\s*\d+$/, "").replace(/ · read now from the repo$/, "")) + (/\d+$/.test(title) ? ` <span class="n">${esc(title.match(/\d+$/)[0])}</span>` : n ? ` <span class="n">${n}</span>` : "");
        body.className = "fold-body";
        h.remove();
        while (c.firstChild) body.appendChild(c.firstChild);
        det.append(sum, body);
        c.replaceWith(det);
    });
}

function wireGlance(root) {
    root.querySelectorAll("[data-gl]").forEach(el => el.onclick = () => {
        const d = root.querySelector(`details[data-fold="${el.dataset.gl}"]`);
        if (d) {
            d.open = true;
            d.scrollIntoView({
                block: "nearest",
                behavior: "smooth"
            });
        }
    });
}

function nowHtml(v) {
    if (!v) return "";
    const md = x => x.where ? ` <span style="color:var(--text-muted)">· ${esc(x.where)}</span>` : "";
    const dd = iso => {
        const t = new Date(iso);
        return isNaN(t) ? "" : `${t.getMonth() + 1}/${t.getDate()}`;
    };
    const card = (title, body) => `<div class="card"><h4>${title}</h4>${body}</div>`;
    const ul = (rows, cls) => `<ul>${rows.join("")}</ul>`;
    let h = "";
    if (v.needsYou.length) h += card(`Needs you — ${v.needsYou.length}`, ul(v.needsYou.map(q => `<li class="hot"><b>${esc(q.title)}</b>${md(q)}</li>`)) + `<div class="ask" style="cursor:pointer" onclick="openInbox('${esc(v.id)}')">Answer in the inbox</div>`);
    if (v.goal && v.facts && v.facts.goal && /^\s*goal owed by\b/i.test(v.goal.text || "")) v.goal = {
        ...v.goal,
        text: v.facts.goal.text
    };
    if (v.goal) {
        const g = v.goal, o = g.open || {}, COLS = [ [ "research", "Research" ], [ "data", "Needs data" ], [ "her", "Needs you" ] ];
        const col = ([k, cap]) => {
            const xs = o[k] || [];
            return `<div style="flex:1 1 0;min-width:0"><div style="font-size:11px;font-weight:600;color:var(--text-muted);margin-bottom:4px">${cap} · ${xs.length}</div>${xs.length ? xs.slice(0, 4).map(q => {
                const t = String(q.text || "").replace(/^needs you:\s*/i, "");
                return `<div style="font-size:12px;line-height:1.35;margin-bottom:5px" title="${esc(t)}">${esc(t.length > 70 ? t.slice(0, 69).replace(/\s+\S*$/, "") + "…" : t)}</div>`;
            }).join("") + (xs.length > 4 ? `<div style="font-size:11px;color:var(--text-muted)">+${xs.length - 4} more</div>` : "") : '<div style="font-size:12px;color:var(--text-muted)">none open</div>'}</div>`;
        };
        const any = COLS.some(([k]) => (o[k] || []).length);
        h += card(`Goal${g.stage ? " · " + esc(g.stage) : ""}`, (g.text ? `<p style="margin:0 0 8px">${esc(g.text)}</p>` : "") + (any ? `<div class="goal-cols" style="display:flex;gap:10px">${COLS.map(col).join("")}</div>` : '<p style="color:var(--text-muted);margin:0">no open questions on the goal yet</p>'));
    }
    if (v.owner) {
        const o = v.owner, st = o.state === "WAITING" ? `<span style="color:var(--wait)">waiting on ${esc(o.waitsOn || "someone")}</span>` : `<b>${esc((o.state || "no state").toLowerCase())}</b>`;
        h += card("Owner", `<p style="margin:0">${st} <span style="color:var(--text-muted)">· ${esc(o.folder)} · task ${esc(o.task || "")} ${esc(o.taskStatus || "")}${o.statusAt ? " · written " + dd(o.statusAt) + " " + new Date(o.statusAt).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit"
        }) : ""}</span></p>${o.newest ? `<p style="margin:6px 0 0">${esc(o.newest)}</p>` : ""}${(o.problems || []).length ? `<p style="margin:6px 0 0;color:var(--red)">${esc(o.problems.join("; "))}</p>` : ""}`);
    }
    h += card(`Working now — ${v.working.length}`, v.working.length ? ul(v.working.map(t => `<li><b>${esc(t.name)}</b>${md(t)}<br><span style="color:var(--text-muted)">running${t.line ? " · " + esc(t.line) : ""}</span></li>`)) : '<p style="color:var(--text-muted)">no agent running on it right now</p>');
    const wt = v.waiting || [];
    if (wt.length) h += card(`Waiting — ${wt.length}`, ul(wt.map(t => `<li><b>${esc(t.name)}</b>${md(t)}<br><span style="color:var(--wait)">${esc(t.kind || "waiting")}${t.resumes ? " · resumes " + esc(t.resumes) : ""}</span> <span style="color:var(--text-muted)">${esc(t.reason || t.line || "")}</span></li>`)));
    if (v.next.length) h += card("Next", ul(v.next.map(x => `<li>${esc(x.name)}${x.due ? ` <span style="color:var(--text-muted)">${esc(x.due)}</span>` : ""}${md(x)}</li>`)));
    if (v.finished.length) h += card("Just finished", ul(v.finished.map(t => `<li><b>${esc(dd(t.at))} ${esc(t.name)}</b> ${esc(t.result)}</li>`)));
    const docs = [ ...v.docs.latest, ...v.docs.past ], link = x => `<li><a href="${esc(macUrl(x.href))}" target="_blank" rel="noopener">${esc(x.label)}</a>${md(x)}</li>`;
    if (docs.length) h += card("Docs", ul(v.docs.latest.map(link)) + (v.docs.past.length ? `<details><summary style="cursor:pointer;color:var(--text-muted)">past · ${v.docs.past.length}</summary>${ul(v.docs.past.map(link))}</details>` : ""));
    if (v.convo && v.convo.length) h += card("Conversation — your newest words here", ul(v.convo.slice(0, 5).map(c => `<li><b>${esc(dd(c.at))}</b> ${esc(c.text)}${md(c)}</li>`)) + (v.convo.length > 5 ? `<details><summary style="cursor:pointer;color:var(--text-muted)">older · ${v.convo.length - 5}</summary>${ul(v.convo.slice(5).map(c => `<li><b>${esc(dd(c.at))}</b> ${esc(c.text)}${md(c)}</li>`))}</details>` : ""));
    if (v.code) h += codeCard(v.code);
    if (v.progress.length) h += card("Where it stands", ul(v.progress.slice(0, 4).map(l => `<li><b>${esc(l.day.slice(5).replace("-", "/"))}</b> ${esc(l.text)}</li>`)));
    {
        const pl = v.placement, ws = (v.parts || []).filter(p => p.why);
        if (pl || ws.length) h += `<details class="card fold" data-fold="why-here"><summary>Why here${pl && pl.fault ? ' <span style="color:var(--red)">· no reason</span>' : ""}</summary><div class="fold-body">${pl ? `<p style="margin:0 0 6px${pl.fault ? ";color:var(--red)" : ""}">${esc(pl.why || "")}</p>` : ""}${ws.length ? ul(ws.map(p => `<li><b>${esc(p.label || p.id)}</b> <span style="color:${/^no reason/.test(p.why) ? "var(--red)" : "var(--text-muted)"}">${esc(p.why)}</span></li>`)) : ""}</div></details>`;
    }
    return h;
}

function codeCard(c) {
    const muted = t => `<span style="color:var(--text-muted)">${t}</span>`, dd = iso => {
        const t = new Date(iso);
        return isNaN(t) ? "" : `${t.getMonth() + 1}/${t.getDate()}`;
    };
    const bar = (name, n, max) => `<div style="display:flex;align-items:center;gap:8px;font-size:12px;line-height:1.3;margin:2px 0"><span style="flex:0 0 38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--mono)">${esc(name)}</span><span style="flex:1;height:6px;background:var(--border);border-radius:3px;overflow:hidden"><span style="display:block;height:100%;width:${Math.max(3, Math.round(100 * n / max))}%;background:var(--text)"></span></span><span style="flex:0 0 auto;color:var(--text-muted);font-family:var(--mono)">${n}</span></div>`;
    const place = (r, label) => {
        if (r.remote) return `<li><b>${esc(label || r.name)}</b> ${muted("on the " + esc(r.where) + " · " + esc(r.vis))}</li>`;
        if (r.missing) return `<li class="hot"><b>${esc(label || r.path)}</b> folder is gone</li>`;
        const name = r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(label || r.name || r.path)}</a>` : `<b>${esc(label || r.name || r.path)}</b>`;
        const top = r.top || [], max = Math.max(1, ...top.map(t => t.files));
        return `<li>${name} ${muted(esc(r.path) + " · " + r.files + " files" + (r.url ? "" : " · private") + (r.lastCommit ? " · last commit " + dd(r.lastCommit) : ""))}${r.uncommitted ? ` <span style="color:var(--wait)">· ${r.uncommitted} not committed</span>` : ""}${top.length > 1 ? `<div style="margin:5px 0 2px">${top.map(t => bar(t.name, t.files, max)).join("")}</div>` : ""}</li>`;
    };
    let b = "";
    if (c.folder) b += `<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin:2px 0 4px">ITS FOLDER</div><ul>${place(c.folder, c.folder.path)}</ul>`;
    if (c.repos.length) b += `<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin:8px 0 4px">${c.via === "above" ? "IN THE REPO OF " + esc(byId[c.from] && byId[c.from].label || c.from) : c.via === "parts" ? "ITS PARTS · " + c.parts.map(p => esc(p.label)).join(", ") : "REPOS"}</div>` + `<ul>${(c.via === "own" ? c.repos.map(r => place(r)) : c.repos.map(r => `<li><b>${esc(r.name)}</b> ${muted(r.remote ? "on the " + esc(r.where) : r.files + " files" + (r.lastCommit ? " · last commit " + dd(r.lastCommit) : ""))}${r.uncommitted ? ` <span style="color:var(--wait)">· ${r.uncommitted} not committed</span>` : ""}</li>`)).join("")}</ul>`;
    const runs = c.via === "parts" ? [] : c.runs || [], job = j => `<li><b>${esc(j.name.replace(/^com\.susu\./, ""))}</b> ${muted(esc(j.when) + (j.runs.length ? " · " + esc(j.runs.filter(x => !/heartbeat\.mjs$/.test(x)).join(", ") || j.runs[0]) : ""))}</li>`;
    if (runs.length) b += `<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin:8px 0 4px">WHAT RUNS IT · ${runs.length} job${runs.length === 1 ? "" : "s"}</div><ul>${runs.slice(0, 4).map(job).join("")}</ul>` + (runs.length > 4 ? `<details><summary style="cursor:pointer;color:var(--text-muted)">all ${runs.length}</summary><ul>${runs.slice(4).map(job).join("")}</ul></details>` : ""); else if (c.via !== "parts" && c.npm && c.npm.length) b += `<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin:8px 0 4px">WHAT RUNS IT</div><p style="margin:0;font-size:12px">${esc(c.npm.join(" · "))}</p>`;
    const f = c.faults || [], fl = x => `<li style="${x.level === "red" ? "color:var(--red)" : "color:var(--wait)"}">${esc(x.text)}</li>`;
    if (f.length) b += `<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin:8px 0 4px">WHAT IS WRONG · ${f.length}</div><ul>${f.slice(0, 4).map(fl).join("")}</ul>` + (f.length > 4 ? `<details><summary style="cursor:pointer;color:var(--text-muted)">all ${f.length}</summary><ul>${f.slice(4).map(fl).join("")}</ul></details>` : "");
    if (c.tree) b += `<div class="ask" style="margin-top:8px"><a href="${esc(macUrl(c.tree.href))}" target="_blank" rel="noopener">every file, import and store</a> ${muted(c.tree.scannedAt ? "parsed " + esc(new Date(c.tree.scannedAt).toLocaleString("en-US", {
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
    })) : "")}</div>`;
    return `<div class="card code-card"><h4>Code ${muted("· read now from the repo")}</h4>${b}</div>`;
}

function factsCard(f) {
    const muted = t => `<span style="color:var(--text-muted)">${t}</span>`;
    const when = iso => {
        const t = new Date(iso);
        if (isNaN(t)) return "?";
        const now = new Date, hm = t.toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit"
        }).toLowerCase();
        return t.toDateString() === now.toDateString() ? `${hm} today` : `${t.getMonth() + 1}/${t.getDate()} ${hm}`;
    };
    const lab = t => `<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin:8px 0 3px;letter-spacing:.04em">${t}</div>`;
    let b = lab("GOAL") + (f.goal ? `<p style="margin:0">${esc(f.goal.text)}</p><p style="margin:2px 0 0;font-size:11px">${muted(esc(f.goal.from))}</p>` : `<p style="margin:0;color:var(--red)">no goal on record</p>`);
    b += lab("LAST RESULT") + (f.last ? `<p style="margin:0"><b>${esc(when(f.last.at))}</b> ${esc(f.last.text)}</p><p style="margin:2px 0 0;font-size:11px">${muted(esc(f.last.from))}</p>` : `<p style="margin:0;color:var(--text-muted)">no finished result on record</p>`);
    b += lab(`RUNNING NOW · ${f.running.length}`) + (f.running.length ? `<ul>${f.running.map(r => `<li><b>${esc(r.id)}</b> ${esc(r.what)} ${muted("since " + esc(when(r.since)) + (r.dot && r.dot !== f.dot ? " · " + esc(r.dot) : ""))}</li>`).join("")}</ul>` : `<p style="margin:0;color:var(--text-muted)">nothing running on it</p>`);
    b += lab(`BLOCKED · ${f.blocked.reduce((n, x) => n + x.ids.length, 0)}`) + (f.blocked.length ? `<ul>${f.blocked.map(x => `<li><b>${esc(x.ids.slice(0, 8).join(", "))}${x.ids.length > 8 ? " +" + (x.ids.length - 8) : ""}</b> <span style="color:${x.hers ? "var(--red)" : "var(--wait)"}">${esc(x.on)}</span></li>`).join("")}</ul>` : `<p style="margin:0;color:var(--text-muted)">nothing blocked</p>`);
    return `<div class="card facts-card"><h4>Now ${muted("· read " + esc(when(f.at)) + " from the live record")}</h4>${b}</div>`;
}

function fillNow(el) {
    const id = el.dataset.dot;
    fetch(macUrl("/api/dot-view?id=" + encodeURIComponent(id)), {
        cache: "no-store"
    }).then(r => r.ok ? r.json() : null).then(v => {
        if (!(v && el.isConnected && el.dataset.dot === id)) return;
        el.innerHTML = nowHtml(v);
        const pr = el.closest("#panel") || el.parentElement;
        if (el.parentElement && el.parentElement.querySelector("[data-glance]")) {
            foldCards(el);
            const set = (k, n) => {
                const b = el.parentElement.querySelector(`.gl-tile[data-gl="${k}"]`);
                if (b) {
                    b.querySelector("b").textContent = n;
                    b.classList.toggle(k === "needs" ? "red" : "wait", n > 0 && k !== "working");
                }
            };
            set("needs", (v.needsYou || []).length);
            set("working", (v.working || []).length);
            set("waiting", (v.waiting || []).length);
        } else if (el.parentElement && el.parentElement.querySelector("details.fold")) foldCards(el);
        if (pr) applyFacts(pr, v);
    }).catch(() => {});
}

function fillLiveRefs(el) {
    fetch(macUrl("/api/ref?dot=" + encodeURIComponent(el.dataset.dot))).then(r => r.json()).then(j => {
        if (!el.isConnected || !j.refs) return;
        el.querySelector("ul").innerHTML = j.refs.map(x => {
            const v = x.live || {}, when = new Date(v.readAt || Date.now()).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit"
            });
            const where = x.ref.kind === "file" ? `${x.ref.host === "company-mini" ? "company mini" : "Mac mini"} ${x.ref.path}` : x.ref.kind === "mittens" ? `Mittens ${x.ref.path}` : x.ref.path;
            return `<li class="${v.ok ? "" : "hot"}"><b>${esc(v.ok ? v.value : "unreachable")}</b> <span style="color:var(--text-muted)">${esc(where)} · read ${esc(when)}${v.stale ? " (cached)" : ""}</span>${x.text ? `<br><span style="color:var(--text-muted)">${esc(x.text.slice(0, 120))}</span>` : ""}</li>`;
        }).join("");
    }).catch(() => {
        if (el.isConnected) el.querySelector("ul").innerHTML = '<li class="hot">could not read the live value</li>';
    });
}

const esc = x => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

document.querySelectorAll("#pTabs .tab").forEach(b => b.onclick = () => {
    if (panelNode && !b.disabled) openPanel(panelNode, b.dataset.tab);
});

function closePanel() {
    setDrawer(false);
    panel.classList.remove("wide", "mini");
    panelTab = null;
    closeLeaf();
    panelNode = null;
}

function setDrawer(on) {
    if (on && DOC) docPane(false);
    panel.classList.toggle("open", !!on);
    if (!on) panel.classList.remove("wide");
    syncPanelW();
}

function toggleDrawer(n) {
    if (panel.classList.contains("open") && panelNode && panelNode.id === n.id) return setDrawer(false);
    openPanel(n, hasFlow(n) ? "flow" : "status");
}

window.nsEscape = () => {
    if (CODE) return codePane(null);
    if (DOC) return docPane(false);
    if (panel.classList.contains("open")) return setDrawer(false);
    if (LEAF) return closeLeaf();
    if (ROOT) return setRoot(null);
};

document.getElementById("pFold").onclick = () => {
    if (panelNode) openPanel(panelNode, "fold");
};

(function() {
    const grip = document.getElementById("pGrip");
    let drag = null;
    grip.addEventListener("pointerdown", e => {
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        drag = panel.classList.contains("wide") ? "pww" : "pw";
        panel.classList.add("dragging");
    });
    grip.addEventListener("pointermove", e => {
        if (!drag) return;
        const right = panel.classList.contains("mini") ? 16 : 0;
        const w = Math.round(Math.max(PW[drag][1], Math.min(innerWidth - 240, innerWidth - right - e.clientX)));
        document.documentElement.style.setProperty("--" + drag, w + "px");
        store.set("ns." + drag, w);
        syncPanelW();
    });
    const end = () => {
        if (!drag) return;
        drag = null;
        panel.classList.remove("dragging");
        syncPanelW();
        if (window.redrawFocus) window.redrawFocus();
    };
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
    grip.addEventListener("dblclick", () => {
        const k = panel.classList.contains("wide") ? "pww" : "pw";
        store.set("ns." + k, "");
        applyPW();
    });
    addEventListener("resize", syncPanelW);
    applyPW();
})();

async function resumeConvo(id, cwd) {
    tick(`<b>north-star</b> · opening Terminal: claude --resume ${id.slice(0, 8)}…`);
    try {
        const r = await api("/api/resume", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                cliSessionId: id,
                cwd: cwd
            })
        });
        const j = await r.json();
        tick(j.ok ? `<b>north-star</b> · resumed in Terminal` : `<b>north-star</b> · could not resume: ${j.error}`);
    } catch (e) {
        tick(`<b>north-star</b> · could not resume: ${e.message}`);
    }
}

document.getElementById("pClose").onclick = () => setDrawer(false);

{
    const f = document.getElementById("docFab"), c = document.getElementById("docClose");
    if (f) f.onclick = () => window.nsOpenVisual();
    if (c) c.onclick = () => docPane(false);
}

{
    const pb = document.getElementById("panelBtn");
    if (pb) pb.onclick = () => {
        if (panel.classList.contains("open")) return setDrawer(false);
        const t = LEAF && byId[LEAF] || nodes[0];
        if (t) openPanel(t, hasFlow(t) ? "flow" : "status");
    };
}

async function sendMsg() {
    const inp = document.getElementById("pInput");
    const v = inp.value.trim();
    if (!v) return;
    if (panelNode && (panelNode.type === "intent" || panelNode.type === "agent")) {
        inp.value = "";
        return window.replyIntent(panelNode, v);
    }
    const project = panelNode ? panelNode.parent || panelNode.id : "northstar";
    window.sendIntent(v, project);
    try {
        const r = await api("/api/inbox/note", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                project: project,
                text: v
            })
        });
        const j = await r.json();
        tick(r.ok ? `<b>${project}</b> · saved as ${j.id} — the next ${project} run reads it` : `<b>${project}</b> · not saved: ${esc(j.error)}`);
        if (r.ok) inp.value = "";
    } catch (e) {
        tick(`<b>${project}</b> · not saved: ${esc(e.message)}`);
    }
}

window.nsPaneContext = () => {
    const n = panelNode && !String(panelNode.id).startsWith("__") && panelNode || LEAF && byId[LEAF] || null;
    const q = new URLSearchParams(location.search).get("q");
    return n ? {
        dot: n.id,
        item: n.label || n.id
    } : {
        item: q ? `the map, searching ${q}` : "the whole map"
    };
};

document.getElementById("pSend").onclick = sendMsg;

document.getElementById("pInput").addEventListener("keydown", e => {
    if (e.key === "Enter") sendMsg();
});

const overlay = document.getElementById("overlay");

function openSync() {
    const d = new Date;
    document.getElementById("syncSub").textContent = d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric"
    }) + ` · ${situationLine()}`;
    document.getElementById("syncBody").innerHTML = (DATA.sync || []).map(([id, txt], i) => `<div class="sync-item"><div class="n">${i + 1}</div><p onclick="jumpTo('${id}')">${txt}</p></div>`).join("");
    overlay.classList.add("open");
}

window.jumpTo = id => {
    overlay.classList.remove("open");
    openDot(id);
};

document.getElementById("syncBtn").onclick = openSync;

overlay.addEventListener("click", e => {
    if (e.target === overlay) overlay.classList.remove("open");
});

const tickerEl = document.getElementById("ticker");

let tickI = 0;

function tickFit(html) {
    return String(html).split(" · ").map(p => p.replace(/ (?![^<]*>)/g, " ")).join(" · ");
}

let tkMaxH = 0, tkW = 0;

function tickH() {
    if (tkW !== window.innerWidth) {
        tkW = window.innerWidth;
        tkMaxH = 0;
        tickerEl.style.minHeight = "";
    }
    const h = tickerEl.offsetHeight || 34;
    if (h > tkMaxH) {
        tkMaxH = h;
        tickerEl.style.minHeight = h + "px";
    }
    document.documentElement.style.setProperty("--tk-h", tkMaxH + "px");
}

function tick(html) {
    tickerEl.innerHTML = tickFit(html);
    tickH();
}

if (window.ResizeObserver) new ResizeObserver(tickH).observe(tickerEl);

function ago(t) {
    const m = Math.round((Date.now() - new Date(t)) / 6e4);
    return m < 1 ? "just now" : m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago — is the Mac asleep?`;
}

setInterval(() => {
    const T = DATA.ticker || [];
    if (!saver && T.length) tick(T[tickI++ % T.length]);
}, 5e3);

let HEALTH = {}, LIVE = {
    working: null,
    workers: []
};

function workerNames(workers, n) {
    const w = workers || [];
    if (!w.length) return "";
    return w.slice(0, n).map(x => x.label).filter(Boolean).join(" · ") + (w.length > n ? ` +${w.length - n}` : "");
}

const LIVE_KINDS = new Set([ "owner", "worker", "session" ]);

let STATE_OWNERS = null;

async function stateRuns() {
    try {
        const r = await api("/api/state", {
            cache: "no-store"
        });
        if (!r.ok) return [];
        const all = (await r.json()).rows || [], rows = all.filter(x => x.state === "working" && LIVE_KINDS.has(x.kind));
        STATE_OWNERS = {
            owners: all.filter(x => x.kind === "owner"),
            macs: all.filter(x => x.kind === "machine")
        };
        STATE_LIVE = rows;
        window.NS_LIVE_WORKING = rows.length;
        window.dispatchEvent(new CustomEvent("ns:live", {
            detail: {
                working: rows.length
            }
        }));
        return rows.filter(x => x.dot && (x.kind === "owner" || x.kind === "worker")).map(x => ({
            id: x.id,
            project: x.dot,
            label: String(x.title || x.label || "").slice(0, 60),
            handle: x.label || null,
            now: String(x.doing || ""),
            kind: "owner-" + x.kind,
            since: x.clock && x.clock.in
        }));
    } catch {
        return [];
    }
}

async function renderChrome() {
    if (PUBLIC) return renderPublicChrome();
    try {
        const r = await api("/api/health", {
            cache: "no-store"
        });
        if (r.ok) HEALTH = await r.json();
    } catch {}
    const h = {
        ...DATA.health || {},
        ...HEALTH
    };
    const workers = h.workers || [];
    const ownerRuns = await stateRuns();
    const working = STATE_LIVE ? STATE_LIVE.length : h.agentsWorking ?? (DATA.projects || []).filter(p => p.status === "working").length;
    const names = workerNames(workers.filter(x => !x.company), 2);
    const partsOf = R => STATE_LIVE ? liveParts(STATE_LIVE) : R && R.tasks.length + R.sessions.length === working ? agentsParts(working, R.tasks.length) : "";
    setAgentsInd(working, names, true, "", partsOf(AGENT_ROWS));
    if (working) loadAgentRows().then(R => {
        const p = partsOf(R);
        if (p) setAgentsInd(working, names, true, "", p);
    });
    setUdInd(null);
    LIVE = {
        working: working,
        workers: [ ...workers, ...ownerRuns.filter(x => !workers.some(w => w.id === x.id)) ],
        udMini: null
    };
    if (panelNode && panelNode.id === "__situation" && panel.classList.contains("open")) openSituationPanel();
    if (panelNode && panelNode.id === "__agents" && panel.classList.contains("open")) openAgentsPanel();
    if ((DATA.ticker || []).length) tick(DATA.ticker[0]);
    const b = document.getElementById("inboxBadge");
    const n = Math.max(0, (DATA.inboxOpen || 0) - (window.NS_NOT_YET || 0));
    b.textContent = n;
    b.hidden = !n;
    const mb = document.getElementById("moreBadge");
    if (mb) {
        mb.hidden = !n;
        mb.title = n ? `${n} in the inbox` : "";
    }
    const mbtn = document.getElementById("moreBtn");
    if (mbtn) mbtn.setAttribute("aria-label", n ? `Menu, ${n} in the inbox` : "Menu");
}

const MITTENS_PATH = "M13.86.64c1.75.83,1.14,3.05.41,4.52l-2.68,5.37c-.79,1.95-2.09,3.45-4.1,4.15-.65.23-1.3.36-1.99.42l-5.5-.58V2.86C0,1.7.58.66,1.66.23,2.03.08,2.4,0,2.81,0h5.52c.66,0,1.29.26,1.78.68.56.47.83,1.14.91,1.84l.02-.48c.44-1.17,1.64-1.95,2.82-1.39ZM8.64,6.1c0-.44-.36-.8-.8-.8s-.8.36-.8.8.36.8.8.8.8-.36.8-.8ZM5.66,6.68c0-.56-.46-1.02-1.02-1.02s-1.02.46-1.02,1.02.46,1.02,1.02,1.02,1.02-.46,1.02-1.02ZM7.71,8.85c-.91.7-1.72.71-2.63,0-.1-.08-.23-.07-.31.03-.07.09-.04.22.07.3,1.08.81,2.04.81,3.12-.01.1-.07.11-.2.05-.28-.07-.1-.2-.12-.3-.04Z";

const MITTENS_BOT = `<svg class="ico bot" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" class="bot-disc"/><path class="bot-face" transform="translate(5.6 5.3) scale(.86)" d="${MITTENS_PATH}"/></svg>`;

function agentsParts(n, tasks) {
    if (!n) return "";
    const t = Math.min(tasks, n), s = n - t;
    return [ t ? `${t} task worker${t === 1 ? "" : "s"}` : "", s ? `${s} Claude session${s === 1 ? "" : "s"} no task owns (your own Claude Code chats, owner sessions)` : "" ].filter(Boolean).join(" + ");
}

function setAgentsInd(n, names, clickable, queued, parts) {
    const box = document.getElementById("healthChips");
    if (!box) return;
    const talk = PUBLIC ? window.NS_TALK || null : null;
    const sig = n + "|" + (names || "") + "|" + (clickable ? 1 : 0) + "|" + (queued || "") + "|" + (parts || "") + "|" + (talk ? JSON.stringify(talk) : "");
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.querySelectorAll(".agents-ind:not(.ud-ind)").forEach(el => el.remove());
    if (talk && talk.icons) {
        const her = document.createElement("div");
        her.className = "agents-ind her-ind";
        her.id = "herChip";
        her.title = talk.title;
        her.setAttribute("aria-label", talk.title);
        her.innerHTML = `<span class="devs">${talk.icons}</span>`;
        const ud0 = box.querySelector(".ud-ind");
        ud0 ? box.insertBefore(her, ud0) : box.appendChild(her);
    }
    if (!n && !queued) return;
    const el = document.createElement(clickable ? "button" : "div");
    el.className = "agents-ind" + (!n ? " off" : "");
    el.id = "agentsChip";
    const label = `${n} working` + (parts ? ` = ${parts}` : "") + (queued ? ` · ${queued}` : "");
    el.title = clickable ? `${label} -- see each one` : label;
    el.setAttribute("aria-label", clickable ? `${label}, show them` : label);
    const count = n ? `<b>${n}</b><span class="lbl">${names ? "working" : `agent${n === 1 ? "" : "s"} working`}${queued ? ` · ${esc(queued)}` : ""}</span>` : queued ? `<span class="lbl">${esc(queued)}</span>` : "";
    el.innerHTML = `<span class="pulse" aria-hidden="true"></span>${MITTENS_BOT}${count}${names ? `<span class="who">${esc(names)}</span>` : ""}`;
    if (clickable) el.onclick = PUBLIC ? openPublicAgentsPanel : openAgentsPanel;
    const ud = box.querySelector(".ud-ind");
    ud ? box.insertBefore(el, ud) : box.appendChild(el);
}

function openLivePanel() {
    const R = STATE_LIVE || [];
    panelNode = {
        id: "__agents",
        parent: "northstar"
    };
    panel.classList.remove("wide", "mini");
    panel.classList.add("open");
    document.getElementById("pTabs").style.display = "none";
    syncPanelW();
    document.getElementById("pTitle").textContent = "Agents working";
    const p = liveParts(R);
    pStatus.classList.remove("on-demand");
    document.getElementById("pStatus").innerHTML = `<span class="dot"></span><span>${R.length ? `${R.length} working` : "none working"}${p ? " · " + esc(p) : ""}</span>`;
    const since = t => {
        const m = Math.round((Date.now() - Date.parse(t)) / 6e4);
        return isNaN(m) ? "" : m < 90 ? `${m} min` : `${(m / 60).toFixed(1)} h`;
    };
    const kind = k => ({
        owner: "owner",
        worker: "helper",
        session: "chat"
    }[k] || k);
    const row = x => `<div class="agent-row"${x.dot ? ` style="cursor:pointer" data-dot="${esc(x.dot)}"` : ""}>\n      <div class="agent-top"><b>${esc(String(x.title || x.label || x.id).slice(0, 80))}</b><span class="agent-kind">${esc(kind(x.kind))}${x.place && x.place.mac ? " · " + esc(x.place.mac) : ""}${x.clock && x.clock.in ? " · " + esc(since(x.clock.in)) : ""}</span></div>\n      <div class="agent-now">${esc(String(x.doing || "working").slice(0, 160))}${x.dot && FULL.e[x.dot] ? " · " + esc(FULL.e[x.dot].label) : ""}</div></div>`;
    const fl = window.NSFleet ? NSFleet.html(FLEET) : "";
    const own = ownersByMacHtml();
    const pb = document.getElementById("pBody");
    pb.innerHTML = (R.length ? R.map(row).join("") : '<div class="agent-empty">Nothing is running right now.</div>') + own + fl;
    pb.querySelectorAll(".own-row[data-dot]").forEach(el => {
        el.onclick = () => {
            location.href = "/item.html?id=dot:" + encodeURIComponent(el.dataset.dot);
        };
    });
    pb.querySelectorAll(".agent-row[data-dot]:not(.own-row)").forEach(el => {
        el.onclick = () => {
            const d = el.dataset.dot, e = FULL.e[d];
            if (e && e.type !== "hub") return openBig(d);
            const n = byId[d] || flashTarget(d);
            if (n) openPanel(n);
        };
    });
}

const NO_IDS = t => String(t || "").replace(/\s*\((?:[^()]*\b(?:[TVRQD]\d{3,}|R\d{8,}\w*)\b[^()]*)\)/g, "").replace(/\b(?:task |raise |card )?(?:[TVQD]\d{3,}|R\d{8,}\w*)\b[,:]?\s*/g, "").replace(/\s{2,}/g, " ").trim();

function ownersByMacHtml() {
    const S = STATE_OWNERS;
    if (!S || !S.owners.length) return "";
    const seatName = id => ((FLEET && FLEET.seats || []).find(x => x.id === id) || {}).name || {
        icloud: "iCloud",
        mac: "this Mac's login"
    }[id] || id;
    const word = x => x.status && x.status !== "live" ? x.status : {
        working: "working now",
        waiting: "waiting",
        idle: "resting",
        blocked: "blocked",
        held: "held",
        unknown: "quiet"
    }[x.state] || x.state || "quiet";
    const nameOf = n => {
        const o = S.owners.find(y => y.name === n);
        return o && o.title ? o.title : n.replace(/-owner$/, "").replace(/-/g, " ");
    };
    const clean = t => NO_IDS(t).replace(/\b([a-z][a-z0-9]*(?:-[a-z0-9]+)*-owner)\b/gi, (m, n) => nameOf(n.toLowerCase())).replace(/\s*->\s*/g, " to ");
    const cut = (t, n) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, "") + "...";
    const sameAs = (a, b) => String(b || "").toLowerCase().startsWith(String(a || "").toLowerCase());
    const macs = [ ...new Set(S.owners.map(x => x.place && x.place.mac || "home")) ];
    const macTitle = k => ((S.macs.find(m => m.id === "mac:" + k) || {}).title || k).replace(/^home Mac$/, "Home Mac");
    const one = x => `<div class="agent-row own-row"${x.dot ? ` style="cursor:pointer" data-dot="${esc(x.dot)}"` : ""} title="Open its goal, progress, how it works and where it runs">\n      <div class="agent-top"><b>${esc(clean(x.title || x.name))}</b><span class="agent-kind">${esc(word(x))}${x.place && x.place.seat ? " · seat " + esc(seatName(x.place.seat)) : ""}</span></div>\n      ${x.role && !sameAs(x.title, x.role) ? `<div class="agent-now">${esc(cut(clean(x.role), 150))}</div>` : ""}\n      ${x.doing && x.state !== "unknown" ? `<div class="agent-now" style="color:var(--text-muted,#999)">Now: ${esc(cut(clean(x.doing), 140))}</div>` : ""}</div>`;
    const order = x => ({
        working: 0,
        waiting: 1,
        blocked: 1,
        idle: 2
    }[x.state] ?? 3);
    return `<div class="ud-sec"><div class="ud-h">OWNERS ON EACH MAC · ${S.owners.length}</div><div class="agent-now">Every owner registers itself when it starts. Tap one for its goal, progress, how it works and its Mac.</div>` + macs.map(k => `<div class="ud-h" style="margin-top:10px">${esc(macTitle(k))}</div>` + S.owners.filter(x => (x.place && x.place.mac || "home") === k).sort((a, b) => order(a) - order(b) || String(a.title).localeCompare(String(b.title))).map(one).join("")).join("") + "</div>";
}

const UD_ICO = '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2.5" y="4.5" width="11" height="7" rx="1.5"/><path d="M6 13.5h4M8 11.5v2"/></svg>';

function udLine(u) {
    if (!u) return "";
    if (u.line) return u.line;
    const state = !u.up ? "not reachable" : !u.loggedIn ? "Claude signed out" : `${u.used}/${u.cap} running`;
    return [ state, u.queued ? `${u.queued} queued` : "", u.memFreePct != null && u.up ? `${u.memFreePct}% memory free` : "" ].filter(Boolean).join(" · ");
}

function setUdInd(u) {
    const box = document.getElementById("healthChips");
    if (!box || PUBLIC) return;
    const sig = u ? JSON.stringify([ u.up, u.loggedIn, u.state, u.used, u.cap, u.queued, u.stalled, u.memFreePct, (u.jobs || []).map(j => j.title + j.status).join("|") ]) : "";
    let el = box.querySelector(".ud-ind");
    if (!u) {
        if (el) el.remove();
        return;
    }
    if (el && el.dataset.sig === sig) return;
    if (!el) {
        el = document.createElement("button");
        el.className = "agents-ind ud-ind";
        el.id = "udChip";
        el.onclick = openAgentsPanel;
        box.appendChild(el);
    }
    el.dataset.sig = sig;
    const line = udLine(u), names = (u.jobs || []).filter(j => j.status === "running").map(j => j.title).join(" · ");
    el.classList.toggle("down", !u.up || !u.loggedIn);
    el.classList.toggle("stalled", u.state === "stalled");
    const word = u.state === "stalled" ? `${u.stalled} stalled` : u.state === "idle" ? "idle" : u.queued ? `${u.queued} queued` : "";
    el.title = `UD mini (company Mac mini, company Claude): ${line}${names ? " -- " + names : ""}. Separate from your agents.`;
    el.setAttribute("aria-label", `UD mini, ${line}, show`);
    el.innerHTML = `${UD_ICO}<span class="lbl">UD mini</span><b>${u.up && u.loggedIn ? `${u.used}/${u.cap}` : "off"}</b>${word ? `<span class="st${u.state === "stalled" ? " st-stalled" : ""}">${esc(word)}</span>` : ""}${names ? `<span class="who">${esc(names)}</span>` : ""}`;
}

function publicWork(a, nameOf) {
    if (!a || !a.live) return null;
    const ids = a.live === "ok" ? Object.keys(a.at || {}).filter(nameOf) : [], last = a.last && a.last.ids.filter(nameOf).length ? {
        day: a.last.day,
        ids: a.last.ids.filter(nameOf)
    } : null;
    return {
        ids: ids,
        last: last,
        line: ids.length ? "Being worked on now" : a.live === "ok" ? "" : "Live state is not available right now"
    };
}

window.publicWork = publicWork;

function newestStep(now, today = Date.now()) {
    if (!now || !now.line || !/^20\d\d-\d\d-\d\d$/.test(now.day || "")) return "";
    const back = new Date(today - 2 * 864e5).toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });
    return now.day >= back ? `${lastDay(now.day)}: ${now.line}` : "";
}

function publicTitle(W, nowOf) {
    const ids = W.ids.length ? W.ids : W.last ? W.last.ids : [];
    return ids.some(id => newestStep(nowOf(id))) ? "What is being built" : W.ids.length ? "Projects being worked on" : "Projects last worked on";
}

function publicSentence(why) {
    return String(why || "").replace(/<[^>]+>/g, "").trim().split(/(?<=[.!?])\s+/)[0].replace(/ -- /g, " – ");
}

const lastDay = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
});

function setPublicWorkInd(line, names, on) {
    const box = document.getElementById("healthChips");
    if (!box) return;
    const sig = "w|" + line + "|" + names;
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.querySelectorAll(".agents-ind:not(.ud-ind)").forEach(el => el.remove());
    if (!line) return;
    const el = document.createElement("button"), said = line + (names ? ": " + names : "");
    el.className = "agents-ind said" + (on ? "" : " off");
    el.id = "agentsChip";
    el.title = said;
    el.setAttribute("aria-label", said + ", show");
    el.innerHTML = `<span class="pulse" aria-hidden="true"></span>${MITTENS_BOT}<span class="lbl">${esc(on ? "worked on now" : line.toLowerCase())}</span>${on ? '<span class="lbl-s">now</span>' : ""}${names ? `<span class="who">${esc(names)}</span>` : ""}`;
    el.onclick = openPublicAgentsPanel;
    box.appendChild(el);
}

function renderPublicChrome() {
    const a = DATA.activity || {}, n = a.working || 0, labels = (a.labels || []).join(", ");
    const W = publicWork(a, id => (FULL.e[id] || {}).label);
    if (W) {
        const names = l => l.map(id => FULL.e[id].label).join(", "), on = names(W.ids), was = W.last ? `Last worked on ${lastDay(W.last.day)}` : "";
        LIVE = {
            working: W.ids.length,
            workers: W.ids.map((id, i) => ({
                id: "agent" + i,
                label: "agent"
            }))
        };
        setPublicWorkInd(on ? W.line : was || W.line, on, !!on);
        if (panelNode && panelNode.id === "__agents" && panel.classList.contains("open")) openPublicAgentsPanel();
        DATA.ticker = [ `<b>north star</b> · ${PUBLIC_LINE}`, on ? `<b>being worked on now</b> · ${esc(on)}` : was ? `<b>last worked on</b> · ${lastDay(W.last.day)} · ${esc(names(W.last.ids.slice(0, 3)))}` : "", DATA.generatedAt ? `<b>map</b> · rebuilt ${ago(DATA.generatedAt).replace(/ — .*$/, "")}` : "" ].filter(Boolean);
        DATA.ticker.forEach(tick);
        tick(DATA.ticker[0]);
        const lg = document.getElementById("legendGap");
        if (lg) lg.hidden = true;
        return;
    }
    const wt = a.waiting ?? a.asleep ?? (window.NS_PRESENCE || {}).waiting;
    const rest = [ wt ? `${wt} waiting` : "", a.queued ? `${a.queued} queued` : "" ].filter(Boolean).join(" · ");
    LIVE = {
        working: n,
        workers: Array.from({
            length: n
        }, (_, i) => ({
            id: "agent" + i,
            label: "agent"
        }))
    };
    const pw = a.workers || [];
    const last = !n && !rest && a.last && a.last.ids.length ? {
        day: lastDay(a.last.day),
        names: a.last.ids.map(id => (FULL.e[id] || {}).label).filter(Boolean)
    } : null;
    setAgentsInd(n, labels, pw.length > 0 || n > 0 || !!rest || !!last, rest || (last ? `last worked on ${last.day}` : ""));
    if (panelNode && panelNode.id === "__agents" && panel.classList.contains("open")) openPublicAgentsPanel();
    DATA.ticker = [ `<b>north star</b> · ${PUBLIC_LINE}`, ...n || rest ? [ `<b>${n}</b> working${rest ? " · " + rest : ""} right now${labels ? " · " + esc(labels) : ""}` ] : last ? [ `<b>last worked on</b> · ${last.day} · ${last.names.slice(0, 3).map(esc).join(", ")}${last.names.length > 3 ? ` +${last.names.length - 3}` : ""}` ] : [], ...DATA.generatedAt ? [ `<b>map</b> · rebuilt ${ago(DATA.generatedAt).replace(/ — .*$/, "")}` ] : [] ];
    const talkLine = typeof window.nsTalkLine === "function" ? window.nsTalkLine() : "";
    if (talkLine) DATA.ticker.unshift(`<b>live</b> · ${esc(talkLine)}`);
    if (a.paused) DATA.ticker.unshift(`<b>out of usage</b>${a.paused.until ? " until " + esc(a.paused.until) : ""} · most agents paused, requests wait in the queue`);
    tick(DATA.ticker[0]);
    const lg = document.getElementById("legendGap");
    if (lg) lg.hidden = true;
}

let AGENT_ROWS = null, AGENT_ROWS_AT = 0, FLEET = null;

async function loadAgentRows() {
    if (AGENT_ROWS && Date.now() - AGENT_ROWS_AT < 8e3) return AGENT_ROWS;
    try {
        const r = await api("/api/voice/working?done=0", {
            cache: "no-store"
        });
        if (r.ok) {
            const j = await r.json();
            const g = (j.board?.groups || []).find(x => x.key === "working");
            FLEET = j.fleet || null;
            if (g) {
                AGENT_ROWS = herWorkingRows(g.rows);
                AGENT_ROWS_AT = Date.now();
            }
        }
    } catch {}
    if (AGENT_ROWS && Date.now() - AGENT_ROWS_AT > 6e4) AGENT_ROWS = null;
    return AGENT_ROWS;
}

function herWorkingRows(rows) {
    const hers = (rows || []).filter(r => !/company/i.test(r.machine || ""));
    const isSession = r => !!r.session && !r.parent;
    return {
        tasks: hers.filter(r => !isSession(r)),
        sessions: hers.filter(isSession)
    };
}

window.herWorkingRows = herWorkingRows;

function liveParts(rows) {
    const onDot = rows.filter(x => x.dot && x.kind !== "session").length, other = rows.length - onDot;
    return other ? `${onDot} on map dots + ${other} not on a dot` : "";
}

function openAgentsPanel() {
    if (STATE_LIVE) return openLivePanel();
    const w = (LIVE.workers || []).filter(x => !x.company), u = LIVE.udMini;
    const open0 = panelNode && panelNode.id === "__agents" && panel.classList.contains("open");
    panelNode = {
        id: "__agents",
        parent: "northstar"
    };
    panel.classList.remove("wide", "mini");
    panel.classList.add("open");
    document.getElementById("pTabs").style.display = "none";
    syncPanelW();
    document.getElementById("pTitle").textContent = "Agents working";
    const kind = k => ({
        task: "voice task",
        routine: "routine",
        conversation: "chat",
        session: "chat"
    }[k] || k || "agent");
    const mins = s => s == null ? "" : s < 90 ? `${Math.round(s)}s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`;
    const B = AGENT_ROWS;
    if (B) {
        const n = B.tasks.length + B.sessions.length;
        pStatus.classList.remove("on-demand");
        document.getElementById("pStatus").innerHTML = `<span class="dot"></span><span>${n ? `${n} working` : "none working"}${B.sessions.length ? ` · ${B.tasks.length} task${B.tasks.length === 1 ? "" : "s"}, ${B.sessions.length} session${B.sessions.length === 1 ? "" : "s"}` : ""}</span>`;
        const row = (x, k) => `<div class="agent-row" style="cursor:pointer" onclick="jumpToWorker('${esc(x.id)}')">\n      <div class="agent-top"><b>${esc(x.title || x.id || "agent")}</b><span class="agent-kind">${esc(k)}${x.machine ? " · " + esc(x.machine) : ""}${x.state && x.state !== "working" ? " · " + esc(x.state) : ""}${x.elapsedSeconds != null ? ` · ${mins(x.elapsedSeconds)}` : ""}</span></div>\n      <div class="agent-now">${esc(x.line || "working")}</div></div>`;
        const fl = window.NSFleet ? NSFleet.html(FLEET) : "";
        document.getElementById("pBody").innerHTML = (n ? B.tasks.map(x => row(x, "task")).join("") + (B.sessions.length ? `<div class="ud-sec"><div class="ud-h">CLAUDE SESSIONS NO TASK OWNS</div><div class="agent-now">Your own Claude Code chats and owner sessions; counted in the number, not started by Mittens.</div>${B.sessions.map(x => row(x, "session")).join("")}</div>` : "") : '<div class="agent-empty">Nothing is running right now.</div>') + fl;
    } else {
        pStatus.classList.remove("on-demand");
        document.getElementById("pStatus").innerHTML = `<span class="dot"></span><span>${w.length ? w.length + " running" : "none running"}</span>`;
        document.getElementById("pBody").innerHTML = w.length ? w.map(x => `\n    <div class="agent-row" style="cursor:pointer" onclick="jumpToWorker('${esc(x.id)}')">\n      <div class="agent-top"><b>${esc(x.label || x.id || "agent")}</b><span class="agent-kind">${esc(kind(x.kind))}${x.elapsedSeconds != null ? ` · ${mins(x.elapsedSeconds)}` : ""}</span></div>\n      <div class="agent-now">${esc(x.now || "working")}</div>\n    </div>`).join("") : '<div class="agent-empty">Nothing is running right now.</div>';
    }
    if (!open0 || !B || Date.now() - AGENT_ROWS_AT >= 8e3) loadAgentRows().then(r => {
        if (r && r !== B && panelNode && panelNode.id === "__agents" && panel.classList.contains("open")) openAgentsPanel();
    });
    if (u) document.getElementById("pBody").innerHTML += `<div class="ud-sec"><div class="ud-h">${UD_ICO}UD MINI · company Claude${u.plan ? ` (${esc(u.plan)})` : ""}</div>\n    <div class="agent-now">${esc(udLine(u))}${u.why ? " · " + esc(u.why) : ""}</div>\n    ${(u.jobs || []).map(j => `<div class="agent-row" style="cursor:pointer" onclick="jumpToWorker('${esc(j.id)}')">\n      <div class="agent-top"><b>${esc(j.title || j.id)}</b><span class="agent-kind">${esc(j.id)} · ${j.status === "queued" ? "queued" : esc(mins(j.elapsedSeconds)) + (j.stalled ? ` · stalled, no output ${esc(mins(j.idleSeconds))}` : "")}</span></div>\n      <div class="agent-now">${esc(j.now || "")}${j.dot ? " · " + esc(j.dot) : ""}</div></div>`).join("") || '<div class="agent-empty">Nothing running on the UD mini.</div>'}</div>`;
}

window.openAgentsPanel = openAgentsPanel;

let PUB_FLEET = null;

function openPublicAgentsPanel() {
    const a = DATA.activity || {}, w = a.workers || [];
    panelNode = {
        id: "__agents",
        parent: "northstar"
    };
    panel.classList.remove("wide", "mini");
    panel.classList.add("open");
    document.getElementById("pTabs").style.display = "none";
    syncPanelW();
    const W = publicWork(a, id => (FULL.e[id] || {}).label);
    document.getElementById("pTitle").textContent = W ? publicTitle(W, id => (FULL.e[id].det || {}).now) : "What the agents are building";
    if (W) {
        const says = id => publicSentence((FULL.e[id].det || {}).why), step = id => newestStep((FULL.e[id].det || {}).now), row = (id, day) => `<div class="agent-row" style="cursor:pointer" onclick="jumpTo('${esc(id)}')"><div class="agent-top"><b>${esc(FULL.e[id].label)}</b></div>${says(id) ? `<div class="agent-what">${esc(says(id))}</div>` : ""}${step(id) ? `<div class="agent-now">${esc(step(id))}</div>` : day ? `<div class="agent-now">last moved ${esc(lastDay(day))}</div>` : ""}</div>`;
        const was = W.last ? `<div class="agent-empty">Last worked on ${lastDay(W.last.day)}:</div>` + W.last.ids.map(id => row(id)).join("") : "";
        pStatus.classList.remove("on-demand");
        document.getElementById("pStatus").innerHTML = `<span class="dot${W.ids.length ? " on" : ""}"></span><span>${W.line || (W.last ? `Last worked on ${lastDay(W.last.day)}` : "")}</span>`;
        document.getElementById("pBody").innerHTML = (W.ids.length ? W.ids.map(id => row(id, (a.moved || {})[id])).join("") : was) + '<div class="agent-empty" style="margin-top:14px">Tap a project to see it on the map. Private projects stay private.</div>';
        return;
    }
    const cnt = s => w.length ? w.filter(x => x.status === s).length : {
        working: a.working || 0,
        waiting: a.waiting || 0,
        queued: a.queued || 0
    }[s];
    pStatus.classList.remove("on-demand");
    document.getElementById("pStatus").innerHTML = `<span class="dot"></span><span>${[ `${cnt("working")} working`, cnt("waiting") ? `${cnt("waiting")} waiting` : "", cnt("queued") ? `${cnt("queued")} queued` : "" ].filter(Boolean).join(" · ")}</span>`;
    const PRIV = "Private project";
    const areas = new Map;
    for (const x of w) {
        const k = x.area || PRIV;
        const g = areas.get(k) || {
            titles: new Set,
            working: 0,
            waiting: 0,
            queued: 0
        };
        g.titles.add(x.title);
        g[x.status] = (g[x.status] || 0) + 1;
        areas.set(k, g);
    }
    if (!w.length) {
        const on = Object.keys(a.at || {}).filter(id => FULL.e[id] && id !== "private-work");
        for (const l of a.labels || []) areas.set(l, {
            titles: new Set,
            working: 1,
            waiting: 0,
            queued: 0,
            approx: true
        });
        for (const id of on) if (![ ...areas.keys() ].some(k => nodeFor(k) === id)) areas.set(FULL.e[id].label, {
            titles: new Set,
            working: 1,
            waiting: 0,
            queued: 0,
            approx: true
        });
        const rest = (a.working || 0) - areas.size;
        if (rest > 0) areas.set(PRIV, {
            titles: new Set,
            working: rest,
            waiting: 0,
            queued: 0
        });
    }
    const order = [ ...areas.entries() ].sort((p, q) => (p[0] === PRIV) - (q[0] === PRIV) || q[1].working - p[1].working || q[1].waiting - p[1].waiting);
    const state = g => g.approx ? "working now" : [ g.working ? `${g.working} working` : "", g.waiting ? `${g.waiting} waiting` : "", g.queued ? `${g.queued} queued` : "" ].filter(Boolean).join(" · ");
    const row = ([k, g]) => {
        const id = k === PRIV ? FULL.e["private-work"] ? "private-work" : null : nodeFor(k);
        const name = k === PRIV ? "Private projects" : id && FULL.e[id] ? FULL.e[id].label : k;
        return `<div class="agent-row"${id ? ` style="cursor:pointer" onclick="jumpTo('${esc(id)}')"` : ""}>\n      <div class="agent-top"><b>${esc(name)}</b><span class="agent-kind">${esc(state(g))}</span></div>\n      ${g.titles.size ? `<div class="agent-now">${esc([ ...g.titles ].join(", "))}</div>` : ""}</div>`;
    };
    const talk = typeof window.nsTalkLine === "function" ? window.nsTalkLine() : "";
    window.nsPresenceChanged = () => {
        try {
            renderPublicChrome();
        } catch {}
    };
    const pf = a.fleet || (PUB_FLEET && Date.now() - PUB_FLEET.t < 12e4 ? PUB_FLEET.f : null);
    if (!a.fleet && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && (!PUB_FLEET || Date.now() - PUB_FLEET.t > 6e4)) {
        PUB_FLEET = {
            t: Date.now(),
            f: pf
        };
        fetch(`http://${location.hostname}:4432/activity?m=${Math.floor(Date.now() / 6e4)}`, {
            cache: "no-store"
        }).then(r => r.ok ? r.json() : null).then(j => {
            if (j && j.fleet && j.at && Date.now() - Date.parse(j.at) < 6e5) {
                PUB_FLEET = {
                    t: Date.now(),
                    f: j.fleet
                };
                if (panelNode && panelNode.id === "__agents" && panel.classList.contains("open")) openPublicAgentsPanel();
            }
        }).catch(() => {});
    }
    const fl = window.NSFleet && pf ? NSFleet.html(pf, {
        public: true
    }) : "";
    document.getElementById("pBody").innerHTML = fl + (talk ? `<div class="agent-row agent-talk"><div class="agent-top"><b>${esc(talk)}</b></div></div>` : "") + (order.length ? order.map(row).join("") + '<div class="agent-empty" style="margin-top:14px">Tap a project to see it on the map. Kinds of work only; private projects stay private.</div>' : a.last && a.last.ids.length ? `<div class="agent-empty">Nothing is running right now. Last worked on ${lastDay(a.last.day)}:</div>` + a.last.ids.filter(id => FULL.e[id]).map(id => `<div class="agent-row" style="cursor:pointer" onclick="jumpTo('${esc(id)}')"><div class="agent-top"><b>${esc(FULL.e[id].label)}</b></div></div>`).join("") : '<div class="agent-empty">Nothing is running right now.</div>');
}

window.jumpToWorker = wid => {
    const at = agentsAt();
    for (const [id, ws] of Object.entries(at)) if (ws.some(w => String(w.id) === wid) && FULL.e[id]) return jumpTo(id);
};

function nodeFor(project) {
    if (!project) return null;
    const k = String(project).toLowerCase();
    if (FULL.e[k]) return k;
    const hit = Object.values(FULL.e).find(n => n.label && (n.label.toLowerCase() === k || n.label.toLowerCase().replace(/ hub$| map$/, "") === k));
    return hit ? hit.id : null;
}

function situation() {
    const s = DATA.situation || {}, T = s.truth;
    const review = (s.review || []).map(r => ({
        id: r.id,
        label: "North Star public",
        text: r.text,
        review: true
    }));
    if (Array.isArray(s.cards)) {
        const prog = T ? (T.inProgress || []).map(x => {
            const id = nodeFor(x.project);
            return {
                id: id,
                label: id && FULL.e[id] ? FULL.e[id].label : String(x.project || ""),
                text: x.text
            };
        }) : [];
        return {
            verified: true,
            at: T && T.generatedAt,
            summary: T && T.summary || "",
            today: T && T.summary || s.today || "",
            needs: s.cards.map(c => ({
                ...c,
                id: "",
                item: c.item
            })),
            progress: prog
        };
    }
    if (T) {
        const nm = (id, raw) => (id && FULL.e[id] ? FULL.e[id].label : String(raw || "")).replace(/ HUB$| MAP$/, "").toLowerCase().replace(/^./, c => c.toUpperCase());
        const needs = (T.needsYou || []).map(x => {
            const id = nodeFor(x.project);
            return {
                id: id || "inbox",
                label: nm(id, x.project),
                text: x.text,
                why: x.why
            };
        });
        const prog = (T.inProgress || []).map(x => {
            const id = nodeFor(x.project);
            return {
                id: id,
                label: nm(id, x.project),
                text: x.text
            };
        });
        return {
            verified: true,
            at: T.generatedAt,
            summary: T.summary || "",
            today: T.summary || "",
            needs: [ ...needs, ...review ],
            progress: prog
        };
    }
    let needs = s.needs;
    if (!needs) needs = (DATA.projects || []).filter(p => p.status === "needs-you").map(p => ({
        id: p.id,
        label: p.label.replace(/ HUB$/, ""),
        text: p.ask || "needs a look"
    }));
    return {
        verified: false,
        today: s.today || "",
        needs: [ ...needs, ...review ],
        progress: []
    };
}

function workingSentence() {
    const w = LIVE.workers || [], n = LIVE.working ?? w.length;
    if (!n) return "No agents running right now.";
    const names = workerNames(w, 2);
    return `${n} agent${n === 1 ? "" : "s"} working${names ? `: ${names}` : ""}.`;
}

function situationLine() {
    if (PUBLIC) return `${workingSentence().replace(/:.*$/, ".")} ${PUBLIC_LINE[0].toUpperCase() + PUBLIC_LINE.slice(1)}.`;
    const s = situation();
    return s.verified ? [ s.summary, workingSentence() ].filter(Boolean).join(" ") : [ workingSentence(), s.today, "(unverified)" ].filter(Boolean).join(" ");
}

const plainText = x => String(x == null ? "" : x).replace(/<[^>]+>/g, "");

function needsHtml(list, max) {
    const rv = list.filter(n => n.review), rest = list.filter(n => !n.review);
    list = [ ...rest.slice(0, Math.max(0, max - rv.length)), ...rv, ...rest.slice(Math.max(0, max - rv.length)) ];
    const rows = list.slice(0, max).map(n => `<li class="${n.review ? "rv" : ""}" data-id="${esc(n.id || "")}"${n.item ? ` data-item="${esc(n.item)}"` : ""}><b>${esc(n.label)}</b>${n.text ? ` — ${esc(plainText(n.text))}` : ""}</li>`);
    if (list.length > max) {
        const more = list.slice(max), names = [ ...new Set(more.map(n => n.label)) ];
        rows.push(`<li class="more">and ${more.length} more — ${names.map(esc).join(", ")}</li>`);
    }
    return rows.join("");
}

const clipTxt = (x, n) => {
    x = plainText(x);
    return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : x;
};

function progressHtml(s, max) {
    if (!s.progress || !s.progress.length) return "";
    return `<div class="sit-prog"><span>in progress</span> ${s.progress.slice(0, max).map(p => `<b>${esc(p.label)}</b> ${esc(clipTxt(p.text, 60))}`).join(" · ")}</div>`;
}

document.addEventListener("click", e => {
    const ci = e.target.closest && e.target.closest(".sit-needs li[data-item]");
    if (ci && !saver) {
        e.stopPropagation();
        window.open("/item.html?id=" + encodeURIComponent(ci.dataset.item), "_self");
        return;
    }
});

document.addEventListener("click", e => {
    const li = e.target.closest && e.target.closest(".sit-needs li[data-id]");
    if (!li || saver) return;
    const id = li.dataset.id;
    if (FULL.e[id]) {
        e.stopPropagation();
        openDot(id);
    }
});

function openSituationPanel() {
    const s = situation();
    panelNode = {
        id: "__situation",
        parent: "northstar"
    };
    panel.classList.remove("wide", "mini");
    panel.classList.add("open");
    document.getElementById("pTabs").style.display = "none";
    syncPanelW();
    document.getElementById("pTitle").textContent = "What is going on";
    pStatus.classList.remove("on-demand");
    document.getElementById("pStatus").innerHTML = `<span class="dot ${LIVE.working || 0 ? "working" : ""}"></span><span>${esc(workingSentence())}</span>`;
    const go = n => n.item ? `onclick="location.href='/item.html?id=${encodeURIComponent(n.item)}'"` : n.id && n.id !== "inbox" && FULL.e[n.id] ? `onclick="jumpTo('${n.id}')"` : 'onclick="openInbox()"';
    document.getElementById("pBody").innerHTML = `\n    <div class="card why"><h4>${s.verified ? "Today · read from your messages " + esc(new Date(s.at).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit"
    })) : "Today · unverified, derived from the hubs"}</h4><p>${esc(situationLine())}</p></div>\n    ${s.needs.length ? `<div class="card"><h4>Needs you</h4><ul>${s.needs.map(n => `<li class="hot"><b ${go(n)} style="cursor:pointer">${esc(n.label)}</b> — ${esc(plainText(n.text))}</li>`).join("")}</ul></div>` : '<div class="agent-empty">Nothing is waiting on you.</div>'}\n    ${s.progress.length ? `<div class="card"><h4>In progress</h4><ul>${s.progress.map(n => `<li><b ${n.id ? `onclick="jumpTo('${n.id}')"` : ""} style="cursor:pointer">${esc(n.label)}</b> — ${esc(plainText(n.text))}</li>`).join("")}</ul></div>` : ""}`;
}

window.openSituationPanel = openSituationPanel;

const saverBtn = document.getElementById("saverBtn");

const IN_DESK = document.documentElement.classList.contains("ns-desk-pane");

let SLOT = IN_DESK ? null : {
    slot: "calendar"
};

function askSlot() {
    if (!IN_DESK || PUBLIC) return;
    fetch("/api/screen-now", {
        cache: "no-store"
    }).then(r => r.ok ? r.json() : null).then(j => {
        const d = j?.desk;
        SLOT = d && d.up ? d : {
            slot: "calendar"
        };
        if (saver) {
            saverCal();
            fitAll();
        }
    }).catch(() => {
        SLOT = {
            slot: "calendar"
        };
        if (saver) {
            saverCal();
            fitAll();
        }
    });
}

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) askSlot();
});

const slotKind = () => !SLOT ? "wait" : SLOT.slot === "now" ? SLOT.now ? "now" : "none" : "calendar";

function saverCalOn() {
    return saver && !BARE && !PUBLIC && !STILL && !WALL && !MINI && !isMobile() && W >= 900 && [ "calendar", "now" ].includes(slotKind());
}

function saverCalW() {
    return slotKind() === "now" ? Math.round(Math.min(Math.max(W * .3, 380), 560)) : Math.round(Math.min(Math.max(W * .42, 460), 900));
}

function saverCal() {
    const box = document.getElementById("saverCal");
    if (!box) return;
    const on = saverCalOn(), kind = slotKind();
    document.body.classList.toggle("saver-cal-on", on);
    box.classList.toggle("now", on && kind === "now");
    if (!on) return;
    document.documentElement.style.setProperty("--scw", saverCalW() + "px");
    box.onclick = () => exitSaver();
    if (kind === "now") {
        const n = SLOT.now, where = SLOT.calendarWhere || "the Mittens column";
        const html = `<div class="now-card"><div class="now-k">NOW</div><div class="now-t">${esc(n.title || n.url)}</div>` + `<div class="now-s">${n.drawn ? "open in a Desk tile" : "opened for you on the Desk"}</div>` + `<div class="now-f">Your day is in ${esc(where)}</div></div>`;
        if (box.dataset.sig !== html) {
            box.dataset.sig = html;
            box.innerHTML = html;
        }
        return;
    }
    if (box.dataset.sig !== "cal") {
        box.dataset.sig = "cal";
        box.innerHTML = "";
    }
    if (!box.firstChild) {
        const f = document.createElement("iframe");
        f.title = "Mittens calendar";
        f.src = "/day.html?app=1&saver=1";
        box.appendChild(f);
    }
}

let svMaxH = 0, svW = 0;

function saverHold(el, reset) {
    if (reset || svW !== window.innerWidth) {
        svW = window.innerWidth;
        svMaxH = 0;
        el.style.minHeight = "";
    }
    const h = el.offsetHeight;
    if (h > svMaxH) {
        svMaxH = h;
        el.style.minHeight = h + "px";
        return true;
    }
    return false;
}

function enterSaver() {
    if (STG) {
        STG.before();
        STG = null;
    }
    saver = true;
    atSig = "";
    document.body.classList.add("saver");
    closePanel();
    overlay.classList.remove("open");
    askSlot();
    saverCal();
    setGravity();
    fitAll();
}

function exitSaver() {
    if (STAGES && !STG) STG = window.nsStages || null;
    saver = false;
    atSig = "";
    document.body.classList.remove("saver");
    saverCal();
    lastActive = Date.now();
    setGravity();
    fitAll();
}

saverBtn.onclick = () => saver ? exitSaver() : enterSaver();

setInterval(() => {
    const d = new Date;
    document.getElementById("saverTime").textContent = d.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit"
    });
    if (!saver || STILL) return;
    const el = document.getElementById("saverSub"), s = situation();
    const full = `<div class="sit-line">${esc(situationLine())}</div>${s.needs.length ? `<ul class="sit-needs">${needsHtml(s.needs, isMobile() ? 8 : 4)}</ul>` : ""}${progressHtml(s, 2)}`;
    const chip = `<button class="sit-chip" id="sitMore" title="what needs you"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 9.5 3.6 3h8.8L14 9.5V13H2z"/><path d="M2 9.5h3.5l1 1.5h3l1-1.5H14"/></svg>${s.needs.length ? `<b>${s.needs.length}</b> need you` : "all clear"}</button>`;
    const html = BARE ? "" : PUBLIC ? `<div class="sit-line">${esc(situationLine())}</div>` : saverBigHtml(s) + (isMobile() ? `${chip}<div class="sit-full">${full}</div>` : "");
    if (el.dataset.sig !== html) {
        el.dataset.sig = html;
        const open = el.classList.contains("sit-open");
        el.innerHTML = html;
        el.classList.toggle("sit-open", open);
        if (saverHold(el)) {
            setGravity();
            fitAll();
        }
        const m = document.getElementById("sitMore");
        const sr = el.querySelector(".sv-run"), sn = el.querySelector(".sv-need");
        if (sr) sr.onclick = e => {
            e.stopPropagation();
            exitSaver();
            openAgentsPanel();
        };
        if (sn) sn.onclick = e => {
            e.stopPropagation();
            exitSaver();
            const b = document.getElementById("inboxBtn");
            if (b) b.click();
        };
        if (m) m.onclick = e => {
            e.stopPropagation();
            el.classList.toggle("sit-open");
            lastActive = Date.now();
            saverHold(el, true);
            setTimeout(() => {
                saverHold(el);
                setGravity();
                fitAll();
            }, 30);
        };
    }
}, 1e3);

let lastActive = Date.now();

const poke = () => {
    lastActive = Date.now();
};

[ "pointermove", "pointerdown", "keydown", "wheel", "touchstart", "touchmove", "scroll" ].forEach(ev => window.addEventListener(ev, poke, {
    capture: true,
    passive: true
}));

const reading = () => !!(ROOT || LEAF || DOC || CODE || [ "panel", "overlay", "focus", "docPane", "inboxOverlay", "voiceOv" ].some(id => {
    const el = document.getElementById(id);
    return el && el.classList.contains("open");
}));

setInterval(() => {
    if (!saver && !PUBLIC && !WALL && !document.hidden && !reading() && Date.now() - lastActive > (isMobile() ? 6e4 : 18e4)) enterSaver();
}, 1e4);

if (PUBLIC) {
    document.body.classList.add("public");
    if (EMBED) document.body.classList.add("embed");
    let framed = false;
    try {
        framed = window.self !== window.top;
    } catch {
        framed = true;
    }
    if (framed) document.body.classList.add("framed");
    document.getElementById("pTabs").style.display = "none";
    const ex = document.getElementById("pubExit");
    if (ex && PREVIEW && !EMBED) ex.hidden = false;
    addEventListener("load", () => [ "inboxBtn", "reviewBtn", "syncBtn", "talkBtn", "pubBtn", "legendNeeds", "legendHer", "inboxOverlay", "overlay", "voiceOv", "askBox" ].forEach(id => {
        const el = document.getElementById(id);
        if (el) (id === "askBox" ? el.parentNode : el).remove();
    }));
    document.querySelectorAll(".panel-chat").forEach(el => el.remove());
}

{
    const pb = document.getElementById("pubBtn");
    if (pb) pb.onclick = () => {
        location.href = location.pathname + "?public=1&preview=1";
    };
}

resize();

buildGraph(FALLBACK);

loadData();

const FLASH = {}, FLASH_MS = 4200;

let MAP_V = null, mapBusy = false, mapAgain = null, esLive = false;

const liveBase = () => CLOUD ? window.MAC_BASE || "" : "";

const sigWords = s => String(s == null ? "" : s).replace(/\b(?:round|step|phase|r|v)\s?\d+|\d+\s*(?:of|\/)\s*\d+|(\d+)/gi, (m, d) => d ? "#" : m);

const dotSig = d => JSON.stringify([ d.label, d.status, d.stage, sigWords(d.statusLine), sigWords(d.why), sigWords(d.waitingOn), d.parent, (d.children || []).map(c => c.id).join(",") ]);

function dotSigs(data) {
    const o = {};
    (data.projects || []).forEach(p => {
        o[p.id] = dotSig(p);
    });
    (data.projects || []).forEach(p => (p.children || []).forEach(c => {
        if (!(c.id in o)) o[c.id] = dotSig(c);
    }));
    return o;
}

async function fetchLive() {
    if (CLOUD && window.MAC_BASE && !PUBLIC) {
        try {
            const r = await fetch(window.MAC_BASE + "/api/map", {
                cache: "no-store",
                signal: AbortSignal.timeout ? AbortSignal.timeout(5e3) : undefined
            });
            if (r.ok) return r.json();
        } catch {}
    }
    return fetchMapData();
}

function applyMap(d, hinted) {
    d = foldHidden(d);
    const before = DATA === FALLBACK ? null : dotSigs(DATA), after = dotSigs(d);
    const pos = {};
    nodes.forEach(n => pos[n.id] = {
        x: n.x,
        y: n.y,
        va: n.va
    });
    const keep = Date.now() - userCam < 6e4 ? {
        ...cam
    } : null;
    d.location = HERE;
    DATA = d;
    buildGraph(DATA);
    nodes.forEach(n => {
        if (pos[n.id]) Object.assign(n, pos[n.id]);
    });
    renderChrome();
    if (keep) Object.assign(cam, keep);
    if (d.v) MAP_V = d.v;
    if (SEARCH.q) runSearch(SEARCH.q);
    if (LEAFMAP) renderLeafCap();
    if (!before) return;
    const ids = new Set((hinted || []).filter(id => FULL.e[id]));
    Object.keys(after).forEach(id => {
        if (before[id] !== after[id] && !String(id).startsWith("r:")) ids.add(id);
    });
    if (!ids.size) return;
    const now = Date.now();
    ids.forEach(id => {
        FLASH[id] = now;
    });
    const names = [ ...ids ].map(id => FULL.e[id] && FULL.e[id].label).filter(Boolean);
    if (names.length) tick(`<b>updated</b> · ${names.slice(0, 3).map(esc).join(", ")}${names.length > 3 ? ` +${names.length - 3}` : ""}`);
    window.dispatchEvent(new CustomEvent("ns:map", {
        detail: {
            changed: [ ...ids ]
        }
    }));
}

window.nsFlashed = () => Object.keys(FLASH);

window.nsNearest = (px, py) => {
    const w = toWorld(px, py);
    let best = null, bd = 1e9;
    nodes.forEach(n => {
        if (vaOf(n) < .5 || isOverlay(n)) return;
        const d = Math.hypot(n.x - w.x, n.y - w.y);
        if (d < bd) {
            bd = d;
            best = n;
        }
    });
    return best ? {
        id: best.id,
        label: best.label,
        px: Math.round(bd * cam.k)
    } : null;
};

async function refreshMap(ev) {
    if (mapBusy) {
        mapAgain = ev || {};
        return;
    }
    mapBusy = true;
    try {
        const d = await fetchLive();
        if (d) {
            applyMap(d, ev && ev.changed);
            if (ev && ev.v) MAP_V = ev.v;
        }
    } catch {}
    mapBusy = false;
    if (mapAgain) {
        const e = mapAgain;
        mapAgain = null;
        refreshMap(e);
    }
}

function onVersion(s) {
    if (!s || !s.v) return;
    if (MAP_V === null) MAP_V = DATA.v || null;
    if (MAP_V === null) {
        MAP_V = s.v;
        return;
    }
    if (s.v !== MAP_V) {
        MAP_V = s.v;
        refreshMap(s);
    }
}

function flashTarget(id) {
    let x = id, g = 0;
    while (x && g++ < 8) {
        const n = byId[x];
        if (n && vaOf(n) > .5) return n;
        x = FULL.e[x] && FULL.e[x].up;
    }
    return null;
}

function drawFlashes() {
    const now = Date.now(), seen = new Set;
    for (const id in FLASH) {
        const age = now - FLASH[id];
        if (age > FLASH_MS) {
            delete FLASH[id];
            continue;
        }
        const n = flashTarget(id);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        const p = age / FLASH_MS, q = p * 3 % 1;
        ctx.globalAlpha = .85 * (1 - p);
        ctx.fillStyle = "rgba(255,196,0,0.28)";
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 6, 0, 7);
        ctx.fill();
        ctx.globalAlpha = .9 * (1 - p) * (1 - q);
        ctx.strokeStyle = "#F2A900";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 4 + q * 18, 0, 7);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

let noVerRoute = false;

async function pollVersion() {
    const base = liveBase();
    if (CLOUD && !base) return false;
    if (!noVerRoute) try {
        const r = await fetch(base + "/api/map/version", {
            cache: "no-store"
        });
        if (r.ok) {
            onVersion(await r.json());
            return true;
        }
        if (r.status === 404) noVerRoute = true;
    } catch {}
    if (!CLOUD && !PUBLIC) {
        try {
            const r = await fetch("map-version.json", {
                cache: "no-store"
            });
            if (r.ok) {
                onVersion(await r.json());
                return true;
            }
        } catch {}
    }
    return false;
}

function liveConnect() {
    if (STILL) return;
    const base = liveBase();
    if (window.EventSource && !(CLOUD && !base) && !PUBLIC) {
        try {
            const h = {
                onopen: () => {
                    esLive = true;
                },
                onmessage: d => {
                    esLive = true;
                    try {
                        onVersion(JSON.parse(d));
                    } catch {}
                },
                onerror: () => {
                    esLive = false;
                }
            };
            if (window.nsStream) window.nsStream(base + "/api/map/events", h); else {
                const es = new EventSource(base + "/api/map/events");
                es.onopen = h.onopen;
                es.onmessage = e => h.onmessage(e.data);
                es.onerror = h.onerror;
            }
        } catch {}
    }
    let last = Date.now();
    setInterval(async () => {
        const live = esLive || await pollVersion();
        const gap = live ? 6e4 : 2e4;
        if (Date.now() - last > gap) {
            last = Date.now();
            refreshMap();
        }
    }, 3e3);
}

liveConnect();

if (new URLSearchParams(location.search).get("screensaver") === "1") enterSaver();

function runWho(x) {
    if (x.kind === "session") return "your conversations";
    const t = String(x.title || x.label || "a job");
    return (t.includes(": ") ? t.split(": ")[0] : t).replace(/\s+owner$/i, "").trim();
}

function runningGlance(rows, compact) {
    const by = new Map;
    for (const x of rows) {
        const k = runWho(x);
        by.set(k, (by.get(k) || 0) + 1);
    }
    const L = [ ...by ].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), n = compact ? 2 : 3, names = L.slice(0, n).map(([k, c]) => c > 1 ? `${k} ${c}` : k), more = L.length - names.length;
    return {
        k: "running",
        head: `RUNNING NOW ${rows.length}`,
        text: rows.length ? names.join(" · ") + (more ? ` +${more}` : "") : "nothing"
    };
}

function saverBigHtml(s) {
    const g = DATA.situation && DATA.situation.glance, built = g && (g.lines || []).find(r => r.k === "running");
    const live = STATE_LIVE ? runningGlance(STATE_LIVE, isMobile()) : null, nn = s.needs.length;
    const nr = live ? STATE_LIVE.length : built ? +(String(built.head).match(/\d+/) || [ 0 ])[0] : 0;
    const run = nr ? String((live || built).text || "").replace(/^nothing$/, "") : "";
    return `<div class="sv-big"><span class="sv-k sv-run"><i></i>${nr} running</span>${nn ? `<span class="sv-k sv-need"><i></i>${nn} need${nn === 1 ? "s" : ""} you</span>` : ""}</div>` + (run ? `<div class="sv-who">${esc(run)}</div>` : "");
}

function glanceHtml(compact) {
    const g = DATA.situation && DATA.situation.glance;
    if (!g || !g.lines || PUBLIC) return "";
    const rows = (compact && g.short || g.lines).map(r => r.k === "running" && STATE_LIVE ? runningGlance(STATE_LIVE, compact) : r);
    return `<div class="glance${compact ? " compact" : ""}" id="glance">${rows.map(r => `<div class="gl-row gl-${esc(r.k)}${r.k === "needs" && g.needs && g.needs.n ? " hot" : ""}"><span class="gl-m" aria-hidden="true"></span><span class="gl-h">${esc(r.head)}</span><span class="gl-t">${esc(r.text)}</span></div>`).join("")}</div>`;
}

function stillCaption() {
    const el = document.getElementById("stillCap");
    if (!el) return;
    const s = situation();
    const g = glanceHtml(true), top = document.getElementById("stillGlance");
    if (top && top.dataset.sig !== g) {
        top.dataset.sig = g;
        top.innerHTML = g;
        top.hidden = !g;
        setGravity();
    }
    const html = g ? s.needs.length ? `<ul class="sit-needs">${needsHtml(s.needs, 3)}</ul>` : "" : `<div class="sit-line">${esc(clipTxt(situationLine(), 170))}</div>${s.needs.length ? `<ul class="sit-needs">${needsHtml(s.needs, 3)}</ul>` : '<div class="sit-line">Nothing is waiting on you.</div>'}`;
    if (el.dataset.sig !== html) {
        el.dataset.sig = html;
        el.innerHTML = html;
    }
}

if (STILL) {
    document.documentElement.style.setProperty("--lock-top", String(LOCKTOP * 100));
    document.body.classList.add("still");
    enterSaver();
    stillCaption();
    setGravity();
    setInterval(() => {
        stillCaption();
        fitAll();
    }, 1e3);
}

loop();

(function selfUpdate() {
    if (PUBLIC || CLOUD) return;
    let sig = null, pendingAt = 0, chip = null;
    const sigOf = t => {
        let h = 0;
        for (let i = 0; i < t.length; i++) h = h * 31 + t.charCodeAt(i) | 0;
        return t.length + ":" + h;
    };
    const quiet = () => Date.now() - lastActive > 12e4 && (!window.nsVoice || !window.nsVoice.isOpen()) && !panelNode && !LEAFMAP;
    const showChip = () => {
        if (chip || STILL || MINI || WALL || BARE) return;
        chip = document.createElement("button");
        chip.type = "button";
        chip.id = "nsNewVer";
        chip.textContent = "New version · tap to load";
        chip.style.cssText = "position:fixed;right:12px;bottom:calc(var(--tk-h, 34px) + 70px);z-index:16;font:11px var(--mono);padding:4px 10px;border:1px solid var(--border);border-radius:999px;background:var(--bg-glass);color:var(--text-muted);cursor:pointer";
        chip.onclick = () => location.reload();
        document.body.appendChild(chip);
    };
    const due = () => pendingAt && quiet() && (document.hidden || Date.now() - pendingAt > 6 * 36e5);
    document.addEventListener("visibilitychange", () => {
        if (due()) location.reload();
    });
    async function check() {
        let next = 3e5;
        try {
            const s = sigOf(await (await fetch(location.pathname, {
                cache: "no-store"
            })).text());
            if (!sig) sig = s; else if (s !== sig) {
                if (!pendingAt) pendingAt = Date.now();
                showChip();
            }
            if (due()) return location.reload();
            if (pendingAt) next = 6e4;
        } catch {}
        setTimeout(check, next);
    }
    setTimeout(check, 5e3);
})();

if (PUBLIC) (() => {
    const box = document.getElementById("legendRows");
    if (!box) return;
    const ring = (w, c) => `<circle cx="11" cy="11" r="6.2" fill="#FFF" stroke="${c || "#000"}" stroke-width="${w}"/>`, spot = c => `<circle cx="15.5" cy="6.5" r="2.7" fill="${c}" stroke="#FFF" stroke-width="1"/>`;
    const rows = [ [ "project being worked on now", ring(1.7) + `<circle cx="11" cy="11" r="9.4" fill="none" stroke="#999" stroke-width=".8"/><g class="k-turn"><path d="M11 1.6A9.4 9.4 0 0 1 20.2 9.2" fill="none" stroke="#000" stroke-width="1.8"/></g>` + spot("#000") ], [ "no work shown right now", ring(1.7) + spot("#CCC") ], [ "has a written plan", `<path d="M7.6 6v10M11 4.8v12.4M14.4 6v10M6 7.6h10M4.8 11h12.4M6 14.4h10" stroke="#BBB" stroke-width=".7"/><circle cx="11" cy="11" r="6.2" fill="none" stroke="#000" stroke-width="1.1"/><circle cx="11" cy="11" r="8.4" fill="none" stroke="#000" stroke-width=".7"/><path d="M13.4 2.8h3.6l1.8 1.8v5h-5.4z" fill="#FFF" stroke="#000" stroke-width=".9"/>` ], [ "done", `<g opacity=".42">${ring(1.7, "#9A9A9A")}</g><circle cx="15.6" cy="6.4" r="4.4" fill="#FFF"/><path d="M12.6 6.6l2 2.1 3.8-4.4" fill="none" stroke="#8C8C8C" stroke-width="1.5"/>` ], [ "parked for now", `<g opacity=".5">${ring(1.7, "#8A8A8A")}</g>` ], [ "a group of people, counted only", ring(1.3) + '<circle cx="11" cy="8.3" r="1.2"/><circle cx="8.6" cy="12.4" r="1.2"/><circle cx="13.4" cy="12.4" r="1.2"/>' ], [ "more dots inside", ring(1.7) + '<g fill="#8C8C8C"><circle cx="19" cy="7.4" r="1.2"/><circle cx="20.2" cy="11" r="1.2"/><circle cx="19" cy="14.6" r="1.2"/></g>' ], [ "related to", '<path d="M1 15Q11 3 21 15" fill="none" stroke="#8A8A8A" stroke-width="1.2" stroke-dasharray="3 2.6"/>' ] ];
    box.innerHTML = rows.map(([w, g]) => `<div><svg class="k-mark" viewBox="0 0 22 22" aria-hidden="true">${g}</svg> ${w}</div>`).join("");
    const html = document.documentElement, night = () => getComputedStyle(html).colorScheme === "dark";
    const look = fr => {
        let d;
        try {
            d = fr.contentDocument;
        } catch {
            return;
        }
        if (!d || !d.documentElement) return;
        const n = night();
        d.documentElement.setAttribute("data-theme", n ? "dark" : "light");
        for (const s of d.styleSheets) {
            let R;
            try {
                R = s.cssRules;
            } catch {
                continue;
            }
            for (const r of R) {
                if (!r.media) continue;
                if (!r.nsLook) r.nsLook = (/prefers-color-scheme:\s*(light|dark)/.exec(r.media.mediaText) || [])[1] || "no";
                if (r.nsLook !== "no") r.media.mediaText = r.nsLook === "dark" === n ? "all" : "not all";
            }
        }
        if (!d.nsLook) {
            d.nsLook = true;
            d.addEventListener("load", e => {
                if (e.target.tagName === "IFRAME") look(e.target);
            }, true);
        }
        d.querySelectorAll("iframe").forEach(look);
    };
    document.addEventListener("load", e => {
        if (e.target.tagName === "IFRAME") look(e.target);
    }, true);
    const all = () => document.querySelectorAll("iframe").forEach(look);
    new MutationObserver(all).observe(html, {
        attributes: true,
        attributeFilter: [ "data-theme" ]
    });
    if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", all);
})();
