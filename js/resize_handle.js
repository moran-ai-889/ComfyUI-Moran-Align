import { getGraph, getSelectedGroups, getSelectedNodes, inGroup, markDirty } from "./utils.js";
import { triggerSuperGenerate, getActiveRenderState, formatRenderDuration } from "./super_generate.js";

function isFrame(g) {
    return !!(g && (
        g._moranWorkflowFrame ||
        g.color === "#00ffcc" ||
        /超级生图框|独立工作流/.test(g.title || "")
    ));
}

function ensureRenderOverlayStyle() {
    if (document.getElementById("moran-render-overlay-style")) return;
    const style = document.createElement("style");
    style.id = "moran-render-overlay-style";
    style.textContent = `
        .moran-render-overlay {
            position: fixed;
            display: none;
            pointer-events: none;
            box-sizing: border-box;
            z-index: 900;
            border: 2px solid rgba(0, 255, 204, 0.85);
            border-radius: 6px;
            box-shadow: 0 0 12px rgba(0, 255, 204, 0.55), inset 0 0 12px rgba(0, 255, 204, 0.18);
            animation: moran-render-pulse 1.2s ease-in-out infinite;
        }
        .moran-render-overlay[data-status="success"] {
            border-color: #4ade80;
            box-shadow: 0 0 14px rgba(74, 222, 128, 0.7), inset 0 0 10px rgba(74, 222, 128, 0.15);
            animation: none;
        }
        .moran-render-overlay[data-status="error"] {
            border-color: #ff5c5c;
            box-shadow: 0 0 14px rgba(255, 92, 92, 0.7), inset 0 0 10px rgba(255, 92, 92, 0.15);
            animation: none;
        }
        .moran-render-overlay[data-status="interrupted"] {
            border-color: #fbbf24;
            box-shadow: 0 0 12px rgba(251, 191, 36, 0.65);
            animation: none;
        }
        .moran-render-progress {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            height: 4px;
            background: rgba(0, 255, 204, 0.14);
            overflow: hidden;
            border-radius: 6px 6px 0 0;
        }
        .moran-render-progress-bar {
            width: 0%;
            height: 100%;
            background: linear-gradient(90deg, #00ffcc, #7ef9ff);
            box-shadow: 0 0 8px rgba(0, 255, 204, 0.9);
            transition: width 0.25s ease;
        }
        .moran-render-overlay[data-status="success"] .moran-render-progress-bar {
            background: linear-gradient(90deg, #4ade80, #a7f3d0);
            box-shadow: 0 0 8px rgba(74, 222, 128, 0.9);
        }
        .moran-render-overlay[data-status="error"] .moran-render-progress-bar {
            background: linear-gradient(90deg, #ff5c5c, #fca5a5);
            box-shadow: 0 0 8px rgba(255, 92, 92, 0.9);
        }
        .moran-render-badge {
            position: absolute;
            left: 50%;
            transform: translateX(-50%);
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(0, 30, 28, 0.92);
            border: 1px solid rgba(0, 255, 204, 0.6);
            color: #b9fff4;
            font-size: 12px;
            line-height: 1.4;
            white-space: nowrap;
            box-shadow: 0 0 10px rgba(0, 255, 204, 0.35);
            backdrop-filter: blur(4px);
        }
        .moran-render-overlay[data-status="success"] .moran-render-badge {
            border-color: rgba(74, 222, 128, 0.7);
            color: #d1fae5;
        }
        .moran-render-overlay[data-status="error"] .moran-render-badge {
            border-color: rgba(255, 92, 92, 0.75);
            color: #fee2e2;
        }
        .moran-render-overlay[data-status="interrupted"] .moran-render-badge {
            border-color: rgba(251, 191, 36, 0.7);
            color: #fef3c7;
        }
        @keyframes moran-render-pulse {
            0%, 100% {
                box-shadow: 0 0 8px rgba(0, 255, 204, 0.45), inset 0 0 8px rgba(0, 255, 204, 0.12);
            }
            50% {
                box-shadow: 0 0 18px rgba(0, 255, 204, 0.85), inset 0 0 14px rgba(0, 255, 204, 0.25);
            }
        }
    `;
    document.head.appendChild(style);
}

export function initResizeHandles() {
    if (document.getElementById("moran-resize-handle")) return;

    ensureRenderOverlayStyle();

    const rh = document.createElement("div");
    rh.id = "moran-resize-handle";
    rh.className = "moran-resize-handle";
    rh.innerHTML = "⤡";
    rh.title = "按住拖动，直接拉伸组框大小";

    const lh = document.createElement("div");
    lh.id = "moran-resize-handle-left";
    lh.className = "moran-resize-handle left";
    lh.innerHTML = "⤢";
    lh.title = "按住拖动，从左下角拉伸组框大小";

    const sb = document.createElement("button");
    sb.id = "moran-super-gen-btn";
    sb.type = "button";
    sb.innerHTML = "⚡ 超级生图";
    sb.title = "仅生图当前工作流框，自动临时跳过其他框";

    document.body.appendChild(rh);
    document.body.appendChild(lh);
    document.body.appendChild(sb);

    const overlay = document.createElement("div");
    overlay.id = "moran-render-overlay";
    overlay.className = "moran-render-overlay";
    overlay.innerHTML = `
        <div class="moran-render-progress"><div class="moran-render-progress-bar"></div></div>
        <div class="moran-render-badge"></div>
    `;
    document.body.appendChild(overlay);

    const progressBar = overlay.querySelector(".moran-render-progress-bar");
    const badge = overlay.querySelector(".moran-render-badge");

    let active = null;
    let currentSuper = null;
    let lastOverlayTextTime = 0;
    let lastOverlayText = "";
    let lastPct = -1;

    const toClient = (cx, cy) => {
        const el = app.canvas?.canvas;
        const ds = app.canvas?.ds;
        if (!el || !ds) return null;
        const rect = el.getBoundingClientRect();
        let out;
        if (typeof ds.convertOffsetToCanvas === "function") {
            out = ds.convertOffsetToCanvas([cx, cy]);
        } else {
            const s = ds.scale || 1;
            const o = ds.offset || [0, 0];
            out = [(cx + o[0]) * s, (cy + o[1]) * s];
        }
        return [rect.left + out[0], rect.top + out[1]];
    };

    // 当前选中的工作流外框：必须由单击选中触发，空白处返回 null
    const getSelectedFrame = () => {
        const graph = getGraph();
        if (!graph || !Array.isArray(graph._groups)) return null;

        // 1. 直接选中了工作流外框
        const gs = getSelectedGroups();
        for (let i = gs.length - 1; i >= 0; i--) {
            if (isFrame(gs[i])) return gs[i];
        }

        // 2. 选中的是内部子组：找包住它的外框
        for (let i = gs.length - 1; i >= 0; i--) {
            const g = gs[i];
            if (!g.pos || !g.size) continue;
            const cx = g.pos[0] + g.size[0] / 2;
            const cy = g.pos[1] + g.size[1] / 2;
            const hit = graph._groups.find(f =>
                f !== g && isFrame(f) && f.pos && f.size &&
                cx >= f.pos[0] && cx <= f.pos[0] + f.size[0] &&
                cy >= f.pos[1] && cy <= f.pos[1] + f.size[1]
            );
            if (hit) return hit;
        }

        // 3. 选中了节点：找包住节点的外框
        const ns = getSelectedNodes(true);
        if (ns.length > 0) {
            const hit = graph._groups.find(f => isFrame(f) && ns.some(n => inGroup(n, f)));
            if (hit) return hit;
        }

        return null;
    };

    // 拉伸目标：选中组/外框时返回，单击空白返回 null
    const getResizeTarget = () => {
        const gs = getSelectedGroups();
        if (!gs.length) return null;

        const graph = getGraph();
        const activeG = gs[gs.length - 1];
        if (!activeG || !graph?._groups?.includes(activeG)) return null;

        if (isFrame(activeG)) return activeG;

        const cx = activeG.pos[0] + activeG.size[0] / 2;
        const cy = activeG.pos[1] + activeG.size[1] / 2;
        const parents = graph._groups
            .filter(g => g !== activeG && g.pos && g.size &&
                g.size[0] * g.size[1] > activeG.size[0] * activeG.size[1] &&
                cx >= g.pos[0] && cx <= g.pos[0] + g.size[0] &&
                cy >= g.pos[1] && cy <= g.pos[1] + g.size[1])
            .sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1]);

        return parents.find(p => isFrame(p)) || parents[0] || activeG;
    };

    const loop = () => {
        // 左右拉伸手柄：仅选中组框时显示
        const g = getResizeTarget();
        if (g) {
            const l = toClient(g.pos[0], g.pos[1] + g.size[1]);
            const r = toClient(g.pos[0] + g.size[0], g.pos[1] + g.size[1]);
            if (l && r) {
                rh.style.display = "flex";
                rh.style.left = (r[0] - 20) + "px";
                rh.style.top = (r[1] - 20) + "px";
                lh.style.display = "flex";
                lh.style.left = (l[0] - 14) + "px";
                lh.style.top = (l[1] - 20) + "px";
            }
        } else {
            rh.style.display = "none";
            lh.style.display = "none";
        }

        // 超级生图按钮：仅单击选中工作流框（或框内元素）时显示一个
        const frame = getSelectedFrame();
        currentSuper = frame;
        const rs = getActiveRenderState();

        // 按钮文案由旁路状态驱动，不改触发生图逻辑
        if (frame) {
            let btnText = "⚡ 超级生图";
            let isRunning = false;
            if (rs && rs.frame === frame) {
                if (rs.status === "submitting") {
                    btnText = "⏳ 提交中…";
                    isRunning = true;
                } else if (rs.status === "running") {
                    btnText = "⏳ 渲染中…";
                    isRunning = true;
                } else if (rs.status === "success") {
                    btnText = "✅ 完成";
                } else if (rs.status === "error") {
                    btnText = "❌ 失败";
                } else if (rs.status === "interrupted") {
                    btnText = "⏹ 已中断";
                }
            }
            if (sb.dataset.moranText !== btnText) {
                sb.dataset.moranText = btnText;
                sb.innerHTML = btnText;
            }
            sb.classList.toggle("running", isRunning);
        } else {
            if (sb.dataset.moranText !== "⚡ 超级生图") {
                sb.dataset.moranText = "⚡ 超级生图";
                sb.innerHTML = "⚡ 超级生图";
            }
            sb.classList.remove("running");
        }

        if (!frame || !frame.pos || !frame.size) {
            sb.style.display = "none";
        } else {
            const tr = toClient(frame.pos[0] + frame.size[0], frame.pos[1]);
            if (!tr) {
                sb.style.display = "none";
            } else {
                sb.style.display = "inline-flex";
                const bw = sb.offsetWidth || 112;
                const bh = sb.offsetHeight || 30;
                let left = tr[0] - bw - 6;
                let top = tr[1] - bh - 8;
                if (top < 64) {
                    top = tr[1] + 8;
                    left = tr[0] - bw - 8;
                }
                sb.style.left = Math.max(8, left) + "px";
                sb.style.top = Math.max(64, top) + "px";
            }
        }

        // 外框边缘状态叠加层
        if (rs && rs.frame && rs.frame.pos && rs.frame.size) {
            const f = rs.frame;
            const fpos = f._pos || f.pos;
            const fsz = f._size || f.size;
            const tl = toClient(fpos[0], fpos[1]);
            const br = toClient(fpos[0] + fsz[0], fpos[1] + fsz[1]);

            if (tl && br) {
                overlay.style.display = "block";
                const left = tl[0];
                const top = tl[1];
                const width = Math.max(1, br[0] - tl[0]);
                const height = Math.max(1, br[1] - tl[1]);

                overlay.style.left = left + "px";
                overlay.style.top = top + "px";
                overlay.style.width = width + "px";
                overlay.style.height = height + "px";

                if (overlay.dataset.status !== rs.status) {
                    overlay.dataset.status = rs.status;
                }

                // 进度条
                let pct = 0;
                if (rs.status === "success") {
                    pct = 100;
                } else if (rs.total > 0) {
                    pct = Math.min(100, Math.round(((rs.completed?.size || 0) / rs.total) * 100));
                }
                if (pct !== lastPct) {
                    lastPct = pct;
                    progressBar.style.width = pct + "%";
                }

                // badge 防出屏：优先外框下方，其次上方，最后框内底部
                if (br[1] + 36 < window.innerHeight) {
                    badge.style.bottom = "-28px";
                    badge.style.top = "auto";
                } else if (tl[1] > 36) {
                    badge.style.top = "-28px";
                    badge.style.bottom = "auto";
                } else {
                    badge.style.top = "auto";
                    badge.style.bottom = "6px";
                }

                // 文本 100ms 节流更新
                const now = (typeof performance !== "undefined" && performance.now)
                    ? performance.now()
                    : Date.now();
                if (now - lastOverlayTextTime > 100) {
                    lastOverlayTextTime = now;
                    let text = "";
                    if (rs.status === "submitting") {
                        text = "⏳ 提交中…";
                    } else if (rs.status === "running") {
                        const done = rs.completed?.size || 0;
                        const total = rs.total || 0;
                        const step = rs.currentStep && rs.currentStep.max
                            ? ` · ${rs.currentStep.value}/${rs.currentStep.max}`
                            : "";
                        text = `⏳ 渲染中 ${done}/${total}${step} · ${formatRenderDuration(rs)}`;
                    } else if (rs.status === "success") {
                        text = `✅ 完成 · ${rs.message || formatRenderDuration(rs)}`;
                    } else if (rs.status === "error") {
                        text = `❌ 失败 · ${rs.message || formatRenderDuration(rs)}`;
                    } else if (rs.status === "interrupted") {
                        text = `⏹ 已中断 · ${rs.message || formatRenderDuration(rs)}`;
                    }

                    if (lastOverlayText !== text) {
                        lastOverlayText = text;
                        badge.textContent = text;
                    }

                    overlay.title = (rs.status === "error" && rs.error?.message)
                        ? rs.error.message
                        : "";
                }
            }
        } else {
            if (overlay.style.display !== "none") overlay.style.display = "none";
            lastPct = -1;
            lastOverlayText = "";
            overlay.title = "";
        }

        requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    const start = (e, handle, side) => {
        const g = getResizeTarget();
        if (!g) return;
        e.preventDefault();
        e.stopPropagation();

        active = {
            g,
            side,
            x: e.clientX,
            y: e.clientY,
            w: g.size[0],
            h: g.size[1],
            px: g.pos[0],
            s: app.canvas?.ds?.scale || 1
        };
        handle.setPointerCapture?.(e.pointerId);
    };

    rh.onpointerdown = e => start(e, rh, "r");
    lh.onpointerdown = e => start(e, lh, "l");

    window.addEventListener("pointermove", e => {
        if (!active) return;
        const dx = (e.clientX - active.x) / active.s;
        const dy = (e.clientY - active.y) / active.s;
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

        if (g._size) {
            g._size[0] = g.size[0];
            g._size[1] = g.size[1];
        }
        if (g._bounding) {
            g._bounding[0] = g.pos[0];
            g._bounding[1] = g.pos[1];
            g._bounding[2] = g.size[0];
            g._bounding[3] = g.size[1];
        }

        markDirty();
    }, true);

    window.addEventListener("pointerup", () => { active = null; }, true);
    window.addEventListener("pointercancel", () => { active = null; }, true);

    sb.addEventListener("pointerdown", e => {
        e.preventDefault();
        e.stopPropagation();
    });

    sb.addEventListener("click", async e => {
        e.preventDefault();
        e.stopPropagation();
        if (!currentSuper) return;
        await triggerSuperGenerate(currentSuper);
    });
}