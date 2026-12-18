import { COLOR_GROUPS } from "./config.js";
import { darkenHex, hexToRgba, getSelectedNodes, getSelectedGroups, markDirty } from "./utils.js";

export function initColors() {
    const area = document.getElementById("moran-color-area");
    const slider = document.getElementById("moran-alpha");
    const val = document.getElementById("moran-alpha-val");
    slider.oninput = () => { val.textContent = slider.value + "%"; };

    COLOR_GROUPS.forEach(group => {
        const gd = document.createElement("div");
        gd.className = "mr-color-group";
        gd.innerHTML = `<div class="mr-group-title">${group.name}</div>`;
        const sd = document.createElement("div");
        sd.className = "mr-color-swatches";
        group.colors.forEach(c => {
            const sw = document.createElement("div");
            sw.className = "mr-swatch";
            sw.style.background = c.color;
            sw.title = c.name;
            sw.addEventListener("pointerdown", e => {
                e.stopPropagation();
                window.__moranActiveColor = c.color;
                const alpha = Number(slider.value) / 100;
                const titleHex = darkenHex(c.color, 0.45);
                const bg = hexToRgba(c.color, alpha);
                getSelectedNodes(true).forEach(n => {
                    n.bgcolor = bg; n.color = titleHex; n.boxcolor = titleHex;
                    n.setDirtyCanvas?.(true, true);
                });
                getSelectedGroups().forEach(g => { g.color = c.color; });
                markDirty();
            });
            sd.appendChild(sw);
        });
        gd.appendChild(sd);
        area.appendChild(gd);
    });
}