(function() {
    const DAYS = 45;
    const css = `.ns-time{position:fixed;left:50%;transform:translateX(-50%);bottom:40px;z-index:16;width:min(620px,calc(100vw - 32px));\n    font:10.5px var(--mono,ui-monospace,monospace);color:var(--text-muted,#888);background:var(--bg-glass,rgba(255,255,255,.8));backdrop-filter:blur(10px);\n    border:1px solid var(--border,#e5e5e5);border-radius:12px;padding:8px 10px 6px;transition:opacity .4s}\n  body.saver .ns-time,body.still .ns-time,body:has(.panel.open) .ns-time{opacity:0;pointer-events:none}\n  .ns-time .row{display:flex;align-items:center;gap:8px}\n  .ns-time button.play{flex:none;width:22px;height:22px;border:1px solid var(--border,#ddd);border-radius:50%;background:none;color:inherit;cursor:pointer;display:grid;place-items:center;padding:0}\n  .ns-time button.play svg{width:9px;height:9px;fill:currentColor}\n  .ns-time .bars{flex:1;display:flex;align-items:flex-end;gap:2px;height:30px;cursor:pointer}\n  .ns-time .bars i{flex:1;background:var(--text-muted,#999);opacity:.45;border-radius:1.5px;min-height:2px}\n  .ns-time .bars i.empty{opacity:.15}.ns-time .bars i.on{opacity:1;background:var(--text,#000)}\n  .ns-time .cap{margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:14px}\n  .ns-time .cap b{color:var(--text,#000);font-weight:600}.ns-time .cap a{color:inherit;cursor:pointer;text-decoration:underline dotted;text-underline-offset:2px}\n  .ns-time .ticks{display:flex;gap:2px;height:5px;margin:3px 0 0 30px}.ns-time .ticks i{flex:1;display:flex;justify-content:center}\n  .ns-time .ticks i b{width:4px;height:4px;border-radius:50%;background:var(--text,#000);opacity:.75}.ns-time .ticks i.on b{opacity:1;box-shadow:0 0 0 1.5px var(--text,#000)}\n  .ns-time .chg{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:0}\n  .ns-time .ends{display:flex;justify-content:space-between;font-size:9.5px;opacity:.8;margin-top:2px}\n  html.gv-open .ns-time{display:none}\n  /* a narrow window with the key at the left (12/23): the strip starts beside the key, the repo sign stands above it */\n  @media(min-width:641px) and (max-width:1000px){.ns-time{left:122px;right:16px;width:auto;transform:none}body:has(.ns-time.own) .repo-chip{bottom:calc(var(--tk-h,34px) + 146px)}}\n  .ns-time .cap:empty,.ns-time .chg:empty{display:none}\n  html.wall .ns-time{display:none}\n  .ns-time.own .bars{touch-action:none}\n  .ns-time:not(.own){bottom:calc(var(--tk-h,33px) + 7px)}@media(max-width:640px){.ns-time:not(.own){bottom:calc(var(--tk-h,33px) + 5px)}}   /* on the bottom line, however many rows it takes */\n  /* the open panel: the strip stays under the map, beside it, and clear of the key; inside a dot there is none */\n  @media(min-width:1000px){body:has(.panel.open) .ns-time:not(.own){opacity:1;pointer-events:auto;transform:none;width:auto;max-width:620px;left:max(212px,calc((100vw - var(--pfab,0px)) / 2 - 310px));right:calc(var(--pfab,0px) + 16px)}}\n  @media(min-width:641px) and (max-width:999px){.ns-time:not(.own){left:212px}}\n  .ns-time .all{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px}\n  .ns-time .list{position:absolute;left:0;right:0;bottom:calc(100% + 6px);max-height:min(45vh,calc(100vh - var(--time-top,120px) - var(--toph,57px) - 14px));overflow-y:auto;padding:10px 12px;border:1px solid var(--border,#ddd);border-radius:12px;background:var(--bg,#fff);line-height:2;font-size:11.5px;white-space:normal;margin:0;text-overflow:clip}.ns-time .list[hidden]{display:none}\n  .ns-time .list a{color:var(--text,#000);cursor:pointer;margin-right:14px;white-space:nowrap}.ns-time .list b{display:block;color:var(--text,#000)}\n  .ns-time .list{touch-action:pan-y;overscroll-behavior:contain}.ns-time .grp{margin-top:4px}.ns-time .grp strong a{font-weight:700;text-decoration:none}.ns-time .grp.solo strong a{text-decoration:underline dotted}\n  .ns-time .list.more::after{content:'';display:block;position:sticky;bottom:-10px;height:34px;margin-top:-34px;background:linear-gradient(transparent,var(--bg,#fff));pointer-events:none}\n  @media(max-width:640px){.ns-time:not(.own) .names{display:none}body.day-list .legend{visibility:hidden}}\n  body.has-crumbs .ns-time:not(.own){display:none}\n  .ns-time:not(.own) .ends{opacity:1}.ns-time:not(.own) .bars i:not(.empty):not(.on){opacity:.8}\n  .ns-time .tip{position:absolute;bottom:calc(100% + 26px);transform:translateX(-50%);background:var(--text,#000);color:var(--bg,#fff);font-size:12px;font-weight:600;padding:5px 9px;border-radius:8px;white-space:nowrap;pointer-events:none}.ns-time .tip[hidden]{display:none}\n  @media (max-width:640px){.ns-time{bottom:38px}.ns-time.own{padding:6px 10px 5px}.ns-time.own .bars{height:22px}}`;
    const PLAY = '<svg viewBox="0 0 10 10"><path d="M1 0l9 5-9 5z"/></svg>', STOP = '<svg viewBox="0 0 10 10"><path d="M1 0h3v10H1zM6 0h3v10H6z"/></svg>';
    const esc = s => String(s).replace(/[&<>"]/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
    }[c]));
    const dayOf = t => new Date(t).toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });
    const nice = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC"
    });
    const VERB = {
        added: "added",
        moved: "moved",
        renamed: "renamed",
        merged: "merged",
        done: "done",
        archived: "retired"
    };
    function dayGroups(ids, up) {
        const g = new Map;
        for (const id of ids) {
            let q = id, n = 0;
            while (up[q] && n++ < 16) q = up[q];
            if (!g.has(q)) g.set(q, []);
            if (q !== id) g.get(q).push(id);
        }
        return [ ...g ].sort((a, b) => b[1].length - a[1].length);
    }
    let UP = {}, H, list = [], sel = -1, timer = null, labels = {}, CH = {};
    const CONDENSED = new URLSearchParams(location.search).get("time") === "condensed";
    let G = null;
    async function boot() {
        const Q = new URLSearchParams(location.search), bare = [ "still", "screensaver", "mini", "wall", "bare", "embed", "sub", "preview" ].some(k => Q.has(k)) || window !== window.top;
        const pub = window.NS_PUBLIC || Q.get("public") === "1", own = !pub && Q.get("time") !== "0" && (Q.has("time") || !bare);
        if (!pub && !own) return;
        if (!own) {
            try {
                const r = await fetch("history.json", {
                    cache: "no-store"
                });
                if (!r.ok) return;
                H = await r.json();
            } catch {
                return;
            }
        }
        for (let w = 0; w < 100 && !window.nsReady; w++) await new Promise(r => setTimeout(r, 100));
        if (own) {
            const m = window.nsMapData && window.nsMapData();
            if (!m) return;
            H = {
                created: {},
                days: {}
            };
            for (const n of (m.projects || []).flatMap(p => [ p, ...p.children || [] ])) {
                labels[n.id] = n.label;
                for (const d of new Set(String(n.whyLog || n.why || "").match(/\b20\d\d-\d\d-\d\d\b/g) || [])) {
                    (H.days[d] ||= []).push(n.id);
                    if (!H.created[n.id] || d < H.created[n.id]) H.created[n.id] = d;
                }
            }
            for (const c of m.structureChanges || []) (CH[c.day] ||= []).push(c);
        } else try {
            const m = await (await fetch("map.public.json", {
                cache: "no-store"
            })).json();
            for (const p of m.projects || []) {
                labels[p.id] = p.label;
                UP[p.id] = p.parent || null;
            }
            for (const p of m.projects || []) for (const c of p.children || []) {
                labels[c.id] = c.label;
                if (!(c.id in UP)) UP[c.id] = p.id;
            }
        } catch {}
        if (!own) for (const [d, rows] of Object.entries(H.changes || {})) CH[d] = rows.map(([id, k, to]) => ({
            day: d,
            id: id,
            k: k,
            to: to
        }));
        for (const [d, rows] of Object.entries(CH)) for (const c of rows) if (c.k === "added" && (!H.created[c.id] || d < H.created[c.id])) H.created[c.id] = d;
        const today = dayOf(Date.now());
        for (let i = DAYS - 1; i >= 0; i--) list.push(dayOf(Date.parse(today + "T12:00:00Z") - i * 864e5));
        if (CONDENSED) {
            const QUIET = 8, runs = [];
            let run = null;
            for (const d of list) {
                const ids = H.days[d] || [], u = run ? run.ids : null;
                const alike = u && ids.length <= QUIET && run.quiet && (!ids.length || ids.filter(x => u.has(x)).length / new Set([ ...ids, ...u ]).size >= .4);
                if (alike) {
                    run.days.push(d);
                    ids.forEach(x => run.ids.add(x));
                } else {
                    run = {
                        days: [ d ],
                        ids: new Set(ids),
                        quiet: ids.length <= QUIET
                    };
                    runs.push(run);
                }
            }
            G = {};
            list = runs.map(r => {
                const k = r.days[r.days.length - 1];
                G[k] = {
                    from: r.days[0],
                    to: k,
                    n: r.days.length,
                    ids: [ ...r.ids ],
                    days: r.days
                };
                return k;
            });
            const CH2 = {};
            for (const k of list) {
                const rows = G[k].days.flatMap(d => CH[d] || []);
                if (rows.length) CH2[k] = rows;
            }
            CH = CH2;
        }
        const idsOf = d => G ? G[d].ids : H.days[d] || [];
        const niceOf = d => G && G[d].n > 1 ? `${nice(G[d].from)} – ${nice(d)} · ${G[d].n} days` : nice(d);
        function d0(id) {
            const c = H.created[id];
            return G ? list.find(k => c >= G[k].from && c <= G[k].to) : c;
        }
        const st = document.createElement("style");
        st.textContent = css;
        document.head.appendChild(st);
        const el = document.createElement("div");
        el.className = "ns-time";
        el.setAttribute("aria-label", "What was worked on, day by day");
        const hasCH = Object.keys(CH).length > 0;
        const max = Math.max(1, ...list.map(d => idsOf(d).length));
        el.innerHTML = `<div class="row"><button class="play" type="button" aria-label="Play the last ${DAYS} days">${PLAY}</button><div class="bars">${list.map((d, i) => {
            const n = idsOf(d).length;
            return `<i data-i="${i}" class="${n ? "" : "empty"}" style="height:${n ? 14 + 86 * Math.sqrt(n / max) : 6}%${G && G[d].n > 1 ? `;flex:${Math.min(4, 1 + G[d].n / 6).toFixed(2)}` : ""}" title="${niceOf(d)} · ${n ? `${n} dot${n === 1 ? "" : "s"}` : "no data"}"></i>`;
        }).join("")}</div></div>${hasCH ? `<div class="ticks">${list.map((d, i) => {
            const n = (CH[d] || []).length;
            return `<i data-i="${i}"${G && G[d].n > 1 ? ` style="flex:${Math.min(4, 1 + G[d].n / 6).toFixed(2)}"` : ""}>${n ? `<b title="${niceOf(d)} · ${n} map change${n === 1 ? "" : "s"}"></b>` : ""}</i>`;
        }).join("")}</div>` : ""}<div class="ends"><span>${nice(G ? G[list[0]].from : list[0])}</span><span>TIME${G ? " · alike days merged" : ""} · tap a day${hasCH ? ` · <b style="display:inline-block;width:4px;height:4px;border-radius:50%;background:currentColor;vertical-align:middle"></b> map changed` : ""}</span><span>today</span></div><div class="cap"></div><div class="cap chg"></div>`;
        document.body.appendChild(el);
        if (!own && window.ResizeObserver) {
            const t = document.getElementById("ticker");
            let h = t && t.offsetHeight;
            if (t) new ResizeObserver(() => {
                if (t.offsetHeight !== h) {
                    h = t.offsetHeight;
                    dispatchEvent(new Event("resize"));
                }
            }).observe(t);
        }
        if (!own) {
            const top = () => {
                const b = el.getBoundingClientRect();
                if (b.height) document.documentElement.style.setProperty("--time-top", Math.round(innerHeight - b.top) + "px");
            };
            top();
            addEventListener("resize", top);
            if (window.ResizeObserver) new ResizeObserver(top).observe(el);
            new MutationObserver(() => {
                if (sel >= 0 && document.body.classList.contains("has-crumbs")) {
                    stop();
                    pick(-1);
                }
            }).observe(document.body, {
                attributes: true,
                attributeFilter: [ "class" ]
            });
        }
        if (!own) dispatchEvent(new Event("resize"));
        if (own) {
            el.classList.add("own");
            let at = "";
            const seat = () => {
                const tops = [ ...document.querySelectorAll(innerWidth <= 640 ? ".askbar, #repoChip" : ".askbar") ].map(x => x.getBoundingClientRect()).filter(b => b.height > 0).map(b => b.top);
                const to = tops.length ? Math.round(innerHeight - Math.min(...tops) + 8) + "px" : "";
                if (to === at) return;
                at = el.style.bottom = to;
                setTimeout(() => dispatchEvent(new Event("resize")), 50);
            };
            seat();
            addEventListener("resize", seat);
            [ 600, 2500, 6e3 ].forEach(t => setTimeout(seat, t));
            if (window.ResizeObserver) {
                const o = new ResizeObserver(() => setTimeout(seat, 60));
                for (const x of document.querySelectorAll(".askbar, #repoChip, #ticker")) o.observe(x);
            }
        }
        const bars = el.querySelector(".bars"), ticks = el.querySelector(".ticks") || document.createElement("div"), cap = el.querySelector(".cap"), chg = el.querySelector(".chg"), btn = el.querySelector(".play");
        const all = document.createElement("div");
        all.className = "cap list";
        all.hidden = true;
        if (!own) {
            el.appendChild(all);
            const more = () => all.classList.toggle("more", all.scrollHeight - all.scrollTop - all.clientHeight > 4);
            all.addEventListener("scroll", more, {
                passive: true
            });
            const show = o => {
                all.hidden = !o;
                document.body.classList.toggle("day-list", !!o);
                if (o) {
                    all.scrollTop = 0;
                    more();
                }
                const b = cap.querySelector(".all");
                if (b) b.setAttribute("aria-expanded", o ? "true" : "false");
            };
            cap.addEventListener("click", e => {
                if (e.target.closest(".all")) {
                    stop();
                    show(all.hidden);
                }
            });
            document.addEventListener("pointerdown", e => {
                if (!all.hidden && !el.contains(e.target)) show(false);
            }, true);
            document.addEventListener("keydown", e => {
                if (e.key === "Escape") show(false);
            });
        }
        const pick = i => {
            sel = i;
            all.hidden = true;
            document.body.classList.remove("day-list");
            [ ...bars.children ].forEach((b, k) => b.classList.toggle("on", k === i));
            [ ...ticks.children ].forEach((b, k) => b.classList.toggle("on", k === i));
            if (i < 0) {
                cap.innerHTML = "";
                chg.innerHTML = "";
                window.nsLight && window.nsLight([]);
                window.nsBorn && window.nsBorn(null);
                return;
            }
            const d = list[i], ids = idsOf(d), born = Object.keys(H.created).filter(id => (G ? d0(id) === d : H.created[id] === d) && labels[id]);
            window.nsBorn && window.nsBorn(H.created, d);
            const cs = CH[d] || [];
            window.nsLight && window.nsLight([ ...new Set([ ...ids, ...cs.map(c => c.id) ]) ]);
            const nm = id => `<a data-id="${esc(id)}">${esc(String(labels[id] || id).replace(/ · \d+$/, ""))}</a>`;
            if (!own) {
                const L = ids.filter(id => labels[id]);
                all.innerHTML = `<b>${niceOf(d)} · ${L.length} worked on</b>` + dayGroups(L, UP).map(([p, kids]) => `<div class="grp${kids.length ? "" : " solo"}"><strong>${nm(p)}</strong>${kids.map(nm).join(" ")}</div>`).join("");
                all.hidden = true;
                cap.innerHTML = `<b>${niceOf(d)}</b> · ${L.length ? `<button type="button" class="all" aria-expanded="false">${L.length} worked on, show all</button><span class="names">: ${L.slice(0, 8).map(nm).join(", ")}${L.length > 8 ? " …" : ""}</span>` : H.generatedAt && d > H.generatedAt ? `no data yet (the map was last rebuilt ${nice(H.generatedAt)})` : "no data"}`;
            } else cap.innerHTML = `<b>${niceOf(d)}</b> · ${ids.length ? `${ids.length} worked on: ${ids.filter(id => labels[id]).slice(0, 8).map(nm).join(", ")}${ids.length > 8 ? " …" : ""}` : H.generatedAt && d > H.generatedAt ? `no data yet (the map was last rebuilt ${nice(H.generatedAt)})` : "no data"}` + (born.length ? ` · new: ${born.slice(0, 4).map(nm).join(", ")}` : "");
            const by = {};
            for (const c of cs) (by[c.k] ||= []).push(c);
            const dot = c => labels[c.id] ? nm(c.id) : esc(c.label || c.id), tgt = id => id ? labels[id] ? nm(id) : esc(id) : "";
            const part = k => {
                const r = by[k];
                if (!r) return "";
                if (k === "moved" || k === "merged") return r.slice(0, 3).map(c => `${dot(c)} ${k === "moved" ? "moved under" : "merged into"} ${tgt(c.to)}`).join(" · ") + (r.length > 3 ? ` · +${r.length - 3} ${k}` : "");
                if (k === "renamed") return r.slice(0, 3).map(c => `${dot(c)} renamed${c.from ? ` (was ${esc(c.from)})` : ""}`).join(" · ") + (r.length > 3 ? ` · +${r.length - 3} renamed` : "");
                return `${r.length} ${VERB[k]}: ${r.slice(0, 4).map(dot).join(", ")}${r.length > 4 ? " …" : ""}`;
            };
            chg.innerHTML = cs.length ? `<b>map changed</b> · ${[ "added", "moved", "renamed", "merged", "done", "archived" ].map(part).filter(Boolean).join(" · ")}` : "";
        };
        const stop = () => {
            clearInterval(timer);
            timer = null;
            btn.innerHTML = PLAY;
        };
        if (own) {
            const tip = document.createElement("div");
            tip.className = "tip";
            tip.hidden = true;
            el.appendChild(tip);
            let was = -1, slid = false, touched = 0;
            const at = e => {
                const b = bars.getBoundingClientRect(), i = Math.max(0, Math.min(bars.children.length - 1, Math.floor((e.clientX - b.left) / b.width * bars.children.length))), me = el.getBoundingClientRect();
                if (i !== sel) {
                    if (was !== i) slid = slid || e.type === "pointermove";
                    pick(i);
                }
                tip.textContent = niceOf(list[i]);
                tip.hidden = false;
                tip.style.left = Math.max(44, Math.min(me.width - 44, e.clientX - me.left)) + "px";
            };
            bars.addEventListener("pointerdown", e => {
                if (e.pointerType !== "touch") return;
                stop();
                was = sel;
                slid = false;
                try {
                    bars.setPointerCapture(e.pointerId);
                } catch {}
                at(e);
            });
            bars.addEventListener("pointermove", e => {
                if (e.pointerType === "touch" && !tip.hidden) at(e);
            });
            for (const k of [ "pointerup", "pointercancel" ]) bars.addEventListener(k, e => {
                if (e.pointerType !== "touch") return;
                tip.hidden = true;
                touched = Date.now();
                if (k === "pointerup" && !slid && sel === was) pick(-1);
            });
            bars.addEventListener("click", e => {
                if (Date.now() - touched < 700) e.stopImmediatePropagation();
            });
        }
        bars.addEventListener("click", e => {
            const b = e.target.closest("i");
            if (!b) return;
            stop();
            const i = +b.dataset.i;
            pick(i === sel ? -1 : i);
        });
        ticks.addEventListener("click", e => {
            const b = e.target.closest("i");
            if (!b) return;
            stop();
            const i = +b.dataset.i;
            pick(i === sel ? -1 : i);
        });
        el.querySelectorAll(".cap").forEach(c => c.addEventListener("click", e => {
            const a = e.target.closest("a[data-id]");
            if (a && window.nsOpen) {
                stop();
                window.nsOpen(a.dataset.id);
            }
        }));
        btn.addEventListener("click", () => {
            if (timer) return stop();
            btn.innerHTML = STOP;
            let i = 0;
            pick(i);
            timer = setInterval(() => {
                i++;
                if (i >= list.length) {
                    stop();
                    return pick(-1);
                }
                pick(i);
            }, 800);
        });
        const q = new URLSearchParams(location.search).get("day"), qi = G ? list.findIndex(k => q >= G[k].from && q <= G[k].to) : list.indexOf(q);
        if (q && qi >= 0) pick(qi);
        document.addEventListener("keydown", e => {
            if (e.key === "Escape" && sel >= 0) {
                stop();
                pick(-1);
            }
        });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
