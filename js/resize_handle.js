import { getGraph, getSelectedGroups, markDirty } from "./utils.js";

export function initResizeHandles() {
    if (document.getElementById("moran-resize-handle")) return;

    const rightHandle = document.createElement("div");
    rightHandle.id = "moran-resize-handle";
    rightHandle.className = "moran-resize-handle";
    rightHandle.innerHTML = "⤡";
    rightHandle.title = "按住拖动，直接拉伸组框大小";

    const leftHandle = document.createElement("div");
    leftHandle.id = "moran-resize-handle-left";
    leftHandle.className = "moran-resize-handle left";
    leftHandle.innerHTML = "⤢";
    leftHandle.title = "按住拖动，从左下角拉伸组框大小";

    document.body.appendChild(rightHandle);
    document.body.appendChild(leftHandle);

    let active = null;

    const getActiveGroup = () => {
        const sel = getSelectedGroups();
        if (sel.length > 0) return sel[sel.length - 1];
        return null;
    };

    // 正确的画布坐标 → 屏幕坐标
    const canvasToClient = (cx, cy) => {
        const canvasEl = app.canvas?.canvas;
        const ds = app.canvas?.ds;
        if (!canvasEl || !ds) return null;
        const rect = canvasEl.getBoundingClientRect();

        let out;
        if (typeof ds.convertOffsetToCanvas === "function") {
            out = ds.convertOffsetToCanvas([cx, cy]);
        } else {
            const scale = ds.scale || 1;
            const offset = ds.offset || [0, 0];
            out = [(cx + offset[0]) * scale, (cy + offset[1]) * scale];
        }
        return [rect.left + out[0], rect.top + out[1]];
    };

    const updateHandles = () => {
        const g = getActiveGroup();
        if (!g || !g.pos || !g.size) {
            rightHandle.style.display = "none";
            leftHandle.style.display = "none";
            return;
        }

        const l = canvasToClient(g.pos[0], g.pos[1] + g.size[1]);
        const r = canvasToClient(g.pos[0] + g.size[0], g.pos[1] + g.size[1]);
        if (!l || !r) return;

        rightHandle.style.display = "flex";
        rightHandle.style.left = (r[0] - 20) + "px";
        rightHandle.style.top = (r[1] - 20) + "px";

        leftHandle.style.display = "flex";
        leftHandle.style.left = (l[0] - 14) + "px";
        leftHandle.style.top = (l[1] - 20) + "px";
    };

    const startResize = (e, handle, side) => {
        const g = getActiveGroup();
        if (!g) return;
        e.preventDefault();
        e.stopPropagation();

        const ds = app.canvas?.ds;
        active = {
            group: g,
            side,
            startX: e.clientX,
            startY: e.clientY,
            startW: g.size[0],
            startH: g.size[1],
            startPosX: g.pos[0],
            scale: ds?.scale || 1
        };
        handle.classList.add("active");
        handle.setPointerCapture?.(e.pointerId);
        if (app.canvas) {
            app.canvas.dragging_canvas = false;
            app.canvas.isDragging = false;
        }
    };

    const onMove = (e) => {
        if (!active) return;
        e.preventDefault();

        const dx = (e.clientX - active.startX) / active.scale;
        const dy = (e.clientY - active.startY) / active.scale;
        const g = active.group;
        const minW = 140, minH = 80;

        if (active.side === "right") {
            g.size[0] = Math.max(minW, active.startW + dx);
            g.size[1] = Math.max(minH, active.startH + dy);
        } else {
            const newW = Math.max(minW, active.startW - dx);
            const actualDx = active.startW - newW;
            g.pos[0] = active.startPosX + actualDx;
            g.size[0] = newW;
            g.size[1] = Math.max(minH, active.startH + dy);
        }

        if (g._size) {
            g._size[0] = g.size[0];
            g._size[1] = g.size[1];
        }

        markDirty();
        updateHandles();
    };

    const onUp = (e) => {
        if (!active) return;
        const handle = active.side === "right" ? rightHandle : leftHandle;
        try { handle.releasePointerCapture?.(e.pointerId); } catch (_) {}
        handle.classList.remove("active");
        active = null;
        updateHandles();
    };

    rightHandle.addEventListener("pointerdown", (e) => startResize(e, rightHandle, "right"));
    leftHandle.addEventListener("pointerdown", (e) => startResize(e, leftHandle, "left"));
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);

    const loop = () => {
        updateHandles();
        requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
}