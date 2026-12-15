import { COLOR_GROUPS } from "./config.js";
import { darkenHex, hexToRgba, getSelectedNodes, getSelectedGroups, getGraph, markDirty } from "./utils.js";

export function initColors(panel) {
    const colorArea = document.getElementById("moran-color-area");
    const alphaSlider = document.getElementById("moran-alpha");
    const alphaVal = document.getElementById("moran-alpha-val");

    alphaSlider.oninput = () => { alphaVal.textContent = alphaSlider.value + "%"; };

    COLOR_GROUPS.forEach(group => {
        const groupDiv = document.createElement("div");
        groupDiv.className = "mr-color-group";
        groupDiv.innerHTML = `<div class="mr-group-title">${group.name}</div>`;
        const swatchesDiv = document.createElement("div");
        swatchesDiv.className = "mr-color-swatches";

        group.colors.forEach(c => {
            const swatch = document.createElement("div");
            swatch.className = "mr-swatch";
            swatch.style.background = c.color;
            swatch.title = c.name;

            swatch.addEventListener("pointerdown", (e) => {
                e.stopPropagation();
                // 记录当前主色，供自动分组联动
                window.__moranActiveColor = c.color;
                window.__moranActiveColorName = c.name;

                const titleHex = darkenHex(c.color, 0.45);
                const alpha = alphaSlider.value / 100;
                const finalBg = hexToRgba(c.color, alpha);

                const nodes = getSelectedNodes(true);
                const groups = getSelectedGroups();
                const graph = getGraph();
                const canvasGroups = [];
                if (app.canvas?.selectedItems) {
                    app.canvas.selectedItems.forEach(item => {
                        if (item && item.pos && item.size && !item.type) canvasGroups.push(item);
                    });
                }

                nodes.forEach(n => {
                    n.bgcolor = finalBg;
                    n.color = titleHex;
                    n.boxcolor = titleHex;
                    n.setDirtyCanvas?.(true, true);
                });

                const allGroups = new Set([...groups, ...canvasGroups]);
                allGroups.forEach(g => { g.color = finalBg; });

                if (graph) markDirty();
            });

            swatchesDiv.appendChild(swatch);
        });
        groupDiv.appendChild(swatchesDiv);
        colorArea.appendChild(groupDiv);
    });
}