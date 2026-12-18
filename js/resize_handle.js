import { getGraph, getSelectedGroups, getSelectedNodes, inGroup, markDirty } from "./utils.js";
import { triggerSuperGenerate } from "./super_generate.js";

export function initResizeHandles() {
    if (document.getElementById("moran-resize-handle")) return;

    const rh = document.createElement("div"); rh.id = "moran-resize-handle"; rh.className = "moran-resize-handle"; rh.innerHTML = "⤡";
    const lh = document.createElement("div"); lh.id = "moran-resize-handle-left"; lh.className = "moran-resize-handle left"; lh.innerHTML = "⤢";
    const sb = document.createElement("button"); sb.id = "moran-super-gen-btn"; sb.type = "button"; sb.innerHTML = "⚡ 超级生图";
    document.body.appendChild(rh); document.body.appendChild(lh); document.body.appendChild(sb);

    let active = null, currentSuper = null;

    const toClient = (cx, cy) => {
        const el = app.canvas?.canvas, ds = app.canvas?.ds;
        if (!el || !ds) return null;
        const rect = el.getBoundingClientRect();
        let out;
        if (typeof ds.convertOffsetToCanvas === "function") out = ds.convertOffsetToCanvas([cx, cy]);
        else { const s = ds.scale || 1, o = ds.offset || [0, 0]; out = [(cx + o[0]) * s, (cy + o[1]) * s]; }
        return [rect.left + out[0], rect.top + out[1]];
    };

    const getResizeTarget = () => {
        const gs = getSelectedGroups();
        if (!gs.length) return null;

        const activeG = gs[gs.length - 1];
        const graph = getGraph();
        if (!activeG || !graph?._groups?.includes(activeG)) return null;

        if (activeG._moranWorkflowFrame) return activeG;

        const cx = activeG.pos[0] + activeG.size[0] / 2;
        const cy = activeG.pos[1] + activeG.size[1] / 2;
        const parents = graph._groups.filter(g => g !== activeG && g.pos && g.size &&
            g.size[0] * g.size[1] > activeG.size[0] * activeG.size[1] &&
            cx >= g.pos[0] && cx <= g.pos[0] + g.size[0] &&
            cy >= g.pos[1] && cy <= g.pos[1] + g.size[1]
        ).sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1]);

        return parents.find(p => p._moranWorkflowFrame) || parents[0] || activeG;
    };

    const resolveSuperTarget = () => {
        const graph = getGraph();
        if (!graph?._groups) return null;
        const frames = graph._groups.filter(g => g._moranWorkflowFrame);
        if (!frames.length) return null;

        const gs = getSelectedGroups();
        for (let i = gs.length - 1; i >= 0; i--) {
            if (gs[i]._moranWorkflowFrame) return gs[i];
        }
        for (const g of gs) {
            const cx = g.pos[0] + g.size[0] / 2, cy = g.pos[1] + g.size[1] / 2;
            const hit = frames.find(f => cx >= f.pos[0] && cx <= f.pos[0] + f.size[0] && cy >= f.pos[1] && cy <= f.pos[1] + f.size[1]);
            if (hit) return hit;
        }
        const ns = getSelectedNodes(true);
        if (ns.length) {
            const hit = frames.find(f => ns.some(n => inGroup(n, f)));
            if (hit) return hit;
        }
        return null;
    };

    const loop = () => {
        const g = getResizeTarget();
        if (g) {
            const l = toClient(g.pos[0], g.pos[1] + g.size[1]), r = toClient(g.pos[0] + g.size[0], g.pos[1] + g.size[1]);
            if (l && r) {
                rh.style.display = "flex"; rh.style.left = (r[0] - 20) + "px"; rh.style.top = (r[1] - 20) + "px";
                lh.style.display = "flex"; lh.style.left = (l[0] - 14) + "px"; lh.style.top = (l[1] - 20) + "px";
            }
        } else { rh.style.display = "none"; lh.style.display = "none"; }

        const target = resolveSuperTarget();
        currentSuper = target;
        if (target) {
            const tr = toClient(target.pos[0] + target.size[0], target.pos[1]);
            if (tr) {
                sb.style.display = "inline-flex";
                const bw = sb.offsetWidth || 112, bh = sb.offsetHeight || 30;
                let left = tr[0] - bw - 4, top = tr[1] - bh - 8;
                if (top < 64) { top = tr[1] + 8; left = tr[0] - bw - 8; }
                sb.style.left = Math.max(8, left) + "px";
                sb.style.top = Math.max(64, top) + "px";
            }
        } else sb.style.display = "none";
        requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    const start = (e, handle, side) => {
        const g = getResizeTarget(); if (!g) return;
        e.preventDefault(); e.stopPropagation();
        active = { g, side, x: e.clientX, y: e.clientY, w: g.size[0], h: g.size[1], px: g.pos[0], s: app.canvas?.ds?.scale || 1 };
        handle.setPointerCapture?.(e.pointerId);
    };
    rh.onpointerdown = e => start(e, rh, "r");
    lh.onpointerdown = e => start(e, lh, "l");

    window.addEventListener("pointermove", e => {
        if (!active) return;
        const dx = (e.clientX - active.x) / active.s, dy = (e.clientY - active.y) / active.s;
        const g = active.g;
        if (active.side === "r") {
            g.size[0] = Math.max(140, active.w + dx);
            g.size[1] = Math.max(80, active.h + dy);
        } else {
            const nw = Math.max(140, active.w - dx);
            g.pos[0] = active.px + (active.w - nw);
            g.size[0] = nw;
            g.size[1] = Math.max(80, active.h + dy);
        }
        if (g._size) { g._size[0] = g.size[0]; g._size[1] = g.size[1]; }
        if (g._bounding) { g._bounding[0] = g.pos[0]; g._bounding[1] = g.pos[1]; g._bounding[2] = g.size[0]; g._bounding[3] = g.size[1]; }
        markDirty();
    }, true);

    window.addEventListener("pointerup", () => { active = null; }, true);
    window.addEventListener("pointercancel", () => { active = null; }, true);

    sb.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); });
    sb.addEventListener("click", async e => {
        e.preventDefault(); e.stopPropagation();
        if (currentSuper) await triggerSuperGenerate(currentSuper);
    });
}