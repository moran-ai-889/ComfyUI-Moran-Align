import { getGraph, getSelectedGroups, getSelectedNodes, markDirty, isValidNode, inGroup, toast } from "./utils.js";

const STORAGE_KEY = "moran_snap_settings_v5";
const DEFAULT_SETTINGS = {
    snapGrid: true,
    gridSize: 20,
    snapAlign: true,
    showSpacing: true,
    showNodeBadges: true,
    forceRightAngle: false,
    threshold: 6,
};

let settings = { ...DEFAULT_SETTINGS };
let activeGuides = { v: [], h: [], spacing: [] };
let dragDown = null;
let dragSession = null;
let autoHideBound = false;
let controlsBound = false;
let lastCanvasEl = null;
let rightAngleBtnRef = null;

function loadSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
            || localStorage.getItem("moran_snap_settings_v4")
            || localStorage.getItem("moran_snap_settings_v3")
            || localStorage.getItem("moran_snap_settings_v2")
            || localStorage.getItem("moran_snap_settings_v1");
        if (raw) {
            const obj = JSON.parse(raw);
            settings = {
                ...DEFAULT_SETTINGS,
                ...obj,
                gridSize: Math.max(4, Number(obj.gridSize) || DEFAULT_SETTINGS.gridSize),
                showNodeBadges: obj.showNodeBadges !== false,
                forceRightAngle: !!obj.forceRightAngle,
            };
        }
    } catch (_) {}
}

function saveSettings() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {}
}

function getPos(item) {
    return item?._pos || item?.pos || null;
}

function getSize(item) {
    return item?._size || item?.size || null;
}

function getSelectedNodesSafe() {
    try {
        const list = getSelectedNodes?.(true) || getSelectedNodes?.() || [];
        if (Array.isArray(list) && list.length) return list.filter(n => n && isValidNode(n));
    } catch (_) {}
    const sel = app?.canvas?.selected_nodes;
    if (sel && typeof sel === "object") {
        return Object.values(sel).filter(n => n && isValidNode(n));
    }
    return [];
}

function getSelectedGroupsSafe() {
    try {
        const list = getSelectedGroups?.() || [];
        return Array.isArray(list) ? list.filter(Boolean) : [];
    } catch (_) {
        return [];
    }
}

function getRect(item) {
    const p = getPos(item);
    const s = getSize(item);
    if (!p || !s) return null;
    const x = Number(p[0]), y = Number(p[1]);
    const w = Number(s[0]), h = Number(s[1]);
    if (![x, y, w, h].every(Number.isFinite)) return null;
    return { x, y, w, h, x2: x + w, y2: y + h };
}

function unionRects(rects) {
    const valid = rects.filter(Boolean);
    if (!valid.length) return null;
    const x = Math.min(...valid.map(r => r.x));
    const y = Math.min(...valid.map(r => r.y));
    const x2 = Math.max(...valid.map(r => r.x2));
    const y2 = Math.max(...valid.map(r => r.y2));
    return { x, y, w: x2 - x, h: y2 - y, x2, y2 };
}

function anchorsX(r) {
    return [
        { v: r.x, tag: "left" },
        { v: r.x + r.w / 2, tag: "center" },
        { v: r.x2, tag: "right" },
    ];
}

function anchorsY(r) {
    return [
        { v: r.y, tag: "top" },
        { v: r.y + r.h / 2, tag: "middle" },
        { v: r.y2, tag: "bottom" },
    ];
}

function toGraphPoint(clientX, clientY) {
    const el = app?.canvas?.canvas;
    const ds = app?.canvas?.ds;
    if (!el || !ds) return null;
    const rect = el.getBoundingClientRect();
    const ox = clientX - rect.left;
    const oy = clientY - rect.top;
    if (typeof ds.convertCanvasToOffset === "function") {
        const pt = ds.convertCanvasToOffset([ox, oy]);
        if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) return pt;
    }
    const s = ds.scale || 1;
    const o = ds.offset || [0, 0];
    return [ox / s - o[0], oy / s - o[1]];
}

// ===== 面板查找与关闭 =====
function findPanel() {
    const direct = document.querySelector("#moran-panel, #moran-floating-panel, .moran-panel, .moran-floating-panel");
    if (direct) return direct;

    const all = Array.from(document.querySelectorAll("div")).filter(el => {
        if (!el || el === document.body || el.id === "app" || el.id === "graph-container") return false;
        if (el.querySelector("canvas")) return false;
        return true;
    });

    const candidates = all.filter(el => {
        const txt = el.textContent || "";
        return txt.includes("预设颜色") && txt.includes("对齐排版") && txt.includes("组框控制");
    });

    for (let i = candidates.length - 1; i >= 0; i--) {
        const el = candidates[i];
        if (findCloseButton(el)) return el;
    }
    return candidates[candidates.length - 1] || null;
}

function isVisible(el) {
    if (!el) return false;
    const cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
}

function findCloseButton(panel) {
    if (!panel) return null;
    const btns = Array.from(panel.querySelectorAll("button, [role='button']"));
    return btns.find(b => {
        if (!b || b.id === "moran-floating-btn") return false;
        const t = (b.textContent || "").trim();
        const title = (b.title || "") + " " + (b.getAttribute("aria-label") || "");
        return /[×✕✖]/.test(t) || /关闭|close/i.test(title) || b.classList.contains("close");
    }) || null;
}

function closePanel() {
    const panel = findPanel();
    if (!panel || !isVisible(panel)) return;
    const ball = document.getElementById("moran-floating-btn");
    if (ball) {
        ball.click();
        return;
    }
    const btn = findCloseButton(panel);
    if (btn) btn.click();
}

function initPanelAutoHide() {
    if (autoHideBound) return;
    autoHideBound = true;

    const bindCanvas = () => {
        const el = app?.canvas?.canvas;
        if (!el || el === lastCanvasEl) return;
        lastCanvasEl = el;
        el.addEventListener("pointerdown", onCanvasPointerDown, true);
    };

    bindCanvas();
    setInterval(bindCanvas, 1500);

    window.addEventListener("keydown", e => {
        if (e.key === "Escape") closePanel();
    });
}

// 面板设置里「单击桌面空白处自动收起」的开关（默认开启）
function closeOnCanvasEnabled() {
    try {
        const v = localStorage.getItem("moran_align_close_on_canvas");
        return v === null ? true : v !== "0";
    } catch (e) {
        return true;
    }
}

function onCanvasPointerDown(e) {
    if (e.button !== 0) return;
    if (!closeOnCanvasEnabled()) return;
    const panel = findPanel();
    if (!panel || !isVisible(panel)) return;

    const pt = toGraphPoint(e.clientX, e.clientY);
    if (!pt) return;
    const [gx, gy] = pt;
    const graph = app?.canvas?.graph || getGraph();

    const hitNode = (graph?._nodes || []).some(n => {
        if (!isValidNode(n)) return false;
        const r = getRect(n);
        return r && gx >= r.x && gx <= r.x2 && gy >= r.y && gy <= r.y2;
    });
    if (hitNode) return;

    const hitGroupTitle = (graph?._groups || []).some(g => {
        const r = getRect(g);
        if (!r) return false;
        const th = (Number(g.font_size) || 20) * 1.4;
        return gx >= r.x && gx <= r.x2 && gy >= r.y && gy <= r.y + th;
    });
    if (hitGroupTitle) return;

    closePanel();
}

// ===== 吸附与局部辅助线 =====
function getOtherTargets(graph, excludeSet) {
    const targets = [];
    for (const n of (graph?._nodes || [])) {
        if (!isValidNode(n) || excludeSet.has(n)) continue;
        const r = getRect(n);
        if (r) targets.push(r);
    }
    return targets;
}

function snapRectToGuides(activeRect, targets, threshold) {
    let corrX = 0, corrY = 0;
    let bestX = Infinity, bestY = Infinity;
    const aXs = anchorsX(activeRect);
    const aYs = anchorsY(activeRect);

    for (const t of targets) {
        const tXs = anchorsX(t);
        const tYs = anchorsY(t);
        for (const a of aXs) {
            for (const b of tXs) {
                const d = b.v - a.v;
                if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(bestX)) bestX = d;
            }
        }
        for (const a of aYs) {
            for (const b of tYs) {
                const d = b.v - a.v;
                if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(bestY)) bestY = d;
            }
        }
    }

    if (Number.isFinite(bestX)) corrX = bestX;
    if (Number.isFinite(bestY)) corrY = bestY;
    return { corrX, corrY };
}

function buildGuides(activeRect, targets, scale) {
    const guides = { v: [], h: [], spacing: [] };
    const eps = 1.5 / (scale || 1);
    const pad = 10 / (scale || 1);

    for (const a of anchorsX(activeRect)) {
        const matched = targets.filter(t => anchorsX(t).some(b => Math.abs(b.v - a.v) <= eps));
        if (!matched.length) continue;
        const ys = [activeRect.y, activeRect.y2, ...matched.map(t => t.y), ...matched.map(t => t.y2)];
        guides.v.push({ x: a.v, y1: Math.min(...ys) - pad, y2: Math.max(...ys) + pad });
    }

    for (const a of anchorsY(activeRect)) {
        const matched = targets.filter(t => anchorsY(t).some(b => Math.abs(b.v - a.v) <= eps));
        if (!matched.length) continue;
        const xs = [activeRect.x, activeRect.x2, ...matched.map(t => t.x), ...matched.map(t => t.x2)];
        guides.h.push({ y: a.v, x1: Math.min(...xs) - pad, x2: Math.max(...xs) + pad });
    }

    if (settings.showSpacing) {
        const rowTol = 40 / (scale || 1);
        const lefts = [], rights = [], tops = [], bottoms = [];
        for (const t of targets) {
            const overlapY = Math.min(activeRect.y2, t.y2) - Math.max(activeRect.y, t.y) > -rowTol;
            if (overlapY) {
                if (t.x2 <= activeRect.x + eps) lefts.push(t);
                if (t.x >= activeRect.x2 - eps) rights.push(t);
            }
            const overlapX = Math.min(activeRect.x2, t.x2) - Math.max(activeRect.x, t.x) > -rowTol;
            if (overlapX) {
                if (t.y2 <= activeRect.y + eps) tops.push(t);
                if (t.y >= activeRect.y2 - eps) bottoms.push(t);
            }
        }

        const pushH = (a, b) => {
            const gap = b.x - a.x2;
            if (gap < 0 || gap > 420 / (scale || 1)) return null;
            const item = { type: "h", x1: a.x2, x2: b.x, y: (Math.max(a.y, b.y) + Math.min(a.y2, b.y2)) / 2, gap };
            guides.spacing.push(item);
            return item;
        };
        const pushV = (a, b) => {
            const gap = b.y - a.y2;
            if (gap < 0 || gap > 420 / (scale || 1)) return null;
            const item = { type: "v", y1: a.y2, y2: b.y, x: (Math.max(a.x, b.x) + Math.min(a.x2, b.x2)) / 2, gap };
            guides.spacing.push(item);
            return item;
        };

        const nearLeft = lefts.sort((a, b) => b.x2 - a.x2)[0];
        const nearRight = rights.sort((a, b) => a.x - b.x)[0];
        const nearTop = tops.sort((a, b) => b.y2 - a.y2)[0];
        const nearBottom = bottoms.sort((a, b) => a.y - b.y)[0];

        const gl = nearLeft ? pushH(nearLeft, activeRect) : null;
        const gr = nearRight ? pushH(activeRect, nearRight) : null;
        const gt = nearTop ? pushV(nearTop, activeRect) : null;
        const gb = nearBottom ? pushV(activeRect, nearBottom) : null;

        if (gl && gr && Math.abs(gl.gap - gr.gap) <= eps * 2) { gl.equalPair = true; gr.equalPair = true; }
        if (gt && gb && Math.abs(gt.gap - gb.gap) <= eps * 2) { gt.equalPair = true; gb.equalPair = true; }
    }

    return guides;
}

// ===== 拖动会话（幂等绝对位移） =====
function onPointerDown(e) {
    if (e.button !== 0) return;
    const target = e.target;
    if (target && (target.id === "moran-resize-handle" || target.id === "moran-resize-handle-left")) {
        dragDown = null;
        dragSession = null;
        return;
    }
    const pt = toGraphPoint(e.clientX, e.clientY);
    if (!pt) return;
    dragDown = { x: e.clientX, y: e.clientY, pt };
    dragSession = null;
}

function ensureDragSession(canvas, graph, e) {
    if (dragSession) return dragSession;
    if (!dragDown) return null;

    const draggingNode = canvas?.dragging_node && isValidNode(canvas.dragging_node)
        ? canvas.dragging_node
        : null;
    const draggingGroup = canvas?.dragging_group || null;

    if (!draggingNode && !draggingGroup) return null;

    const nodesSet = new Set();
    const groupsSet = new Set();

    if (draggingNode) {
        getSelectedNodesSafe().forEach(n => nodesSet.add(n));
        nodesSet.add(draggingNode);
    }
    if (draggingGroup) {
        groupsSet.add(draggingGroup);
        (graph?._nodes || []).forEach(n => {
            if (isValidNode(n) && inGroup(n, draggingGroup)) nodesSet.add(n);
        });
    }

    const nodes = Array.from(nodesSet).filter(isValidNode);
    const groups = Array.from(groupsSet);

    const curPt = toGraphPoint(e.clientX, e.clientY);
    if (!curPt) return null;

    let refDx = curPt[0] - dragDown.pt[0];
    let refDy = curPt[1] - dragDown.pt[1];

    if (draggingNode) {
        const curP = getPos(draggingNode);
        const nodeStart = Array.isArray(canvas.dragging_node_pos) ? canvas.dragging_node_pos : null;
        if (curP && nodeStart && Number.isFinite(nodeStart[0]) && Number.isFinite(nodeStart[1])) {
            refDx = curP[0] - nodeStart[0];
            refDy = curP[1] - nodeStart[1];
        }
    }

    const startPositions = new Map();
    for (const n of nodes) {
        const p = getPos(n);
        if (p) startPositions.set(n, [p[0] - refDx, p[1] - refDy]);
    }
    for (const g of groups) {
        const p = getPos(g);
        if (p) startPositions.set(g, [p[0] - refDx, p[1] - refDy]);
    }

    dragSession = {
        nodes,
        groups,
        startPositions,
        startPt: [curPt[0] - refDx, curPt[1] - refDy],
    };
    return dragSession;
}

function onPointerMove(e) {
    if (!dragDown) return;
    if (e && typeof e.buttons === "number" && (e.buttons & 1) === 0) {
        onPointerUp();
        return;
    }

    const canvas = app?.canvas;
    const graph = canvas?.graph || getGraph();
    if (!graph || !canvas) return;

    if (canvas.dragging_canvas) {
        activeGuides = { v: [], h: [], spacing: [] };
        return;
    }

    const session = ensureDragSession(canvas, graph, e);
    if (!session) return;

    const curPt = toGraphPoint(e.clientX, e.clientY);
    if (!curPt) return;
    const rawDx = curPt[0] - session.startPt[0];
    const rawDy = curPt[1] - session.startPt[1];

    const activeItems = [...session.nodes, ...session.groups];
    if (!activeItems.length) return;

    const rawRects = [];
    for (const item of activeItems) {
        const st = session.startPositions.get(item);
        const s = getSize(item);
        if (!st || !s) continue;
        const x = st[0] + rawDx;
        const y = st[1] + rawDy;
        const w = Number(s[0]), h = Number(s[1]);
        if (![x, y, w, h].every(Number.isFinite)) continue;
        rawRects.push({ x, y, w, h, x2: x + w, y2: y + h });
    }
    const activeRect = unionRects(rawRects);
    if (!activeRect) return;

    const excludeSet = new Set(activeItems);
    const targets = getOtherTargets(graph, excludeSet);

    let corrX = 0, corrY = 0;
    const scale = canvas?.ds?.scale || 1;
    const threshold = settings.threshold / scale;

    if (settings.snapAlign) {
        const snapped = snapRectToGuides(activeRect, targets, threshold);
        corrX = snapped.corrX;
        corrY = snapped.corrY;
    }

    if (settings.snapGrid) {
        const G = Math.max(1, settings.gridSize || 20);
        if (Math.abs(corrX) < 0.001) corrX = Math.round(activeRect.x / G) * G - activeRect.x;
        if (Math.abs(corrY) < 0.001) corrY = Math.round(activeRect.y / G) * G - activeRect.y;
    }

    const totalDx = rawDx + corrX;
    const totalDy = rawDy + corrY;

    for (const item of activeItems) {
        const st = session.startPositions.get(item);
        if (!st) continue;
        const nx = st[0] + totalDx;
        const ny = st[1] + totalDy;
        if (!Number.isFinite(nx) || !Number.isFinite(ny)) continue;

        const p = getPos(item);
        if (p) { p[0] = nx; p[1] = ny; }
        else if (item.pos) { item.pos[0] = nx; item.pos[1] = ny; }

        if (item.pos && item.pos !== p) { item.pos[0] = nx; item.pos[1] = ny; }
        if (item._pos && item._pos !== p) { item._pos[0] = nx; item._pos[1] = ny; }
        if (item._bounding) { item._bounding[0] = nx; item._bounding[1] = ny; }
    }

    const snappedRects = [];
    for (const item of activeItems) {
        const st = session.startPositions.get(item);
        const s = getSize(item);
        if (!st || !s) continue;
        const x = st[0] + totalDx;
        const y = st[1] + totalDy;
        const w = Number(s[0]), h = Number(s[1]);
        if (![x, y, w, h].every(Number.isFinite)) continue;
        snappedRects.push({ x, y, w, h, x2: x + w, y2: y + h });
    }
    const snappedRect = unionRects(snappedRects) || activeRect;
    activeGuides = buildGuides(snappedRect, targets, scale);

    markDirty();
}

function onPointerUp() {
    dragDown = null;
    dragSession = null;
    activeGuides = { v: [], h: [], spacing: [] };
    markDirty();
}

// ===== 直角持久化与判定 =====
function isNodeRightAngle(node) {
    if (!node) return false;
    const props = node.properties || {};
    return !!(
        settings.forceRightAngle ||
        node._moranRightAngle ||
        props.moranRightAngle ||
        props.moran_right_angle ||
        props.roundRadius === 0 ||
        node.roundRadius === 0
    );
}

function restoreRightAngleFlag(node) {
    if (!node) return;
    if (isNodeRightAngle(node)) {
        node._moranRightAngle = true;
        node.roundRadius = 0;
        if (node.properties) {
            node.properties.moranRightAngle = true;
            node.properties.roundRadius = 0;
        }
    }
}

function applyRightAngleDomState() {
    try {
        document.body.classList.toggle("moran-force-right-angle", !!settings.forceRightAngle);
    } catch (_) {}
}

// ===== 节点分类与角标绘制 =====
const NODE_CATEGORY_RULES = [
    { key: "lora", label: "LORA", color: "#c084fc", re: /lora|controlnet|ipadapter|hypernetwork|embedding/i },
    { key: "vae_codec", label: "VAE", color: "#fbbf24", re: /vaedecode|vaeencode|vae.*decode|vae.*encode/i },
    { key: "text", label: "TXT", color: "#34d399", re: /cliptextencode|text|prompt|condition|string|primitive|note/i },
    { key: "sampler", label: "SMP", color: "#818cf8", re: /ksampler|sampler|guider|scheduler|latent|noise|sigma|cfg|sampling/i },
    { key: "image_output", label: "OUT", color: "#fb923c", re: /saveimage|previewimage|image|upscale|output|vhs|pixel|mask/i },
    { key: "loader", label: "LOAD", color: "#60a5fa", re: /loader|checkpoint|unet|clip|vae|ckpt/i },
];

const nodeCategoryCache = new WeakMap();

function getNodeCategory(node) {
    if (!node) return { key: "other", label: "NODE", color: "#22d3ee" };
    if (nodeCategoryCache.has(node)) return nodeCategoryCache.get(node);

    const text = [
        node.type,
        node.comfyClass,
        node.constructor?.comfyClass,
        node.title,
        node.category,
    ].filter(Boolean).join(" ");

    let found = { key: "other", label: "NODE", color: "#22d3ee" };
    for (const rule of NODE_CATEGORY_RULES) {
        if (rule.re.test(text)) {
            found = rule;
            break;
        }
    }
    nodeCategoryCache.set(node, found);
    return found;
}

function getSlotPositions(node, isInput) {
    const slots = isInput ? node.inputs : node.outputs;
    if (!Array.isArray(slots) || !slots.length) return [];
    const out = [];
    for (let i = 0; i < slots.length; i++) {
        try {
            const pos = node.getConnectionPos?.(isInput, i);
            if (Array.isArray(pos) && pos.length >= 2 && Number.isFinite(pos[0]) && Number.isFinite(pos[1])) {
                out.push([pos[0], pos[1]]);
                continue;
            }
        } catch (_) {}
        out.push(null);
    }
    return out;
}

function drawNodeDecorations(ctx, canvas, graph) {
    if (settings.showNodeBadges === false) return;
    if (!ctx) return;

    const g = graph || canvas?.graph || app?.graph || getGraph();
    if (!g || !Array.isArray(g._nodes)) return;

    const scale = canvas?.ds?.scale || 1;
    const visible = canvas?.visible_area;
    const hasValidVisible = visible && Number.isFinite(visible[2]) && Number.isFinite(visible[3]) && visible[2] > 50 && visible[3] > 50;

    ctx.save();

    for (const node of g._nodes) {
        if (!isValidNode(node)) continue;
        restoreRightAngleFlag(node);

        const r = getRect(node);
        if (!r || r.w <= 0 || r.h <= 0) continue;

        if (hasValidVisible && (
            r.x2 < visible[0] - 120 ||
            r.x > visible[0] + visible[2] + 120 ||
            r.y2 < visible[1] - 120 ||
            r.y > visible[1] + visible[3] + 120
        )) continue;

        const cat = getNodeCategory(node);
        const color = cat.color;
        const lw = Math.max(1, 1.5 / scale);

        // 左上功能色角标
        const fs = Math.max(9, 11 / scale);
        ctx.font = `bold ${fs}px Arial`;
        const tw = ctx.measureText(cat.label).width;
        const bh = fs + 5 / scale;
        const bw = tw + 10 / scale;

        ctx.globalAlpha = 0.92;
        ctx.fillStyle = color;
        ctx.fillRect(r.x, r.y, bw, bh);

        ctx.globalAlpha = 1;
        ctx.fillStyle = "#041315";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(cat.label, r.x + 5 / scale, r.y + bh / 2 + 0.5 / scale);

        // 四角直角标
        if (isNodeRightAngle(node)) {
            const tick = Math.max(8 / scale, Math.min(16 / scale, Math.min(r.w, r.h) * 0.14));
            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(1.5, 2 / scale);
            ctx.globalAlpha = 0.95;
            ctx.beginPath();
            ctx.moveTo(r.x, r.y + tick); ctx.lineTo(r.x, r.y); ctx.lineTo(r.x + tick, r.y);
            ctx.moveTo(r.x2 - tick, r.y); ctx.lineTo(r.x2, r.y); ctx.lineTo(r.x2, r.y + tick);
            ctx.moveTo(r.x, r.y2 - tick); ctx.lineTo(r.x, r.y2); ctx.lineTo(r.x + tick, r.y2);
            ctx.moveTo(r.x2 - tick, r.y2); ctx.lineTo(r.x2, r.y2); ctx.lineTo(r.x2, r.y2 - tick);
            ctx.stroke();
        }

        // 左右对接标
        const inPos = getSlotPositions(node, true);
        const outPos = getSlotPositions(node, false);
        const mark = Math.max(3.2, 4.5 / scale);

        const drawDock = (x, y) => {
            ctx.globalAlpha = 1;
            ctx.fillStyle = color;
            ctx.strokeStyle = "rgba(4, 18, 20, 0.95)";
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(x, y - mark);
            ctx.lineTo(x + mark, y);
            ctx.lineTo(x, y + mark);
            ctx.lineTo(x - mark, y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        };

        if (inPos.length) {
            inPos.forEach((p, idx) => {
                if (p) drawDock(p[0], p[1]);
                else drawDock(r.x, r.y + 28 / scale + idx * 18 / scale);
            });
        } else if (Array.isArray(node.inputs) && node.inputs.length) {
            node.inputs.forEach((_, idx) => drawDock(r.x, r.y + 28 / scale + idx * 18 / scale));
        }

        if (outPos.length) {
            outPos.forEach((p, idx) => {
                if (p) drawDock(p[0], p[1]);
                else drawDock(r.x2, r.y + 28 / scale + idx * 18 / scale);
            });
        } else if (Array.isArray(node.outputs) && node.outputs.length) {
            node.outputs.forEach((_, idx) => drawDock(r.x2, r.y + 28 / scale + idx * 18 / scale));
        }

        // 右下拉伸标
        const corner = Math.max(10 / scale, Math.min(18 / scale, Math.min(r.w, r.h) * 0.16));
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.2, 1.6 / scale);
        ctx.beginPath();
        ctx.moveTo(r.x2 - corner, r.y2 - 1.5 / scale);
        ctx.lineTo(r.x2 - 1.5 / scale, r.y2 - corner);
        ctx.moveTo(r.x2 - corner * 0.58, r.y2 - 1.5 / scale);
        ctx.lineTo(r.x2 - 1.5 / scale, r.y2 - corner * 0.58);
        ctx.moveTo(r.x2 - corner * 0.25, r.y2 - 1.5 / scale);
        ctx.lineTo(r.x2 - 1.5 / scale, r.y2 - corner * 0.25);
        ctx.stroke();
    }

    ctx.restore();
}

// ===== 直角绘制补丁（覆盖圆角各种实现） =====
function getCtxAndNode(a, b) {
    const isCtx = x => x && typeof x.beginPath === "function" && typeof x.save === "function";
    if (isCtx(a)) return { ctx: a, node: b };
    if (isCtx(b)) return { ctx: b, node: a };
    return { ctx: a, node: b };
}

function runWithSharpCorners(ctx, fn, self, args) {
    const origRoundRect = ctx.roundRect;
    const origArcTo = ctx.arcTo;
    const origQuad = ctx.quadraticCurveTo;
    const origBezier = ctx.bezierCurveTo;

    const pathProto = window.Path2D?.prototype;
    const origPathRoundRect = pathProto?.roundRect;
    const origPathArcTo = pathProto?.arcTo;
    const origPathQuad = pathProto?.quadraticCurveTo;
    const origPathBezier = pathProto?.bezierCurveTo;

    const LG = window.LiteGraph;
    const savedLG = {};
    if (LG) {
        ["NODE_BORDER_RADIUS", "NODE_CORNER_RADIUS", "NODE_ROUND_RADIUS"].forEach(k => {
            if (k in LG) {
                savedLG[k] = LG[k];
                LG[k] = 0;
            }
        });
    }

    if (typeof origRoundRect === "function") {
        ctx.roundRect = function(x, y, w, h) {
            return origRoundRect.call(this, x, y, w, h, 0);
        };
    }
    if (typeof origArcTo === "function") {
        ctx.arcTo = function(x1, y1, x2, y2) {
            return origArcTo.call(this, x1, y1, x2, y2, 0);
        };
    }
    if (typeof origQuad === "function") {
        ctx.quadraticCurveTo = function(cpx, cpy, x, y) {
            this.lineTo(cpx, cpy);
            this.lineTo(x, y);
        };
    }
    if (typeof origBezier === "function") {
        ctx.bezierCurveTo = function(cp1x, cp1y, cp2x, cp2y, x, y) {
            this.lineTo(cp1x, cp1y);
            this.lineTo(x, y);
        };
    }

    if (pathProto && typeof origPathRoundRect === "function") {
        pathProto.roundRect = function(x, y, w, h) {
            return origPathRoundRect.call(this, x, y, w, h, 0);
        };
    }
    if (pathProto && typeof origPathArcTo === "function") {
        pathProto.arcTo = function(x1, y1, x2, y2) {
            return origPathArcTo.call(this, x1, y1, x2, y2, 0);
        };
    }
    if (pathProto && typeof origPathQuad === "function") {
        pathProto.quadraticCurveTo = function(cpx, cpy, x, y) {
            this.lineTo(cpx, cpy);
            this.lineTo(x, y);
        };
    }
    if (pathProto && typeof origPathBezier === "function") {
        pathProto.bezierCurveTo = function(cp1x, cp1y, cp2x, cp2y, x, y) {
            this.lineTo(cp1x, cp1y);
            this.lineTo(x, y);
        };
    }

    try {
        return fn.apply(self, args);
    } finally {
        if (typeof origRoundRect === "function") ctx.roundRect = origRoundRect;
        if (typeof origArcTo === "function") ctx.arcTo = origArcTo;
        if (typeof origQuad === "function") ctx.quadraticCurveTo = origQuad;
        if (typeof origBezier === "function") ctx.bezierCurveTo = origBezier;

        if (pathProto && typeof origPathRoundRect === "function") pathProto.roundRect = origPathRoundRect;
        if (pathProto && typeof origPathArcTo === "function") pathProto.arcTo = origPathArcTo;
        if (pathProto && typeof origPathQuad === "function") pathProto.quadraticCurveTo = origPathQuad;
        if (pathProto && typeof origPathBezier === "function") pathProto.bezierCurveTo = origPathBezier;

        if (LG) {
            Object.entries(savedLG).forEach(([k, v]) => { LG[k] = v; });
        }
    }
}

function patchNodeShape() {
    const CanvasCtor = app?.canvas?.constructor || window.LGraphCanvas || window.LiteGraph?.LGraphCanvas;

    if (CanvasCtor?.prototype && !CanvasCtor.prototype.__moranRightAnglePatchedV4) {
        const proto = CanvasCtor.prototype;
        proto.__moranRightAnglePatchedV4 = true;

        const wrapMethod = (name, useShapeOnly) => {
            const orig = proto[name];
            if (typeof orig !== "function") return;
            proto[name] = function(a, b) {
                const { ctx, node } = getCtxAndNode(a, b);
                restoreRightAngleFlag(node);
                if (node && isNodeRightAngle(node) && ctx) {
                    if (!useShapeOnly || name === "drawNodeShape") {
                        return runWithSharpCorners(ctx, orig, this, arguments);
                    }
                }
                return orig.apply(this, arguments);
            };
        };

        wrapMethod("drawNodeShape", true);
        wrapMethod("drawNode", false);
    }

    const NodeCtor = window.LGraphNode || window.LiteGraph?.LGraphNode || app?.graph?._nodes?.[0]?.constructor;
    if (NodeCtor?.prototype) {
        if (!NodeCtor.prototype.__moranRightAngleConfigurePatchedV2) {
            NodeCtor.prototype.__moranRightAngleConfigurePatchedV2 = true;
            const origConfigure = NodeCtor.prototype.configure;
            if (typeof origConfigure === "function") {
                NodeCtor.prototype.configure = function(info) {
                    const res = origConfigure.apply(this, arguments);
                    restoreRightAngleFlag(this);
                    return res;
                };
            }
        }

        if (!NodeCtor.prototype.__moranRightAngleDrawPatched) {
            NodeCtor.prototype.__moranRightAngleDrawPatched = true;
            const origDraw = NodeCtor.prototype.draw;
            if (typeof origDraw === "function") {
                NodeCtor.prototype.draw = function(ctx) {
                    restoreRightAngleFlag(this);
                    if (isNodeRightAngle(this) && ctx) {
                        return runWithSharpCorners(ctx, origDraw, this, arguments);
                    }
                    return origDraw.apply(this, arguments);
                };
            }
        }
    }
}

// ===== 画布前景绘制（恢复 drawFrontCanvas 挂钩） =====
function patchCanvasDraw(canvas) {
    patchNodeShape();

    const CanvasCtor = canvas?.constructor || app?.canvas?.constructor || window.LGraphCanvas || window.LiteGraph?.LGraphCanvas;
    if (CanvasCtor?.prototype && !CanvasCtor.prototype.__moranFrontPatchedV4) {
        const proto = CanvasCtor.prototype;
        const origFront = proto.drawFrontCanvas;
        if (typeof origFront === "function") {
            proto.__moranFrontPatchedV4 = true;
            proto.drawFrontCanvas = function(ctx) {
                const self = this;
                const prev = self.onDrawForeground;
                self.onDrawForeground = function(c, gr) {
                    if (typeof prev === "function") {
                        try { prev.apply(self, arguments); } catch (_) {}
                    }
                    const targetGraph = gr || self.graph || app?.graph || getGraph();
                    const realCtx = c || self.ctx;
                    drawNodeDecorations(realCtx, self, targetGraph);
                    drawGuides(realCtx, self);
                };
                try {
                    return origFront.apply(self, arguments);
                } finally {
                    self.onDrawForeground = prev;
                }
            };
        }
    }
}

function drawGuides(ctx, canvas) {
    if (!ctx) return;
    const hasAny = activeGuides.v.length || activeGuides.h.length || activeGuides.spacing.length;
    if (!hasAny) return;

    const scale = canvas?.ds?.scale || 1;
    const lw = Math.max(1, 1.5 / scale);
    const padTick = 4 / scale;

    ctx.save();

    ctx.strokeStyle = "rgba(0, 255, 204, 0.92)";
    ctx.lineWidth = lw;
    ctx.setLineDash([5 / scale, 4 / scale]);

    for (const g of activeGuides.v) {
        ctx.beginPath();
        ctx.moveTo(g.x, g.y1);
        ctx.lineTo(g.x, g.y2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(g.x - padTick, g.y1);
        ctx.lineTo(g.x + padTick, g.y1);
        ctx.moveTo(g.x - padTick, g.y2);
        ctx.lineTo(g.x + padTick, g.y2);
        ctx.stroke();
        ctx.setLineDash([5 / scale, 4 / scale]);
    }

    for (const g of activeGuides.h) {
        ctx.beginPath();
        ctx.moveTo(g.x1, g.y);
        ctx.lineTo(g.x2, g.y);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(g.x1, g.y - padTick);
        ctx.lineTo(g.x1, g.y + padTick);
        ctx.moveTo(g.x2, g.y - padTick);
        ctx.lineTo(g.x2, g.y + padTick);
        ctx.stroke();
        ctx.setLineDash([5 / scale, 4 / scale]);
    }
    ctx.setLineDash([]);

    const fs = Math.max(9, 12 / scale);
    ctx.font = `${fs}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const sp of activeGuides.spacing) {
        ctx.strokeStyle = "rgba(255, 204, 102, 0.95)";
        ctx.fillStyle = "rgba(255, 204, 102, 0.95)";
        ctx.lineWidth = lw;

        let mx, my;
        if (sp.type === "h") {
            mx = (sp.x1 + sp.x2) / 2;
            my = sp.y;
            ctx.beginPath();
            ctx.moveTo(sp.x1, sp.y);
            ctx.lineTo(sp.x2, sp.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x1, sp.y - padTick);
            ctx.lineTo(sp.x1, sp.y + padTick);
            ctx.moveTo(sp.x2, sp.y - padTick);
            ctx.lineTo(sp.x2, sp.y + padTick);
            ctx.stroke();
        } else {
            mx = sp.x;
            my = (sp.y1 + sp.y2) / 2;
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y1);
            ctx.lineTo(sp.x, sp.y2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x - padTick, sp.y1);
            ctx.lineTo(sp.x + padTick, sp.y1);
            ctx.moveTo(sp.x - padTick, sp.y2);
            ctx.lineTo(sp.x + padTick, sp.y2);
            ctx.stroke();
        }

        const label = `${Math.round(sp.gap)}${sp.equalPair ? " =" : ""}`;
        const tw = ctx.measureText(label).width;
        const bw = tw + 8 / scale;
        const bh = fs + 6 / scale;

        ctx.fillStyle = "rgba(20, 26, 28, 0.92)";
        ctx.fillRect(mx - bw / 2, my - bh / 2, bw, bh);
        ctx.strokeStyle = "rgba(255, 204, 102, 0.85)";
        ctx.lineWidth = Math.max(0.8, 1 / scale);
        ctx.strokeRect(mx - bw / 2, my - bh / 2, bw, bh);

        ctx.fillStyle = "#ffe082";
        ctx.fillText(label, mx, my);
    }

    ctx.restore();
}

// ===== 一键对齐网格 & 一键直角标 =====
export function snapSelectionToGrid(gridSize) {
    const G = Math.max(4, Number(gridSize) || settings.gridSize || 20);
    const graph = app?.canvas?.graph || getGraph();
    if (!graph) return 0;

    const items = [...getSelectedNodesSafe(), ...getSelectedGroupsSafe()];
    if (!items.length) return 0;

    let count = 0;
    for (const item of items) {
        const p = getPos(item);
        if (!p) continue;
        const nx = Math.round(p[0] / G) * G;
        const ny = Math.round(p[1] / G) * G;
        if (!Number.isFinite(nx) || !Number.isFinite(ny)) continue;
        if (p[0] !== nx || p[1] !== ny) {
            p[0] = nx;
            p[1] = ny;
            if (item.pos && item.pos !== p) { item.pos[0] = nx; item.pos[1] = ny; }
            if (item._pos && item._pos !== p) { item._pos[0] = nx; item._pos[1] = ny; }
            if (item._bounding) { item._bounding[0] = nx; item._bounding[1] = ny; }
            count++;
        }
    }

    markDirty();
    return count;
}

function updateRightAngleButton() {
    const btn = rightAngleBtnRef || document.getElementById("moran-right-angle");
    if (!btn) return;
    rightAngleBtnRef = btn;
    const on = !!settings.forceRightAngle;
    btn.textContent = on ? "📐 直角：已开启" : "📐 一键直角标";
    btn.title = on ? "再次点击恢复圆角（当前已持久化，重启保持）" : "一键把所有节点圆角变直角，并持久化保存";
    btn.style.borderColor = on ? "rgba(0, 255, 204, 0.9)" : "";
    btn.style.color = on ? "#00ffcc" : "";
    btn.style.background = on ? "rgba(0, 255, 204, 0.12)" : "";
}

export function makeNodesRightAngle(forceState) {
    const graph = app?.canvas?.graph || getGraph();
    if (!graph) return 0;

    // 默认切换状态：没开则开并持久化，已开再点则关闭
    if (typeof forceState === "boolean") {
        settings.forceRightAngle = forceState;
    } else {
        settings.forceRightAngle = !settings.forceRightAngle;
    }
    saveSettings();
    applyRightAngleDomState();

    const targets = (graph._nodes || []).filter(n => isValidNode(n));
    const on = settings.forceRightAngle;

    for (const n of targets) {
        n._moranRightAngle = on;
        n.roundRadius = on ? 0 : undefined;
        if (!n.properties) n.properties = {};
        if (on) {
            n.properties.moranRightAngle = true;
            n.properties.roundRadius = 0;
        } else {
            delete n.properties.moranRightAngle;
            delete n.properties.roundRadius;
        }
    }

    updateRightAngleButton();
    try { graph.change?.(); } catch (_) {}
    markDirty();

    if (on) {
        toast(`📐 已开启节点直角：${targets.length} 个（重启保持）`);
    } else {
        toast(`📐 已恢复节点圆角`);
    }
    return targets.length;
}

// ===== 修复 aux_id: null zod 报错 =====
function sanitizeAuxId(graphData) {
    const nodes = graphData?.nodes;
    if (!Array.isArray(nodes)) return;
    for (const n of nodes) {
        if (n?.properties && n.properties.aux_id === null) {
            delete n.properties.aux_id;
        }
    }
}

function hookLoadGraphSanitize() {
    if (!app?.loadGraphData || app.loadGraphData.__moranAuxSanitized) return;
    app.loadGraphData.__moranAuxSanitized = true;
    const orig = app.loadGraphData.bind(app);
    app.loadGraphData = async function(graphData, ...args) {
        try { sanitizeAuxId(graphData); } catch (_) {}
        const res = await orig(graphData, ...args);
        applyRightAngleDomState();
        const g = app.canvas?.graph || app.graph || getGraph();
        (g?._nodes || []).forEach(restoreRightAngleFlag);
        return res;
    };
}

// ===== 样式与底部控件 =====
function ensureSnapStyle() {
    if (document.getElementById("moran-snap-style")) return;
    const style = document.createElement("style");
    style.id = "moran-snap-style";
    style.textContent = `
        .moran-snap-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-top: 10px;
            padding-top: 10px;
            border-top: 1px solid rgba(0, 255, 204, 0.16);
            font-size: 12px;
            color: #b9fff4;
            width: 100%;
            box-sizing: border-box;
        }
        .moran-snap-row label {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            cursor: pointer;
        }
        .moran-snap-row select,
        .moran-snap-row button {
            background: rgba(0, 30, 28, 0.85);
            color: #b9fff4;
            border: 1px solid rgba(0, 255, 204, 0.35);
            border-radius: 6px;
            padding: 3px 8px;
            font-size: 12px;
            cursor: pointer;
        }
        .moran-snap-row button:hover {
            border-color: rgba(0, 255, 204, 0.8);
        }

        /* DOM / Vue 节点直角兜底 */
        body.moran-force-right-angle .lg-node,
        body.moran-force-right-angle .comfy-node,
        body.moran-force-right-angle .graph-canvas-node,
        body.moran-force-right-angle [data-node-id],
        body.moran-force-right-angle [data-node-id] *,
        .moran-right-angle,
        .moran-right-angle * {
            border-radius: 0 !important;
        }
    `;
    document.head.appendChild(style);
}

function buildSnapControls() {
    const row = document.createElement("div");
    row.id = "moran-snap-controls";
    row.className = "moran-snap-row";
    row.innerHTML = `
        <label title="拖动节点时自动吸附网格">
            <input type="checkbox" id="moran-snap-grid-toggle"> 吸附网格
        </label>
        <select id="moran-grid-size" title="网格尺寸">
            <option value="8">8px</option>
            <option value="10">10px</option>
            <option value="16">16px</option>
            <option value="20">20px</option>
            <option value="32">32px</option>
            <option value="64">64px</option>
        </select>
        <button type="button" id="moran-apply-grid">对齐网格</button>
        <label title="拖动节点时显示局部对齐辅助线">
            <input type="checkbox" id="moran-snap-align-toggle"> 对齐辅助
        </label>
        <label title="显示相邻节点间距">
            <input type="checkbox" id="moran-spacing-toggle"> 间距显示
        </label>
        <button type="button" id="moran-right-angle" title="把节点圆角边变成直角，不改宽高">📐 一键直角标</button>
        <label title="节点显示功能颜色角标/对接标/拉伸标">
            <input type="checkbox" id="moran-node-badge-toggle"> 节点角标
        </label>
    `;

    row.addEventListener("pointerdown", e => e.stopPropagation());

    const gridToggle = row.querySelector("#moran-snap-grid-toggle");
    const gridSizeSel = row.querySelector("#moran-grid-size");
    const applyBtn = row.querySelector("#moran-apply-grid");
    const alignToggle = row.querySelector("#moran-snap-align-toggle");
    const spacingToggle = row.querySelector("#moran-spacing-toggle");
    const rightAngleBtn = row.querySelector("#moran-right-angle");
    const badgeToggle = row.querySelector("#moran-node-badge-toggle");

    gridToggle.checked = settings.snapGrid;
    gridSizeSel.value = String(settings.gridSize);
    alignToggle.checked = settings.snapAlign;
    spacingToggle.checked = settings.showSpacing;
    badgeToggle.checked = settings.showNodeBadges !== false;

    gridToggle.addEventListener("change", () => {
        settings.snapGrid = gridToggle.checked;
        saveSettings();
    });
    gridSizeSel.addEventListener("change", () => {
        settings.gridSize = Number(gridSizeSel.value) || 20;
        saveSettings();
    });
    alignToggle.addEventListener("change", () => {
        settings.snapAlign = alignToggle.checked;
        saveSettings();
    });
    spacingToggle.addEventListener("change", () => {
        settings.showSpacing = spacingToggle.checked;
        saveSettings();
    });
    rightAngleBtn.addEventListener("click", () => {
        makeNodesRightAngle();
    });
    badgeToggle.addEventListener("change", () => {
        settings.showNodeBadges = badgeToggle.checked;
        saveSettings();
        markDirty();
    });

    rightAngleBtnRef = rightAngleBtn;
    updateRightAngleButton();
    return row;
}

function findBottomTarget(panel) {
    if (!panel) return null;
    const all = Array.from(panel.querySelectorAll("div, section"));
    let section = null;

    for (const el of all) {
        if (!isVisible(el)) continue;
        const txt = el.textContent || "";
        if (txt.includes("尺寸与排列") && (txt.includes("等宽") || txt.includes("网格排列"))) {
            if (!section || section.contains(el)) section = el;
        }
    }
    if (section) return section;

    for (const el of all) {
        if (!isVisible(el)) continue;
        const txt = el.textContent || "";
        if (txt.includes("网格排列") || txt.includes("尺寸与排列")) {
            if (!section || section.contains(el)) section = el;
        }
    }
    return section || panel;
}

function ensureSnapControls() {
    const panel = findPanel();
    if (!panel) return;
    const target = findBottomTarget(panel);
    if (!target) return;

    let existing = panel.querySelector("#moran-snap-controls");
    if (!existing) existing = buildSnapControls();
    if (existing.parentElement !== target || target.lastElementChild !== existing) {
        target.appendChild(existing);
    }
    updateRightAngleButton();
}

function bindPanelControls() {
    if (controlsBound) return;
    controlsBound = true;
    ensureSnapStyle();

    const bind = () => {
        const panel = findPanel();
        if (!panel) return;
        if (!panel.__moranSnapPanelBound) {
            panel.__moranSnapPanelBound = true;
            panel.addEventListener("pointerdown", e => {
                const btn = e.target?.closest?.("button");
                if (btn) setTimeout(ensureSnapControls, 0);
            });
        }
    };

    bind();
    setInterval(() => {
        bind();
        ensureSnapControls();
    }, 800);
}

// ===== 初始化 =====
export function initSnapGuides() {
    if (window.__moranSnapInitedV5) return;
    window.__moranSnapInitedV5 = true;

    loadSettings();
    applyRightAngleDomState();
    initPanelAutoHide();
    bindPanelControls();
    hookLoadGraphSanitize();

    const bindCanvas = () => {
        const canvas = app?.canvas;
        patchCanvasDraw(canvas);
        const el = canvas?.canvas;
        if (el && !el.__moranSnapBound) {
            el.__moranSnapBound = true;
            window.addEventListener("pointerdown", onPointerDown, true);
            window.addEventListener("pointermove", onPointerMove, false);
            window.addEventListener("mousemove", onPointerMove, false);
            window.addEventListener("pointerup", onPointerUp, true);
            window.addEventListener("mouseup", onPointerUp, true);
            window.addEventListener("pointercancel", onPointerUp, true);
        }
    };
    bindCanvas();
    setInterval(bindCanvas, 1000);

    window.MoranSnap = {
        get settings() { return { ...settings }; },
        snapSelectionToGrid,
        makeNodesRightAngle,
        closePanel,
        ensureSnapControls,
        snapNow() { snapSelectionToGrid(settings.gridSize); },
        sanitizeAuxId,
        toggleRightAngle(on) { return makeNodesRightAngle(on); },
    };
}