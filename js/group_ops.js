import {
    getGraph, isValidNode, inGroup, getSelectedNodes, getSelectedGroups, markDirty
} from "./utils.js";

export function initGroupOps(panel) {
    const createBtn = document.getElementById("mr-group-create");
    const compactBtn = document.getElementById("mr-group-compact");
    const muteBtn = document.getElementById("mr-group-mute");
    const bypassBtn = document.getElementById("mr-group-bypass");

    createBtn.onclick = () => {
        const nodes = getSelectedNodes(true);
        if (!nodes.length) return alert("请先用鼠标框选节点！");

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        nodes.forEach(n => {
            minX = Math.min(minX, n.pos[0]);
            minY = Math.min(minY, n.pos[1]);
            maxX = Math.max(maxX, n.pos[0] + n.size[0]);
            maxY = Math.max(maxY, n.pos[1] + n.size[1]);
        });

        const padding = 20, titleHeight = 40;
        const group = new LiteGraph.LGraphGroup("🌌 墨染组");
        group.pos = [minX - padding, minY - padding - titleHeight];
        group.size = [
            (maxX - minX) + padding * 2,
            (maxY - minY) + padding * 2 + titleHeight
        ];
        group.color = "#3f789e";

        const graph = getGraph();
        graph.add(group);
        app.canvas?.deselectAllNodes?.();
        markDirty();
    };

    compactBtn.onclick = () => {
        const graph = getGraph();
        const groups = getSelectedGroups();
        if (!groups.length) return alert("请先点击选中一个组框的标题！");

        groups.forEach(group => {
            const nodesInGroup = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, group));
            if (!nodesInGroup.length) return;

            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            nodesInGroup.forEach(n => {
                minX = Math.min(minX, n.pos[0]);
                minY = Math.min(minY, n.pos[1]);
                maxX = Math.max(maxX, n.pos[0] + n.size[0]);
                maxY = Math.max(maxY, n.pos[1] + n.size[1]);
            });

            const padding = 20, titleHeight = (group.font_size || 20) * 1.4;
            group.pos = [minX - padding, minY - padding - titleHeight];
            group.size = [
                (maxX - minX) + padding * 2,
                (maxY - minY) + padding * 2 + titleHeight
            ];
        });
        markDirty();
    };

    muteBtn.onclick = () => {
        const graph = getGraph();
        const groups = getSelectedGroups();
        if (!groups.length) return alert("请先点击选中一个组框的标题！");

        groups.forEach(group => {
            const nodesInGroup = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, group));
            if (!nodesInGroup.length) return;
            const allMuted = nodesInGroup.every(n => n.mode === 2);
            nodesInGroup.forEach(n => n.mode = allMuted ? 0 : 2);
        });
        markDirty();
    };

    bypassBtn.onclick = () => {
        const graph = getGraph();
        const groups = getSelectedGroups();
        if (!groups.length) return alert("请先点击选中一个组框的标题！");

        groups.forEach(group => {
            const nodesInGroup = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, group));
            if (!nodesInGroup.length) return;
            const allBypassed = nodesInGroup.every(n => n.mode === 4);
            nodesInGroup.forEach(n => n.mode = allBypassed ? 0 : 4);
        });
        markDirty();
    };

    panel.querySelectorAll("[data-fontsize]").forEach(btnEl => {
        btnEl.onclick = () => {
            const size = Number(btnEl.dataset.fontsize);
            const graph = getGraph();
            if (!graph || !graph._groups) return;

            let targets = getSelectedGroups();
            if (!targets.length) {
                const selectedNodes = getSelectedNodes(true);
                targets = graph._groups.filter(g => selectedNodes.some(n => inGroup(n, g)));
            }
            if (!targets.length) {
                if (!graph._groups.length) return;
                targets = graph._groups;
            }

            targets.forEach(g => {
                const oldTitleHeight = (g.font_size || 20) * 1.4;
                g.font_size = size;
                const newTitleHeight = size * 1.4;
                const delta = newTitleHeight - oldTitleHeight;
                if (delta !== 0) {
                    g.pos[1] -= delta;
                    g.size[1] += delta;
                }
            });

            markDirty();
        };
    });
}