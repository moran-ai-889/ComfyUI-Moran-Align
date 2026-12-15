import { isValidNode, getSelectedNodes, markDirty } from "./utils.js";

export function performAlign(type, nodesInput) {
    const nodes = (nodesInput || getSelectedNodes(true)).filter(isValidNode);
    if (!nodes.length) return;
    if (nodes.length < 2 && !["same-w", "same-h", "same-size"].includes(type)) return;

    const items = nodes.map(n => ({
        node: n, x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1]
    }));

    const minX = Math.min(...items.map(v => v.x));
    const maxX = Math.max(...items.map(v => v.x + v.w));
    const minY = Math.min(...items.map(v => v.y));
    const maxY = Math.max(...items.map(v => v.y + v.h));

    switch (type) {
        case "left": items.forEach(v => v.node.pos[0] = minX); break;
        case "right": items.forEach(v => v.node.pos[0] = maxX - v.w); break;
        case "center-h": {
            const cx = (minX + maxX) / 2;
            items.forEach(v => v.node.pos[0] = cx - v.w / 2);
            break;
        }
        case "top": items.forEach(v => v.node.pos[1] = minY); break;
        case "bottom": items.forEach(v => v.node.pos[1] = maxY - v.h); break;
        case "center-v": {
            const cy = (minY + maxY) / 2;
            items.forEach(v => v.node.pos[1] = cy - v.h / 2);
            break;
        }
        case "same-w": {
            const avgW = items.reduce((s, v) => s + v.w, 0) / items.length;
            items.forEach(v => v.node.size[0] = avgW);
            break;
        }
        case "same-h": {
            const avgH = items.reduce((s, v) => s + v.h, 0) / items.length;
            items.forEach(v => v.node.size[1] = avgH);
            break;
        }
        case "same-size": {
            const avgW = items.reduce((s, v) => s + v.w, 0) / items.length;
            const avgH = items.reduce((s, v) => s + v.h, 0) / items.length;
            items.forEach(v => { v.node.size[0] = avgW; v.node.size[1] = avgH; });
            break;
        }
        case "dist-h": {
            if (items.length < 3) break;
            items.sort((a, b) => a.x - b.x);
            const totalW = items.reduce((s, v) => s + v.w, 0);
            const gapH = (maxX - minX - totalW) / (items.length - 1);
            let curX = minX;
            items.forEach(v => { v.node.pos[0] = curX; curX += v.w + gapH; });
            break;
        }
        case "dist-v": {
            if (items.length < 3) break;
            items.sort((a, b) => a.y - b.y);
            const totalH = items.reduce((s, v) => s + v.h, 0);
            const gapV = (maxY - minY - totalH) / (items.length - 1);
            let curY = minY;
            items.forEach(v => { v.node.pos[1] = curY; curY += v.h + gapV; });
            break;
        }
        case "flow-h": {
            items.sort((a, b) => a.x - b.x);
            const cy = (minY + maxY) / 2;
            let curX = minX;
            items.forEach(v => {
                v.node.pos[0] = curX;
                v.node.pos[1] = cy - v.h / 2;
                curX += v.w + 30;
            });
            break;
        }
        case "flow-v": {
            items.sort((a, b) => a.y - b.y);
            const cx = (minX + maxX) / 2;
            let curY = minY;
            items.forEach(v => {
                v.node.pos[0] = cx - v.w / 2;
                v.node.pos[1] = curY;
                curY += v.h + 30;
            });
            break;
        }
    }

    markDirty();
}

export function doAlign(type) {
    performAlign(type);
}

export function gridLayout() {
    const nodes = getSelectedNodes(true).filter(isValidNode);
    if (nodes.length < 2) return;

    const items = nodes.map(n => ({
        node: n, x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1]
    }));
    const minX = Math.min(...items.map(v => v.x));
    const minY = Math.min(...items.map(v => v.y));
    const maxW = Math.max(...items.map(v => v.w));
    const maxH = Math.max(...items.map(v => v.h));
    const cols = Math.ceil(Math.sqrt(items.length));
    const gap = 30;

    items.forEach((v, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        v.node.pos[0] = minX + col * (maxW + gap);
        v.node.pos[1] = minY + row * (maxH + gap);
    });

    markDirty();
}

export function initAlign(panel) {
    window.gridLayout = gridLayout;
    panel.querySelectorAll("[data-align]").forEach(btnEl => {
        btnEl.onclick = () => performAlign(btnEl.dataset.align);
    });
}