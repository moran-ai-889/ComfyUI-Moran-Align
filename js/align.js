import { isValidNode, getSelectedNodes, markDirty } from "./utils.js";

export function performAlign(type, nodesInput) {
    const nodes = (nodesInput || getSelectedNodes(true)).filter(isValidNode);
    if (!nodes.length) return;
    if (nodes.length < 2 && !["same-w", "same-h", "same-size"].includes(type)) return;

    const items = nodes.map(n => ({ node: n, x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1] }));
    const minX = Math.min(...items.map(v => v.x)), maxX = Math.max(...items.map(v => v.x + v.w));
    const minY = Math.min(...items.map(v => v.y)), maxY = Math.max(...items.map(v => v.y + v.h));

    switch (type) {
        case "left": items.forEach(v => v.node.pos[0] = minX); break;
        case "right": items.forEach(v => v.node.pos[0] = maxX - v.w); break;
        case "center-h": { const c = (minX + maxX) / 2; items.forEach(v => v.node.pos[0] = c - v.w / 2); break; }
        case "top": items.forEach(v => v.node.pos[1] = minY); break;
        case "bottom": items.forEach(v => v.node.pos[1] = maxY - v.h); break;
        case "center-v": { const c = (minY + maxY) / 2; items.forEach(v => v.node.pos[1] = c - v.h / 2); break; }
        case "same-w": { const w = items.reduce((s, v) => s + v.w, 0) / items.length; items.forEach(v => v.node.size[0] = w); break; }
        case "same-h": { const h = items.reduce((s, v) => s + v.h, 0) / items.length; items.forEach(v => v.node.size[1] = h); break; }
        case "same-size": {
            const w = items.reduce((s, v) => s + v.w, 0) / items.length;
            const h = items.reduce((s, v) => s + v.h, 0) / items.length;
            items.forEach(v => { v.node.size[0] = w; v.node.size[1] = h; });
            break;
        }
        case "dist-h": {
            if (items.length < 3) break;
            items.sort((a, b) => a.x - b.x);
            const gap = (maxX - minX - items.reduce((s, v) => s + v.w, 0)) / (items.length - 1);
            let cur = minX; items.forEach(v => { v.node.pos[0] = cur; cur += v.w + gap; });
            break;
        }
        case "dist-v": {
            if (items.length < 3) break;
            items.sort((a, b) => a.y - b.y);
            const gap = (maxY - minY - items.reduce((s, v) => s + v.h, 0)) / (items.length - 1);
            let cur = minY; items.forEach(v => { v.node.pos[1] = cur; cur += v.h + gap; });
            break;
        }
        case "flow-h": {
            items.sort((a, b) => a.x - b.x);
            const cy = (minY + maxY) / 2; let curX = minX;
            items.forEach(v => { v.node.pos[0] = curX; v.node.pos[1] = cy - v.h / 2; curX += v.w + 30; });
            break;
        }
        case "flow-v": {
            items.sort((a, b) => a.y - b.y);
            const cx = (minX + maxX) / 2; let curY = minY;
            items.forEach(v => { v.node.pos[0] = cx - v.w / 2; v.node.pos[1] = curY; curY += v.h + 30; });
            break;
        }
    }
    markDirty();
}

export function gridLayout() {
    const nodes = getSelectedNodes(true).filter(isValidNode);
    if (nodes.length < 2) return;
    const items = nodes.map(n => ({ node: n, x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1] }));
    const minX = Math.min(...items.map(v => v.x)), minY = Math.min(...items.map(v => v.y));
    const maxW = Math.max(...items.map(v => v.w)), maxH = Math.max(...items.map(v => v.h));
    const cols = Math.ceil(Math.sqrt(items.length));
    items.forEach((v, i) => {
        v.node.pos[0] = minX + (i % cols) * (maxW + 30);
        v.node.pos[1] = minY + Math.floor(i / cols) * (maxH + 30);
    });
    markDirty();
}

export function initAlign(panel) {
    window.gridLayout = gridLayout;
    panel.querySelectorAll("[data-align]").forEach(b => b.onclick = () => performAlign(b.dataset.align));
}