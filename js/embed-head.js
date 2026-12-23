(function() {
    const CRUMB = /^(eyebrow|kick|kicker|crumb|crumbs|breadcrumb|breadcrumbs|lbl|over|overline|path|trail|ns-path)$/;
    const LEAD = /^(lede|lead|sub|subtitle|dek|tagline|intro|standfirst|summary)$/;
    const META = /^(meta|byline|asof|stamp|state|status|st|chip|chips|pill|pills|due|draft|cap|s|tags|badge|badges|when|date|updated)$/;
    const HEAVY = "img,video,iframe,table,canvas,button,input,select,textarea,figure,pre,ul,ol";
    const cls = el => [ ...el.classList || [] ].map(c => c.toLowerCase());
    const has = (el, re) => cls(el).some(c => re.test(c));
    const txt = el => (el.textContent || "").replace(/\s+/g, " ").trim();
    const plain = (el, max) => !el.querySelector(HEAVY) && ![ ...el.querySelectorAll("svg") ].some(s => (s.getAttribute("width") | 0) > 24 || s.getAttribute("viewBox") && !s.getAttribute("width")) && txt(el).length <= max;
    const skip = el => el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "TEMPLATE" || el.tagName === "svg" || el.tagName === "SVG" || el.tagName === "LINK";
    const hide = (el, out) => {
        el.style.setProperty("display", "none", "important");
        el.setAttribute("data-ns-embed-hidden", "");
        out.push(el);
    };
    window.nsEmbedHead = function(doc) {
        doc = doc || document;
        const root = doc.documentElement;
        if (!root || !doc.body) return null;
        if (root.hasAttribute("data-ns-embed")) return {
            lead: root.getAttribute("data-ns-embed-lead") || "",
            hidden: []
        };
        const h1 = doc.body.querySelector("h1");
        if (!h1 || h1.hasAttribute("data-embed-keep")) return null;
        const h2 = doc.body.querySelector("h2,h3");
        if (h2 && h2.compareDocumentPosition(h1) & 4) return null;
        const hidden = [];
        let lead = "";
        const small = h1.querySelector("small");
        for (let el = h1.previousElementSibling; el; el = el.previousElementSibling) {
            if (skip(el)) continue;
            if ((has(el, CRUMB) || has(el, META) || has(el, /^ns-path$/) || /breadcrumb/i.test(el.getAttribute("aria-label") || "")) && plain(el, 220)) hide(el, hidden); else break;
        }
        hide(h1, hidden);
        for (let el = h1.nextElementSibling; el; el = el.nextElementSibling) {
            if (skip(el)) continue;
            if (has(el, LEAD) && plain(el, 900)) {
                if (lead) break;
                lead = txt(el);
                hide(el, hidden);
                continue;
            }
            if (has(el, META) && plain(el, 300)) {
                hide(el, hidden);
                continue;
            }
            if (el.tagName === "SPAN" && plain(el, 120)) {
                hide(el, hidden);
                continue;
            }
            if (/^(DIV|P)$/.test(el.tagName) && el.children.length && [ ...el.children ].every(c => has(c, /^(chip|pill|badge|tag|st|status)$/)) && plain(el, 300)) {
                hide(el, hidden);
                continue;
            }
            break;
        }
        if (!lead && small) lead = txt(small);
        const box = h1.parentElement;
        if (box && box !== doc.body && !/^(MAIN|ARTICLE)$/.test(box.tagName) && !has(box, /^(wrap|container|page|main|content)$/) && [ ...box.children ].every(c => c.hasAttribute("data-ns-embed-hidden") || skip(c))) hide(box, hidden);
        root.setAttribute("data-ns-embed", "");
        root.setAttribute("data-ns-embed-lead", lead);
        return {
            lead: lead,
            hidden: hidden
        };
    };
    if (/[?&]embed=1(&|$)/.test(location.search) && window.parent !== window) {
        const run = () => {
            const r = window.nsEmbedHead(document);
            if (r) try {
                window.parent.postMessage({
                    ns: "embed-head",
                    lead: r.lead,
                    href: location.pathname
                }, "*");
            } catch {}
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
    }
})();
