export function getGraph() { return app.canvas?.graph || app.graph || null; }
export function isValidNode(n) {
    return !!(n && n.pos && n.size &&
        Number.isFinite(n.pos[0]) && Number.isFinite(n.pos[1]) &&
        Number.isFinite(n.size[0]) && Number.isFinite(n.size[1]));
}
export function isGroupObj(g) {
    return !!(g && g.pos && g.size && (
        g.constructor?.name === "LGraphGroup" ||
        (window.LiteGraph?.LGraphGroup && g instanceof window.LiteGraph.LGraphGroup) ||
        typeof g.recomputeInsideNodes === "function"
    ));
}
export function inGroup(n, g) {
    if (!isValidNode(n) || !g || !g.pos || !g.size) return false;
    const cx = n.pos[0] + n.size[0] / 2;
    const cy = n.pos[1] + n.size[1] / 2;
    return cx >= g.pos[0] && cx <= g.pos[0] + g.size[0] &&
           cy >= g.pos[1] && cy <= g.pos[1] + g.size[1];
}
export function getSelectedGroups() {
    const graph = getGraph();
    if (!graph || !Array.isArray(graph._groups)) return [];
    const res = new Set(graph._groups.filter(g => g && (g.selected || g.is_selected || app.canvas?.selected_group === g)));
    if (res.size === 0 && app.canvas?.selectedItems) {
        app.canvas.selectedItems.forEach(it => { if (isGroupObj(it)) res.add(it); });
    }
    return Array.from(res);
}
export function getSelectedNodes(includeGroups = true) {
    const graph = getGraph();
    if (!graph) return [];
    const res = new Set();
    if (app.canvas?.selectedItems && app.canvas.selectedItems.size > 0) {
        app.canvas.selectedItems.forEach(item => {
            if (includeGroups && isGroupObj(item)) {
                (graph._nodes || []).forEach(n => { if (isValidNode(n) && inGroup(n, item)) res.add(n); });
            } else if (isValidNode(item)) res.add(item);
        });
    }
    if (res.size === 0 && app.canvas?.selected_nodes) {
        Object.values(app.canvas.selected_nodes).forEach(n => { if (isValidNode(n)) res.add(n); });
    }
    if (res.size === 0 && includeGroups) {
        getSelectedGroups().forEach(g => {
            (graph._nodes || []).forEach(n => { if (isValidNode(n) && inGroup(n, g)) res.add(n); });
        });
    }
    if (res.size === 0) {
        (graph._nodes || []).forEach(n => { if (isValidNode(n) && (n.selected || n.is_selected)) res.add(n); });
    }
    return Array.from(res);
}
export function markDirty() {
    app.canvas?.setDirty?.(true, true);
    app.canvas?.setDirtyCanvas?.(true, true);
    app.graph?.setDirtyCanvas?.(true, true);
}
export function toast(msg) {
    let t = document.getElementById("moran-toast");
    if (!t) { t = document.createElement("div"); t.id = "moran-toast"; document.body.appendChild(t); }
    t.textContent = msg; t.style.opacity = "1";
    clearTimeout(t._timer); t._timer = setTimeout(() => { t.style.opacity = "0"; }, 2400);
}
export function hexToRgba(hex, a) {
    return `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;
}
export function darkenHex(hex, p) {
    const r = Math.floor(parseInt(hex.slice(1, 3), 16) * (1 - p));
    const g = Math.floor(parseInt(hex.slice(3, 5), 16) * (1 - p));
    const b = Math.floor(parseInt(hex.slice(5, 7), 16) * (1 - p));
    return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
}
export function hexToHsl(hex) {
    let r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
        const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0); else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
        h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
}
export function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
    return "#" + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
}
let _ctx = null;
export function measureTextWidth(text, font = "20px Arial") {
    if (!_ctx) _ctx = document.createElement("canvas").getContext("2d");
    _ctx.font = font;
    return _ctx.measureText(String(text ?? "")).width;
}