import {
    getGraph, isValidNode, isGroupObj, inGroup, getSelectedNodes,
    markDirty, toast, hexToHsl, hslToHex, hexToRgba, darkenHex
} from "./utils.js";

function classifyNode(n) {
    const t = `${n.type || ""} ${n.title || ""} ${n.comfyClass || ""}`.toLowerCase();
    if (/lora|lycoris|hypernetwork|微调/.test(t))
        return { key: "lora", title: "🧩 LoRA", baseHueShift: 280, order: 3 };
    if (/checkpoint|unet|loader|load|加载|模型|clip.?loader|vae.?loader|dual.?clip|triple.?clip/.test(t) &&
        !/text.?encode|文本编码|提示词|decode|encode|保存|预览/.test(t))
        return { key: "loader", title: "📦 模型/CLIP/VAE加载器", baseHueShift: 205, order: 1 };
    if (/vae.?decode|vae.?encode|vaedecode|vaeencode|vae解码|vae编码/.test(t))
        return { key: "vae", title: "🖼️ VAE编解码", baseHueShift: 35, order: 4 };
    if (/clip|text.?encode|文本编码|提示词|conditioning|positive|negative|条件/.test(t))
        return { key: "text", title: "📝 文本与条件", baseHueShift: 145, order: 2 };
    if (/ksampler|sampler|latent|采样|空latent|噪波|noise|sigmas|guider/.test(t))
        return { key: "sampler", title: "⚡ 采样与潜空间", baseHueShift: 265, order: 5 };
    if (/save|preview|image|图像|保存|预览|upscale|放大/.test(t))
        return { key: "image", title: "💾 图像与输出", baseHueShift: 15, order: 6 };
    return { key: "other", title: "🔧 其他", baseHueShift: 210, order: 7 };
}

function getLinksList(graph) {
    const links = graph?.links;
    if (!links) return [];
    if (typeof links.forEach === "function") {
        const out = [];
        links.forEach(v => out.push(v));
        return out;
    }
    return Object.values(links);
}

function clusterByLinks(nodes, graph) {
    const set = new Set(nodes);
    const byId = new Map();
    (graph._nodes || []).forEach(n => { if (n && n.id != null) byId.set(String(n.id), n); });

    const adj = new Map();
    nodes.forEach(n => adj.set(n, []));
    const connect = (a, b) => {
        if (!a || !b || a === b || !set.has(a) || !set.has(b)) return;
        if (!adj.get(a).includes(b)) adj.get(a).push(b);
        if (!adj.get(b).includes(a)) adj.get(b).push(a);
    };

    getLinksList(graph).forEach(link => {
        if (!link) return;
        const oid = link.origin_id ?? link.originId;
        const tid = link.target_id ?? link.targetId;
        if (oid != null && tid != null) connect(byId.get(String(oid)), byId.get(String(tid)));
    });

    (graph._groups || []).forEach(g => {
        if (!isGroupObj(g)) return;
        const inside = nodes.filter(n => inGroup(n, g));
        for (let i = 1; i < inside.length; i++) connect(inside[0], inside[i]);
    });

    const visited = new Set(), comps = [];
    nodes.forEach(start => {
        if (visited.has(start)) return;
        const q = [start], comp = [];
        visited.add(start);
        while (q.length) {
            const cur = q.shift();
            comp.push(cur);
            (adj.get(cur) || []).forEach(nb => {
                if (!visited.has(nb)) { visited.add(nb); q.push(nb); }
            });
        }
        comps.push(comp);
    });

    const multi = comps.filter(c => c.length > 1);
    const singles = comps.filter(c => c.length === 1);
    if (multi.length > 0) {
        singles.forEach(([n]) => {
            const cx = n.pos[0] + n.size[0] / 2;
            const cy = n.pos[1] + n.size[1] / 2;
            let best = null, bestDist = Infinity;
            multi.forEach(c => {
                const minX = Math.min(...c.map(m => m.pos[0]));
                const maxX = Math.max(...c.map(m => m.pos[0] + m.size[0]));
                const minY = Math.min(...c.map(m => m.pos[1]));
                const maxY = Math.max(...c.map(m => m.pos[1] + m.size[1]));
                const d = Math.hypot(Math.max(minX - cx, 0, cx - maxX), Math.max(minY - cy, 0, cy - maxY));
                if (d < bestDist) { bestDist = d; best = c; }
            });
            if (best && bestDist <= 400) best.push(n);
            else multi.push([n]);
        });
        return multi;
    }
    return comps;
}

const rectHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function runAutoGroup(onlySelected) {
    const graph = getGraph();
    if (!graph || !graph._nodes) return toast("未找到当前画布");

    const nodes = onlySelected
        ? getSelectedNodes(true)
        : (graph._nodes || []).filter(isValidNode);

    if (!nodes.length) {
        return toast(onlySelected ? "请先框选节点，或点中组框标题" : "画布上没有可处理节点");
    }

    const nodeSet = new Set(nodes);
    const clusters = clusterByLinks(nodes, graph);
    clusters.sort((a, b) => Math.min(...a.map(n => n.pos[0])) - Math.min(...b.map(n => n.pos[0])));

    // 清理本次范围旧自动组
    if (Array.isArray(graph._groups)) {
        for (let i = graph._groups.length - 1; i >= 0; i--) {
            const g = graph._groups[i];
            if (!g || !g._moranAutoGroup) continue;
            const inside = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, g));
            if (inside.length > 0 && inside.every(n => nodeSet.has(n))) graph._groups.splice(i, 1);
        }
    }

    const obstacles = [];
    (graph._nodes || []).forEach(n => {
        if (isValidNode(n) && !nodeSet.has(n)) {
            obstacles.push({ x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1] });
        }
    });
    (graph._groups || []).forEach(g => {
        if (g && g.pos && g.size) obstacles.push({ x: g.pos[0], y: g.pos[1], w: g.size[0], h: g.size[1] });
    });

    const selectedHex = window.__moranActiveColor || null;
    const selectedHsl = selectedHex ? hexToHsl(selectedHex) : null;

    const pad = 20, gapY = 24, gapX = 60, titleH = 42;
    const multiWf = clusters.length > 1;

    clusters.forEach((comp, wfIdx) => {
        const anchorX = Math.min(...comp.map(n => n.pos[0]));
        const anchorY = Math.min(...comp.map(n => n.pos[1]));

        const wfHueOffset = multiWf ? wfIdx * 47 : 0;
        const wfHsl = selectedHsl
            ? {
                h: selectedHsl.h + (multiWf && !onlySelected ? wfHueOffset : 0),
                s: Math.max(selectedHsl.s, 45),
                l: Math.min(Math.max(selectedHsl.l, 38), 62)
            }
            : { h: (210 + wfHueOffset) % 360, s: 48, l: 46 };

        const bucketMap = new Map();
        comp.forEach(n => {
            const c = classifyNode(n);
            if (!bucketMap.has(c.key)) bucketMap.set(c.key, { cat: c, list: [] });
            bucketMap.get(c.key).list.push(n);
        });
        const ordered = Array.from(bucketMap.values()).sort((a, b) => a.cat.order - b.cat.order);

        const relNodes = [], relGroups = [];
        let colX = 0, maxBottom = 0;

        ordered.forEach(({ cat, list }) => {
            let compColor;
            if (selectedHsl) {
                const deltaMap = { loader: 0, text: 22, lora: -35, vae: 45, sampler: 90, image: 160, other: 180 };
                const dh = deltaMap[cat.key] ?? 0;
                compColor = hslToHex(wfHsl.h + dh, wfHsl.s, wfHsl.l);
            } else {
                compColor = hslToHex(wfHsl.h + (cat.baseHueShift - 210), wfHsl.s, wfHsl.l);
            }
            const darkTitle = darkenHex(compColor, 0.45);
            const nodeBg = hexToRgba(compColor, 0.82);

            list.sort((a, b) => (a.pos[1] - b.pos[1]) || (a.pos[0] - b.pos[0]));
            let curY = 0, colMaxW = 0;
            list.forEach(n => {
                relNodes.push({ node: n, rx: colX, ry: curY, compColor, darkTitle, nodeBg });
                curY += n.size[1] + gapY;
                colMaxW = Math.max(colMaxW, n.size[0]);
            });
            const colH = Math.max(curY - gapY, 20);
            maxBottom = Math.max(maxBottom, colH);
            relGroups.push({
                title: multiWf ? `W${wfIdx + 1} · ${cat.title}` : cat.title,
                color: compColor,
                rx: colX - pad, ry: -pad - titleH,
                rw: colMaxW + pad * 2, rh: colH + pad * 2 + titleH
            });
            colX += colMaxW + gapX;
        });

        const totalMinX = -pad, totalMinY = -pad - titleH;
        const totalW = (colX - gapX) + pad - totalMinX;
        const totalH = maxBottom + pad * 2 + titleH;
        let moveX = 0, moveY = 0;

        for (let i = 0; i < 15; i++) {
            const test = {
                x: anchorX + totalMinX + moveX,
                y: anchorY + totalMinY + moveY,
                w: totalW, h: totalH
            };
            const hit = obstacles.find(o => rectHit(test, o));
            if (!hit) break;
            moveX += (hit.x + hit.w + 80) - test.x;
        }

        relNodes.forEach(({ node, rx, ry, darkTitle, nodeBg }) => {
            node.pos[0] = anchorX + rx + moveX;
            node.pos[1] = anchorY + ry + moveY;
            node.bgcolor = nodeBg;
            node.color = darkTitle;
            node.boxcolor = darkTitle;
            node.setDirtyCanvas?.(true, true);
        });

        relGroups.forEach(rg => {
            const g = new LiteGraph.LGraphGroup(rg.title);
            g.pos = [anchorX + rg.rx + moveX, anchorY + rg.ry + moveY];
            g.size = [rg.rw, rg.rh];
            g.color = rg.color;
            g._moranAutoGroup = true;
            graph.add(g);
            obstacles.push({ x: g.pos[0], y: g.pos[1], w: g.size[0], h: g.size[1] });
        });

        // 同步撑大外层手动大组，避免节点脱框
        (graph._groups || []).forEach(g => {
            if (!g || g._moranAutoGroup) return;
            const inside = comp.filter(n => inGroup(n, g));
            if (inside.length === 0) return;
            const minX = Math.min(...inside.map(n => n.pos[0]));
            const minY = Math.min(...inside.map(n => n.pos[1]));
            const maxX = Math.max(...inside.map(n => n.pos[0] + n.size[0]));
            const maxY = Math.max(...inside.map(n => n.pos[1] + n.size[1]));
            const th = (g.font_size || 20) * 1.4;
            g.pos[0] = Math.min(g.pos[0], minX - 20);
            g.pos[1] = Math.min(g.pos[1], minY - 20 - th);
            g.size[0] = Math.max(g.pos[0] + g.size[0], maxX + 20) - g.pos[0];
            g.size[1] = Math.max(g.pos[1] + g.size[1], maxY + 20) - g.pos[1];
        });
    });

    markDirty();
    toast(`✅ 识别到 ${clusters.length} 套工作流并完成染色分组${selectedHex ? "（采用选定主色）" : ""}`);
}

export function initAutoGroup(panel) {
    const btnSel = document.getElementById("mr-auto-selected");
    const btnAll = document.getElementById("mr-auto-all");
    if (btnSel) btnSel.onclick = () => runAutoGroup(true);
    if (btnAll) btnAll.onclick = () => runAutoGroup(false);
}