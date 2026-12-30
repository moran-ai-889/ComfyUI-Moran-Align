import {
    getGraph, isValidNode, inGroup, getSelectedNodes, getSelectedGroups, markDirty, toast, measureTextWidth
} from "./utils.js";

function setBounds(g, x, y, w, h) {
    // 走带提交的 pos/size 视图 / 原生 setPos，避免直接写底层 _pos/_size 绕过布局提交
    if (typeof g.setPos === "function") g.setPos(x, y);
    else if (g.pos) { g.pos[0] = x; g.pos[1] = y; }
    if (g.size) { g.size[0] = w; g.size[1] = h; }
    if (g._bounding && typeof g._bounding[0] === "number") { g._bounding[0] = x; g._bounding[1] = y; g._bounding[2] = w; g._bounding[3] = h; }
}

function getTargetGroups() {
    let gs = getSelectedGroups();
    if (gs.length) return gs;

    const graph = getGraph();
    const ns = getSelectedNodes(true);
    if (ns.length && graph?._groups) {
        gs = graph._groups.filter(g => ns.some(n => inGroup(n, g)));
        if (gs.length) return gs;
    }
    return [];
}

export function initGroupOps(panel) {
    document.getElementById("mr-group-create").onclick = () => {
        const nodes = getSelectedNodes(true);
        if (!nodes.length) return alert("请先框选节点！");
        const x1 = Math.min(...nodes.map(n => n.pos[0])), y1 = Math.min(...nodes.map(n => n.pos[1]));
        const x2 = Math.max(...nodes.map(n => n.pos[0] + n.size[0])), y2 = Math.max(...nodes.map(n => n.pos[1] + n.size[1]));
        const g = new LiteGraph.LGraphGroup("🌌 墨染组");
        setBounds(g, x1 - 20, y1 - 60, x2 - x1 + 40, y2 - y1 + 80);
        g.color = "#3f789e";
        g.font_size = 20;
        getGraph().add(g);
        app.canvas?.deselectAllNodes?.();
        markDirty();
    };

    document.getElementById("mr-group-compact").onclick = () => {
        const gs = getTargetGroups();
        if (!gs.length) return alert("请先点选组框标题！");
        gs.forEach(g => {
            const ns = (getGraph()._nodes || []).filter(n => isValidNode(n) && inGroup(n, g));
            if (!ns.length) return;
            const x1 = Math.min(...ns.map(n => n.pos[0])), y1 = Math.min(...ns.map(n => n.pos[1]));
            const x2 = Math.max(...ns.map(n => n.pos[0] + n.size[0])), y2 = Math.max(...ns.map(n => n.pos[1] + n.size[1]));
            const th = (g.font_size || 20) * 1.4;
            setBounds(g, x1 - 20, y1 - 20 - th, x2 - x1 + 40, y2 - y1 + 40 + th);
        });
        markDirty();
    };

    document.getElementById("mr-group-mute").onclick = () => {
        const gs = getTargetGroups();
        if (!gs.length) return alert("请先点选组框标题！");
        gs.forEach(g => {
            const ns = (getGraph()._nodes || []).filter(n => isValidNode(n) && inGroup(n, g));
            const all = ns.every(n => n.mode === 2);
            ns.forEach(n => n.mode = all ? 0 : 2);
        });
        markDirty();
    };

    document.getElementById("mr-group-bypass").onclick = () => {
        const gs = getTargetGroups();
        if (!gs.length) return alert("请先点选组框标题！");
        gs.forEach(g => {
            const ns = (getGraph()._nodes || []).filter(n => isValidNode(n) && inGroup(n, g));
            const all = ns.every(n => n.mode === 4);
            ns.forEach(n => n.mode = all ? 0 : 4);
        });
        markDirty();
    };

    document.getElementById("mr-group-super").onclick = () => {
        const graph = getGraph();
        if (!graph?._groups) return;
        const gs = getTargetGroups();
        let target = gs.sort((a, b) => (b.size[0] * b.size[1]) - (a.size[0] * a.size[1]))[0];

        if (!target) {
            const ns = getSelectedNodes(true);
            if (!ns.length) return toast("请先选中组框或节点！");
            const x1 = Math.min(...ns.map(n => n.pos[0])), y1 = Math.min(...ns.map(n => n.pos[1]));
            const x2 = Math.max(...ns.map(n => n.pos[0] + n.size[0])), y2 = Math.max(...ns.map(n => n.pos[1] + n.size[1]));
            target = new LiteGraph.LGraphGroup("⚡ 独立工作流 · 超级生图框");
            setBounds(target, x1 - 22, y1 - 66, x2 - x1 + 44, y2 - y1 + 88);
            target.font_size = 24;
            graph.add(target);
            // 外层生图框置底，避免逆序命中截胡内部分组小框
            graph._groups.splice(graph._groups.indexOf(target), 1);
            graph._groups.unshift(target);
        } else {
            const cx = target.pos[0] + target.size[0] / 2;
            const cy = target.pos[1] + target.size[1] / 2;
            const parents = graph._groups.filter(g => g !== target && g.pos && g.size &&
                g.size[0] * g.size[1] > target.size[0] * target.size[1] &&
                cx >= g.pos[0] && cx <= g.pos[0] + g.size[0] &&
                cy >= g.pos[1] && cy <= g.pos[1] + g.size[1]
            ).sort((a, b) => b.size[0] * b.size[1] - a.size[0] * a.size[1]);
            if (parents.length) target = parents[0];
        }

        graph._groups.forEach(g => {
            if (g !== target && g._moranWorkflowFrame) g._moranWorkflowFrame = false;
        });

        target._moranWorkflowFrame = true;
        target.color = "#00ffcc";
        const base = (target.title || "工作流")
            .replace(/^⚡\s*/, "")
            .replace(/\s*·\s*超级生图框$/, "");
        target.title = `⚡ ${base} · 超级生图框`;
        target.font_size = target.font_size || 24;

        const fs = target.font_size;
        const needW = Math.ceil(measureTextWidth(target.title, `${fs}px Arial`) + 40);
        if (target.size[0] < needW) {
            setBounds(target, target.pos[0], target.pos[1], needW, target.size[1]);
        }

        graph.change?.();
        markDirty();
        toast("⚡ 已设为独立超级生图框，记得保存工作流");
    };

    panel.querySelectorAll("[data-fontsize]").forEach(b => b.onclick = () => {
        const size = Number(b.dataset.fontsize);
        const graph = getGraph();
        if (!graph?._groups) return;

        const gs = getTargetGroups();
        if (!gs.length) return toast("请先点选组框标题，不会改全图");

        gs.forEach(g => {
            const oldH = (g.font_size || 20) * 1.4;
            g.font_size = size;
            const d = size * 1.4 - oldH;
            setBounds(g, g.pos[0], g.pos[1] - d, g.size[0], g.size[1] + d);
        });
        graph.change?.();
        markDirty();
    });
}