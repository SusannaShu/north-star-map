(function() {
    "use strict";
    const me = document.currentScript;
    const BASE = me && me.dataset.base || "/";
    const SKIP = new Set([ "SCRIPT", "STYLE", "TEXTAREA", "A", "DIALOG", "SVG", "TITLE", "CODE", "INPUT", "SELECT", "OPTION" ]);
    let P = null, RX = null, KEYOF = {}, card = null, pinned = false, ready = [];
    const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
    }[c]));
    const src = u => u ? BASE.replace(/\/$/, "") + u : "";
    const css = `.pp{border-bottom:1.5px dotted currentColor;cursor:help}\n.pp:hover,.pp:focus{background:rgba(127,127,127,.16);outline:none}\n.dpk{cursor:help}\n.dpk:hover,.dpk:focus,.dpk.dpon{opacity:.62;outline:none}\ntext.dpk{text-decoration:underline dotted;text-underline-offset:2px}\n.ppc{position:fixed;z-index:9999;width:min(340px,92vw);max-height:86vh;overflow:auto;background:var(--bg,#fff);color:var(--text,var(--ink,#000));border:1px solid var(--border,var(--line2,#d6d6d6));border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.28);font:13px/1.4 Inter,-apple-system,sans-serif}\n.ppc .m{width:100%;height:190px;object-fit:contain;background:#fff;display:block;border-radius:12px 12px 0 0}\n.ppc .b{padding:10px 12px 12px}\n.ppc h4{margin:0 0 6px;font-size:15px;padding-right:30px}\n.ppc .sz{font-weight:600;margin:0 0 6px}\n.ppc .tip{margin:0}\n.ppc .here{margin:0 0 8px;padding:7px 9px;background:var(--card,#f5f5f5);border-radius:8px}\n.ppc .here b{font:500 9.5px 'JetBrains Mono',ui-monospace,monospace;color:var(--faint,#999);text-transform:uppercase;letter-spacing:.06em;display:block;margin-bottom:2px}\n.ppc .row{display:flex;gap:8px;margin:8px 0 0}\n.ppc .row figure{margin:0;flex:1;min-width:0}\n.ppc .row img{width:100%;height:92px;object-fit:contain;background:#fff;border:1px solid var(--line,#e5e5e5);border-radius:8px;display:block}\n.ppc figcaption{font:500 9.5px 'JetBrains Mono',ui-monospace,monospace;color:var(--faint,#999);text-transform:uppercase;letter-spacing:.06em;margin-top:3px}\n.ppc dl{margin:8px 0 0;display:grid;grid-template-columns:auto 1fr;gap:4px 9px}\n.ppc dt{font:500 9.5px 'JetBrains Mono',ui-monospace,monospace;color:var(--faint,#999);text-transform:uppercase;letter-spacing:.06em;padding-top:2px}\n.ppc dd{margin:0}\n.ppc .src{font-size:10.5px;color:var(--faint,#999);margin-top:8px}\n.ppc .x{all:unset;cursor:pointer;position:absolute;top:8px;right:8px;width:28px;height:28px;border-radius:50%;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;font:600 15px sans-serif}`;
    function html(k, here) {
        const p = P[k];
        if (!p) return "";
        const fig = (u, c) => u ? `<figure><img src="${esc(src(u))}" alt="" loading="lazy"><figcaption>${c}</figcaption></figure>` : "";
        const row = fig(p.sizePhoto, "size") + fig(p.pkgPhoto, "in the box");
        return `${p.photo ? `<img class="m" src="${esc(src(p.photo))}" alt="${esc(p.name)}">` : ""}<button class="x" type="button" aria-label="Close">&times;</button>\n      <div class="b"><h4>${esc(p.name)}</h4>${here ? `<p class="here"><b>here</b>${esc(here)}</p>` : ""}${p.size ? `<p class="sz">${esc(p.size)}</p>` : ""}${row ? `<div class="row">${row}</div>` : ""}\n      <dl>${p.pack ? `<dt>look for</dt><dd>${esc(p.pack)}</dd>` : ""}${p.does ? `<dt>does</dt><dd>${esc(p.does)}</dd>` : ""}${p.goes ? `<dt>goes</dt><dd>${esc(p.goes)}</dd>` : ""}</dl>\n      ${p.photoFrom ? `<div class="src">photo: ${esc(p.photoFrom)}</div>` : ""}</div>`;
    }
    const tipHtml = (title, body) => `<button class="x" type="button" aria-label="Close">&times;</button><div class="b"><h4>${esc(title)}</h4><p class="tip">${esc(body)}</p></div>`;
    let lit = null;
    function place(el, inner, key, pin) {
        if (!card) {
            card = document.createElement("div");
            card.className = "ppc";
            card.setAttribute("role", "dialog");
            document.body.appendChild(card);
            card.addEventListener("mouseleave", () => {
                if (!pinned) hide();
            });
        }
        card.innerHTML = inner;
        card.dataset.k = key;
        pinned = !!pin;
        card.querySelector(".x").onclick = e => {
            e.stopPropagation();
            hide();
        };
        if (lit) lit.classList.remove("dpon");
        lit = el.classList && el.classList.contains("dpk") ? el : null;
        if (lit) lit.classList.add("dpon");
        const r = el.getBoundingClientRect(), W = Math.min(340, innerWidth * .92);
        let x = Math.min(Math.max(8, r.left), innerWidth - W - 8), y = r.bottom + 6;
        card.style.left = x + "px";
        card.style.top = y + "px";
        card.style.display = "block";
        const h = card.offsetHeight;
        const svg = el.closest && el.closest("svg[data-pop]"), sr = svg && svg.getBoundingClientRect();
        const yy = Math.min(Math.max(8, r.top - 8), innerHeight - h - 8);
        if (sr && innerWidth - sr.right >= W + 20) {
            card.style.left = sr.right + 12 + "px";
            card.style.top = yy + "px";
            return;
        }
        if (sr && sr.left >= W + 20) {
            card.style.left = sr.left - W - 12 + "px";
            card.style.top = yy + "px";
            return;
        }
        if (sr && sr.bottom + h + 8 <= innerHeight) {
            card.style.top = sr.bottom + 6 + "px";
            return;
        }
        if (sr && sr.top - h - 6 >= 8) {
            card.style.top = sr.top - h - 6 + "px";
            return;
        }
        if (y + h > innerHeight - 8) card.style.top = Math.max(8, r.top - h - 6) + "px";
    }
    function show(k, el, pin, here) {
        if (!P || !P[k]) return;
        place(el, html(k, here), k, pin);
    }
    function showEl(el, pin) {
        const k = el.dataset.part, tip = el.dataset.tip;
        if (k && P && P[k]) return show(k, el, pin, tip);
        if (tip) place(el, tipHtml(el.dataset.tipTitle || el.textContent.trim() || "What this is", tip), "tip:" + tip.slice(0, 40), pin);
    }
    function hide() {
        if (card) card.style.display = "none";
        pinned = false;
        if (lit) {
            lit.classList.remove("dpon");
            lit = null;
        }
    }
    function scan(root) {
        if (!P) {
            ready.push(() => scan(root));
            return;
        }
        root = root || document.body;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(n) {
                for (let e = n.parentElement; e && e !== root.parentElement; e = e.parentElement) {
                    if (SKIP.has(e.tagName.toUpperCase()) || e.classList.contains("pp") || e.classList.contains("ppc") || e.hasAttribute("data-part") || e.hasAttribute("data-no-parts")) return NodeFilter.FILTER_REJECT;
                }
                RX.lastIndex = 0;
                return RX.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
            }
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        const seen = new WeakMap;
        for (const n of nodes) {
            const blk = n.parentElement.closest("p,li,td,th,h1,h2,h3,h4,figcaption,section,div") || root;
            if (!seen.has(blk)) seen.set(blk, new Set(blk.querySelectorAll ? [ ...blk.querySelectorAll(".pp") ].map(e => e.dataset.part) : []));
            const got = seen.get(blk);
            const t = n.nodeValue, f = document.createDocumentFragment();
            let last = 0, m;
            RX.lastIndex = 0;
            while (m = RX.exec(t)) {
                const k = KEYOF[m[2].toLowerCase()];
                if (!k || got.has(k)) continue;
                got.add(k);
                const s = m.index + m[1].length;
                f.appendChild(document.createTextNode(t.slice(last, s)));
                const sp = document.createElement("span");
                sp.className = "pp";
                sp.dataset.part = k;
                sp.tabIndex = 0;
                sp.textContent = m[2];
                f.appendChild(sp);
                last = s + m[2].length;
            }
            f.appendChild(document.createTextNode(t.slice(last)));
            n.parentNode.replaceChild(f, n);
        }
    }
    let jsonTips = null;
    function tipsFor(scope) {
        if (jsonTips === null) {
            const j = document.getElementById("diagram-tips");
            try {
                jsonTips = j ? JSON.parse(j.textContent) : {};
            } catch (e) {
                jsonTips = {};
            }
        }
        const W = window.DIAGRAM_TIPS || {};
        return Object.assign({}, jsonTips["*"] || {}, W["*"] || {}, jsonTips[scope] || {}, W[scope] || {});
    }
    const partOf = lbl => {
        if (!RX) return null;
        RX.lastIndex = 0;
        const m = RX.exec(lbl);
        return m ? KEYOF[m[2].toLowerCase()] : null;
    };
    const norm = e => typeof e === "string" ? e.startsWith("part:") ? {
        part: e.slice(5)
    } : {
        d: e
    } : e;
    function focusable(el) {
        if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
        el.setAttribute("role", "button");
        el.classList.add("dpk");
        if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", el.dataset.tipTitle || (P && P[el.dataset.part] || {}).name || el.textContent.trim());
    }
    function apply(el, e, lbl, focus) {
        if (e.part && P && P[e.part]) el.dataset.part = e.part;
        if (e.d) {
            el.dataset.tip = e.d;
            el.dataset.tipTitle = e.t || lbl;
        }
        if (!el.dataset.part && !el.dataset.tip) return;
        if (focus) focusable(el); else el.classList.add("dpk");
    }
    const SHAPES = "rect,circle,ellipse,path,polygon,polyline,line";
    function tagSvg(svg) {
        if (svg.__pp || !P) return;
        const sr = svg.getBoundingClientRect();
        if (!sr.width || !sr.height) return;
        svg.__pp = 1;
        const T = tipsFor(svg.getAttribute("data-pop") || "");
        const big = sr.width * sr.height * .3;
        const shapes = [ ...svg.querySelectorAll(SHAPES) ].filter(s => !s.closest("defs,marker,pattern,[data-part],[data-tip]") && s.tagName !== "line").map(s => ({
            s: s,
            r: s.getBoundingClientRect()
        })).filter(o => o.r.width > 5 && o.r.height > 5 && o.r.width * o.r.height < big);
        for (const t of svg.querySelectorAll("text")) {
            if (t.closest("[data-part],[data-tip]")) continue;
            const lbl = t.textContent.replace(/\s+/g, " ").trim();
            if (!lbl) continue;
            let e = T[lbl];
            if (e === "") continue;
            e = e === undefined ? partOf(lbl) ? {
                part: partOf(lbl)
            } : null : norm(e);
            if (!e) continue;
            apply(t, e, lbl, true);
            const r = t.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            let best = null;
            for (const o of shapes) if (cx >= o.r.left && cx <= o.r.right && cy >= o.r.top && cy <= o.r.bottom && (!best || o.r.width * o.r.height < best.r.width * best.r.height)) best = o;
            if (best && !best.s.hasAttribute("data-part") && !best.s.hasAttribute("data-tip")) apply(best.s, e, lbl, false);
        }
        for (const ti of svg.querySelectorAll("title")) {
            const el = ti.parentElement;
            if (!el || el === svg || el.closest("[data-tip],[data-part]")) continue;
            const words = ti.textContent.replace(/\s+/g, " ").trim();
            if (!words) continue;
            const cut = words.match(/^([^:.]{1,40}):\s+(.+)$/);
            el.dataset.tip = cut ? cut[2] : words;
            el.dataset.tipTitle = cut ? cut[1] : (el.querySelector("text") || {}).textContent || "What this is";
            ti.remove();
        }
        svg.querySelectorAll("[data-part],[data-tip]").forEach(el => {
            if (!el.classList.contains("dpk")) focusable(el);
        });
    }
    function diagrams(root) {
        if (!P) {
            ready.push(() => diagrams(root));
            return;
        }
        (root || document).querySelectorAll("svg[data-pop]").forEach(tagSvg);
    }
    let moT = 0;
    const watch = () => new MutationObserver(() => {
        clearTimeout(moT);
        moT = setTimeout(() => diagrams(), 150);
    }).observe(document.body, {
        childList: true,
        subtree: true
    });
    if (document.body) watch(); else document.addEventListener("DOMContentLoaded", watch);
    const SEL = "[data-part],[data-tip]";
    const near = t => {
        if (!t || !t.closest) return null;
        const s = t.closest("svg[data-pop]");
        if (s && !s.__pp) tagSvg(s);
        return t.closest(SEL);
    };
    document.addEventListener("mouseover", e => {
        const el = near(e.target);
        if (el && !pinned) showEl(el, false);
    });
    document.addEventListener("mouseout", e => {
        const el = e.target.closest && e.target.closest(SEL);
        if (el && !pinned && !(e.relatedTarget && card && card.contains(e.relatedTarget))) hide();
    });
    document.addEventListener("focusin", e => {
        const el = e.target.closest && e.target.closest(".pp,.dpk");
        if (el) showEl(el, false);
    });
    document.addEventListener("click", e => {
        const el = near(e.target);
        if (el && !window.partsPopOwnClick && !(card && card.contains(el))) {
            e.preventDefault();
            e.stopPropagation();
            showEl(el, true);
            return;
        }
        if (card && !card.contains(e.target)) hide();
    }, true);
    document.addEventListener("keydown", e => {
        if (e.key === "Escape") return hide();
        const el = (e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest(".dpk");
        if (el) {
            e.preventDefault();
            showEl(el, true);
        }
    });
    fetch(src("/parts.json")).then(r => r.json()).then(j => {
        P = j.parts;
        const words = [];
        for (const [k, p] of Object.entries(P)) for (const a of p.aliases || []) {
            KEYOF[a.toLowerCase()] = k;
            words.push(a);
        }
        words.sort((a, b) => b.length - a.length);
        RX = new RegExp("(^|[^A-Za-z0-9-])(" + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![A-Za-z0-9])", "gi");
        window.partsPop.parts = P;
        if (!me || me.dataset.auto !== "off") scan(document.querySelector("main") || document.body);
        ready.splice(0).forEach(f => f());
        diagrams();
    }).catch(() => {
        P = {};
        RX = /$^/g;
        window.partsPop.parts = P;
        ready.splice(0).forEach(f => f());
        diagrams();
    });
    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);
    window.partsPop = {
        scan: scan,
        show: show,
        showEl: showEl,
        hide: hide,
        html: html,
        diagrams: diagrams
    };
})();
