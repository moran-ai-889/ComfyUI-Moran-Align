import {
    getGraph, isValidNode, isGroupObj, inGroup, getSelectedNodes, markDirty,
    toast, hexToHsl, hslToHex, hexToRgba, darkenHex, measureTextWidth
} from "./utils.js";

function classifyNode(n) {
    const t = `${n.type || ""} ${n.title || ""} ${n.comfyClass || ""}`.toLowerCase();
    if (/lora|lycoris|hypernetwork|微调/.test(t)) return { key: "lora", title: "🧩 LoRA", shift: 280, order: 3 };
    if (/checkpoint|unet|loader|load|加载|模型|clip.?loader|vae.?loader|dual.?clip/.test(t) && !/text.?encode|文本编码|提示词|decode|encode|保存|预览/.test(t))
        return { key: "loader", title: "📦 模型/CLIP/VAE加载器", shift: 205, order: 1 };
    if (/vae.?decode|vae.?encode|vaedecode|vaeencode|vae解码|vae编码/.test(t))
        return { key: "vae", title: "🖼️ VAE编解码", shift: 35, order: 4 };
    if (/clip|text.?encode|文本编码|提示词|conditioning|positive|negative|条件/.test(t))
        return { key: "text", title: "📝 文本与条件", shift: 145, order: 2 };
    if (/ksampler|sampler|latent|采样|空latent|噪波|noise|sigmas|guider/.test(t))
        return { key: "sampler", title: "⚡ 采样与潜空间", shift: 265, order: 5 };
    if (/save|preview|image|图像|保存|预览|upscale|放大/.test(t))
        return { key: "image", title: "💾 图像与输出", shift: 15, order: 6 };
    return { key: "other", title: "🔧 其他", shift: 210, order: 7 };
}

function getLinks(graph) {
    const l = graph?.links; if (!l) return [];
    if (typeof l.forEach === "function") { const out = []; l.forEach(v => out.push(v)); return out; }
    return Object.values(l);
}

function clusterByLinks(nodes, graph) {
    const set = new Set(nodes);
    const byId = new Map((graph._nodes || []).map(n => [String(n.id), n]));
    const adj = new Map(nodes.map(n => [n, []]));
    const connect = (a, b) => {
        if (!a || !b || a === b || !set.has(a) || !set.has(b)) return;
        if (!adj.get(a).includes(b)) adj.get(a).push(b);
        if (!adj.get(b).includes(a)) adj.get(b).push(a);
    };
    getLinks(graph).forEach(l => {
        if (l && l.origin_id != null && l.target_id != null)
            connect(byId.get(String(l.origin_id)), byId.get(String(l.target_id)));
    });
    (graph._groups || []).forEach(g => {
        if (!isGroupObj(g)) return;
        const inside = nodes.filter(n => inGroup(n, g));
        for (let i = 1; i < inside.length; i++) connect(inside[0], inside[i]);
    });
    const visited = new Set(), comps = [];
    nodes.forEach(start => {
        if (visited.has(start)) return;
        const q = [start], comp = []; visited.add(start);
        while (q.length) {
            const cur = q.shift(); comp.push(cur);
            (adj.get(cur) || []).forEach(nb => { if (!visited.has(nb)) { visited.add(nb); q.push(nb); } });
        }
        comps.push(comp);
    });
    return comps;
}

const rectHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function runAutoGroup(onlySelected) {
    const graph = getGraph();
    if (!graph || !graph._nodes) return toast("未找到当前画布");
    const nodes = onlySelected ? getSelectedNodes(true) : (graph._nodes || []).filter(isValidNode);
    if (!nodes.length) return toast(onlySelected ? "请先框选节点" : "画布无节点");

    const nodeSet = new Set(nodes);
    const clusters = clusterByLinks(nodes, graph).sort(
        (a, b) => Math.min(...a.map(n => n.pos[0])) - Math.min(...b.map(n => n.pos[0]))
    );

    if (Array.isArray(graph._groups)) {
        for (let i = graph._groups.length - 1; i >= 0; i--) {
            const g = graph._groups[i];
            if (!g || !g._moranAutoGroup) continue;
            const inside = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, g));
            if (inside.length > 0 && inside.every(n => nodeSet.has(n))) graph._groups.splice(i, 1);
        }
    }

    const obstacles = [];
    (graph._nodes || []).forEach(n => { if (isValidNode(n) && !nodeSet.has(n)) obstacles.push({ x: n.pos[0], y: n.pos[1], w: n.size[0], h: n.size[1] }); });
    (graph._groups || []).forEach(g => { if (g?.pos && g?.size) obstacles.push({ x: g.pos[0], y: g.pos[1], w: g.size[0], h: g.size[1] }); });

    const selectedHex = window.__moranActiveColor || null;
    const selectedHsl = selectedHex ? hexToHsl(selectedHex) : null;
    const pad = 20, gapY = 24, gapX = 76, titleH = 42;
    const multi = clusters.length > 1;

    clusters.forEach((comp, wfIdx) => {
        const anchorX = Math.min(...comp.map(n => n.pos[0]));
        const anchorY = Math.min(...comp.map(n => n.pos[1]));
        const wfHue = multi ? wfIdx * 47 : 0;
        const wfHsl = selectedHsl
            ? { h: selectedHsl.h + (multi && !onlySelected ? wfHue : 0), s: Math.max(selectedHsl.s, 45), l: Math.min(Math.max(selectedHsl.l, 38), 62) }
            : { h: (210 + wfHue) % 360, s: 48, l: 46 };

        const buckets = new Map();
        comp.forEach(n => {
            const c = classifyNode(n);
            if (!buckets.has(c.key)) buckets.set(c.key, { cat: c, list: [] });
            buckets.get(c.key).list.push(n);
        });
        const ordered = [...buckets.values()].sort((a, b) => a.cat.order - b.cat.order);

        const relNodes = [], relGroups = [];
        let colX = 0, maxBottom = 0;

        ordered.forEach(({ cat, list }) => {
            let compColor = selectedHsl
                ? hslToHex(wfHsl.h + ({ loader: 0, text: 22, lora: -35, vae: 45, sampler: 90, image: 160, other: 180 }[cat.key] ?? 0), wfHsl.s, wfHsl.l)
                : hslToHex(wfHsl.h + (cat.shift - 210), wfHsl.s, wfHsl.l);
            const darkTitle = darkenHex(compColor, 0.45);
            const nodeBg = hexToRgba(compColor, 0.82);

            list.sort((a, b) => (a.pos[1] - b.pos[1]) || (a.pos[0] - b.pos[0]));
            let curY = 0, colMaxW = 0;
            list.forEach(n => {
                relNodes.push({ node: n, rx: colX, ry: curY, darkTitle, nodeBg });
                curY += n.size[1] + gapY;
                colMaxW = Math.max(colMaxW, n.size[0]);
            });
            const colH = Math.max(curY - gapY, 20);
            maxBottom = Math.max(maxBottom, colH);

            const groupTitle = multi ? `W${wfIdx + 1} · ${cat.title}` : cat.title;
            const titleW = measureTextWidth(groupTitle, "20px Arial");
            const groupW = Math.max(colMaxW + pad * 2, Math.ceil(titleW + 64));

            relGroups.push({
                title: groupTitle, color: compColor,
                rx: colX - pad, ry: -pad - titleH,
                rw: groupW, rh: colH + pad * 2 + titleH
            });
            colX += groupW + gapX;
        });

        let moveX = 0, moveY = 0;
        const totalW = (colX - gapX) + pad, totalH = maxBottom + pad * 2 + titleH;
        for (let i = 0; i < 15; i++) {
            const test = { x: anchorX - pad + moveX, y: anchorY - pad - titleH + moveY, w: totalW, h: totalH };
            const hit = obstacles.find(o => rectHit(test, o));
            if (!hit) break;
            moveX += (hit.x + hit.w + 80) - test.x;
        }

        relNodes.forEach(({ node, rx, ry, darkTitle, nodeBg }) => {
            node.pos[0] = anchorX + rx + moveX;
            node.pos[1] = anchorY + ry + moveY;
            node.bgcolor = nodeBg; node.color = darkTitle; node.boxcolor = darkTitle;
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

        // 外层独立工作流生图框
        const framePad = 22, frameTitleH = 44;
        const frameTitle = multi ? `⚡ 工作流 W${wfIdx + 1} · 超级生图框` : `⚡ 工作流 · 超级生图框`;
        const frame = new LiteGraph.LGraphGroup(frameTitle);
        frame.pos = [anchorX - pad - framePad + moveX, anchorY - pad - titleH - framePad + moveY];
        frame.size = [totalW + framePad * 2, totalH + framePad * 2];
        frame.color = "#00ffcc";
        frame.font_size = 24;
        frame._moranAutoGroup = true;
        frame._moranWorkflowFrame = true;
        graph.add(frame);
        // 层级置底：组框命中按 _groups 逆序遍历（末尾先命中），外层生图框若留在末尾会截胡内部
        // 分组小框，导致内层点选不上、拉伸手柄不出现。移到数组最前，使小框在上层可被选中。
        graph._groups.splice(graph._groups.indexOf(frame), 1);
        graph._groups.unshift(frame);
    });

    markDirty();
    toast(`✅ 识别到 ${clusters.length} 套工作流并完成分组`);
}

export function initAutoGroup() {
    const b1 = document.getElementById("mr-auto-selected");
    const b2 = document.getElementById("mr-auto-all");
    if (b1) b1.onclick = () => runAutoGroup(true);
    if (b2) b2.onclick = () => runAutoGroup(false);
}