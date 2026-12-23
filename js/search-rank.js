(function(root) {
    const SIDE = /^(?:pl-|ww-|feature-)/;
    const NAME = 70;
    const side = id => SIDE.test(String(id || ""));
    function compare(a, b) {
        return (b.name ? 1 : 0) - (a.name ? 1 : 0) || (a.name && b.name ? (side(a.id) ? 1 : 0) - (side(b.id) ? 1 : 0) : 0) || b.s - a.s;
    }
    const api = {
        side: side,
        compare: compare,
        SIDE: SIDE,
        NAME: NAME
    };
    if (typeof module === "object" && module.exports) module.exports = api; else root.nsSearchRank = api;
})(typeof window !== "undefined" ? window : globalThis);
