import { getGraph, getSelectedGroups, getSelectedNodes, markDirty, isValidNode, inGroup, toast } from "./utils.js";

let initialized = false;
let lastSnapshot = null;
let currentMode = "masonry";
let controlsBound = false;

const STAGE_RULES = [
    { w: 90, re: /saveimage|previewimage|upscale|output|image.*save/i },
    { w: 80, re: /vaedecode|vaeencode|vae.*decode|vae.*encode/i },
    { w: 70, re: /ksampler|sampler|guider|scheduler|noise|sigma|cfg|sampling/i },
    { w: 60, re: /emptylatent|latent/i },
    { w: 50, re: /cliptextencode|text|prompt|condition|string|primitive|note/i },
    { w: 40, re: /lora|controlnet|ipadapter|hypernetwork|embedding/i },
    { w: 30, re: /loader|checkpoint|unet|clip|vae|ckpt/i },
];

function getStageWeight(node) {
    const text = [
        node?.type,
        node?.comfyClass,
        node?.constructor?.comfyClass,
        node?.title,
        node?.category,
    ].filter(Boolean).join(" ");
    for (const r of STAGE_RULES) {
        if (r.re.test(text)) return r.w;
    }
    return 65;
}

function getRect(node) {
    const p = node?._pos || node?.pos;
    const s = node?._size || node?.size;
    if (!p || !s) return null;
    const x = Number(p[0]), y = Number(p[1]), w = Number(s[0]), h = Number(s[1]);
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
    return { x, y, w, h, x2: x + w, y2: y + h };
}

function setNodePos(node, x, y) {
    if (!node) return;
    // 新版前端：pos 是带提交(commit)的视图，_pos 是底层数组。
    // 直接写 _pos 会绕过布局提交，布局树/几何缓存不刷新，单击重绘时位置被旧缓存盖回。
    // 必须走原生 setPos（内部 this.pos=[x,y]）或写 pos 视图，触发 commitNodePosition 刷新布局树。
    if (typeof node.setPos === "function") {
        node.setPos(x, y);
    } else if (node.pos) {
        node.pos[0] = x;
        node.pos[1] = y;
    }
    // 旧版前端兼容：不存在 _boundingRect 时才补 _bounding（新版该字段是渲染现算，不手写）
    if (node._bounding && typeof node._bounding[0] === "number") {
        node._bounding[0] = x;
        node._bounding[1] = y;
    }
}

function getTargetNodes(graph) {
    let nodes = [];
    try {
        nodes = (getSelectedNodes?.(true) || getSelectedNodes?.() || []).filter(isValidNode);
    } catch (_) {}

    if (!nodes.length) {
        let groups = [];
        try { groups = getSelectedGroups?.() || []; } catch (_) {}
        if (groups.length) {
            const frame = groups[groups.length - 1];
            nodes = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, frame));
        }
    }

    if (!nodes.length) {
        nodes = (graph._nodes || []).filter(isValidNode);
    }

    return nodes.filter(n => !!getRect(n));
}

function iterateLinks(graph) {
    const links = graph?.links;
    if (!links) return [];
    if (links instanceof Map) return Array.from(links.values());
    if (Array.isArray(links)) return links;
    return Object.values(links);
}

function parseLink(l) {
    if (!l) return null;
    if (Array.isArray(l)) {
        return { originId: l[1], targetId: l[3] };
    }
    return {
        originId: l.origin_id ?? l.originId,
        targetId: l.target_id ?? l.targetId,
    };
}

function sortNodesSmart(nodes, graph) {
    const byId = new Map();
    nodes.forEach(n => byId.set(String(n.id), n));

    const inDeg = new Map(nodes.map(n => [n, 0]));
    const adj = new Map(nodes.map(n => [n, []]));

    for (const raw of iterateLinks(graph)) {
        const parsed = parseLink(raw);
        if (!parsed || parsed.originId == null || parsed.targetId == null) continue;
        const u = byId.get(String(parsed.originId));
        const v = byId.get(String(parsed.targetId));
        if (!u || !v || u === v) continue;
        adj.get(u).push(v);
        inDeg.set(v, (inDeg.get(v) || 0) + 1);
    }

    const compare = (a, b) => {
        const wa = getStageWeight(a), wb = getStageWeight(b);
        if (wa !== wb) return wa - wb;
        const ra = getRect(a), rb = getRect(b);
        if (ra && rb) {
            if (Math.abs(ra.x - rb.x) > 1) return ra.x - rb.x;
            if (Math.abs(ra.y - rb.y) > 1) return ra.y - rb.y;
        }
        return String(a.id).localeCompare(String(b.id));
    };

    const ready = nodes.filter(n => (inDeg.get(n) || 0) === 0).sort(compare);
    const ordered = [];
    const visited = new Set();

    while (ready.length) {
        ready.sort(compare);
        const cur = ready.shift();
        if (!cur || visited.has(cur)) continue;
        visited.add(cur);
        ordered.push(cur);

        for (const nxt of adj.get(cur) || []) {
            const d = (inDeg.get(nxt) || 0) - 1;
            inDeg.set(nxt, d);
            if (d <= 0 && !visited.has(nxt)) ready.push(nxt);
        }
    }

    const rest = nodes.filter(n => !visited.has(n)).sort(compare);
    return ordered.concat(rest);
}

function computeTopoLevels(ordered, graph) {
    const byId = new Map(ordered.map(n => [String(n.id), n]));
    const level = new Map(ordered.map(n => [n, 0]));

    for (const raw of iterateLinks(graph)) {
        const parsed = parseLink(raw);
        if (!parsed || parsed.originId == null || parsed.targetId == null) continue;
        const u = byId.get(String(parsed.originId));
        const v = byId.get(String(parsed.targetId));
        if (u && v) {
            level.set(v, Math.max(level.get(v) || 0, (level.get(u) || 0) + 1));
        }
    }

    // 孤立节点用阶段权重兜底分级
    let maxLevel = 0;
    level.forEach(v => { if (v > maxLevel) maxLevel = v; });
    for (const n of ordered) {
        if ((level.get(n) || 0) === 0) {
            const w = getStageWeight(n);
            if (w >= 80) level.set(n, Math.max(maxLevel, 3));
            else if (w >= 60) level.set(n, Math.max(maxLevel, 2));
            else if (w >= 40) level.set(n, Math.max(maxLevel, 1));
        }
    }
    return level;
}

function snapValue(v, g) {
    return Math.round(v / g) * g;
}

function saveSnapshot(nodes) {
    lastSnapshot = nodes.map(n => {
        const p = n._pos || n.pos;
        return { node: n, x: p ? p[0] : 0, y: p ? p[1] : 0 };
    });
}

function getConfiguredCols(n, rects) {
    const sel = document.getElementById("moran-smart-grid-cols");
    const raw = sel?.value || "auto";
    if (raw !== "auto") {
        const v = Number(raw);
        if (Number.isFinite(v) && v >= 1) return Math.min(8, Math.round(v));
    }
    // 自动：根据数量给 2~5 列
    return Math.max(1, Math.min(5, Math.round(Math.sqrt(n * 1.15))));
}

// 模式 1：紧凑分列（按拓扑顺序分列，列内紧凑，下游不回头）
function layoutMasonry(nodes, graph, gapX, gapY, gridSize, opts) {
    const ordered = sortNodesSmart(nodes, graph);
    const n = ordered.length;
    if (!n) return null;

    const rects = ordered.map(node => ({ node, ...getRect(node) }));
    const maxW = Math.max(...rects.map(r => r.w), 240);
    const colW = Math.ceil(maxW / gridSize) * gridSize;

    const cols = opts.cols || getConfiguredCols(n, rects);
    const perCol = Math.ceil(n / cols);
    const columns = Array.from({ length: cols }, () => []);

    // 顺序分列，保证从左到右流程不乱
    for (let i = 0; i < n; i++) {
        const c = Math.min(cols - 1, Math.floor(i / perCol));
        columns[c].push(rects[i]);
    }

    const minX = Math.min(...rects.map(r => r.x));
    const minY = Math.min(...rects.map(r => r.y));
    let curX = snapValue(minX, gridSize);
    const originY = snapValue(minY, gridSize);

    for (let c = 0; c < cols; c++) {
        const list = columns[c];
        if (!list.length) continue;
        let curY = originY;
        for (const item of list) {
            const offsetX = Math.max(0, Math.round((colW - item.w) / 2));
            setNodePos(
                item.node,
                snapValue(curX + offsetX, gridSize),
                snapValue(curY, gridSize)
            );
            curY += item.h + gapY;
        }
        curX += colW + gapX;
    }

    return { cols, rows: perCol, colW };
}

// 模式 2：流程分列（严格一列一层级）
function layoutFlowColumns(nodes, graph, gapX, gapY, gridSize) {
    const ordered = sortNodesSmart(nodes, graph);
    const n = ordered.length;
    if (!n) return null;

    const levelMap = computeTopoLevels(ordered, graph);
    const groups = new Map();
    for (const node of ordered) {
        const lv = levelMap.get(node) || 0;
        if (!groups.has(lv)) groups.set(lv, []);
        groups.get(lv).push(node);
    }

    const levels = Array.from(groups.keys()).sort((a, b) => a - b);
    const rectsAll = ordered.map(node => ({ node, ...getRect(node) }));
    const maxW = Math.max(...rectsAll.map(r => r.w), 240);
    const colW = Math.ceil(maxW / gridSize) * gridSize;

    const minX = Math.min(...rectsAll.map(r => r.x));
    const minY = Math.min(...rectsAll.map(r => r.y));
    let curX = snapValue(minX, gridSize);
    const originY = snapValue(minY, gridSize);

    for (const lv of levels) {
        const list = groups.get(lv) || [];
        let curY = originY;
        for (const node of list) {
            const r = getRect(node);
            if (!r) continue;
            const offsetX = Math.max(0, Math.round((colW - r.w) / 2));
            setNodePos(
                node,
                snapValue(curX + offsetX, gridSize),
                snapValue(curY, gridSize)
            );
            curY += r.h + gapY;
        }
        curX += colW + gapX;
    }

    return {
        cols: levels.length,
        rows: Math.max(...levels.map(lv => (groups.get(lv) || []).length)),
        colW,
    };
}

// 模式 3：工整矩阵（严格行列，行高按最大节点）
function layoutStrictMatrix(nodes, graph, gapX, gapY, gridSize, opts) {
    const ordered = sortNodesSmart(nodes, graph);
    const n = ordered.length;
    if (!n) return null;

    const rects = ordered.map(node => ({ node, ...getRect(node) }));
    const maxW = Math.max(...rects.map(r => r.w), 240);
    const maxH = Math.max(...rects.map(r => r.h), 160);
    const colW = Math.ceil(maxW / gridSize) * gridSize;
    const rowH = Math.ceil(maxH / gridSize) * gridSize;

    const cols = opts.cols || getConfiguredCols(n, rects);
    const rows = Math.ceil(n / cols);

    const minX = Math.min(...rects.map(r => r.x));
    const minY = Math.min(...rects.map(r => r.y));
    const originX = snapValue(minX, gridSize);
    const originY = snapValue(minY, gridSize);

    for (let i = 0; i < n; i++) {
        const r = rects[i];
        const c = i % cols;
        const row = Math.floor(i / cols);
        const cellX = originX + c * (colW + gapX);
        const cellY = originY + row * (rowH + gapY);
        const offsetX = Math.max(0, Math.round((colW - r.w) / 2));
        setNodePos(
            r.node,
            snapValue(cellX + offsetX, gridSize),
            snapValue(cellY, gridSize)
        );
    }

    return { cols, rows, colW, rowH };
}

export function runSmartGridLayout(mode = "masonry") {
    const graph = app?.canvas?.graph || getGraph();
    if (!graph) return 0;

    const nodes = getTargetNodes(graph);
    if (nodes.length < 2) {
        toast("✨ 智能网格：至少选中 2 个节点（未选中则排全部）");
        return 0;
    }

    saveSnapshot(nodes);
    currentMode = mode;
    updateSmartModeButtons();

    const gridSize = Math.max(4, Number(window.MoranSnap?.settings?.gridSize) || 20);
    const gapX = Math.max(gridSize * 2, 40);
    const gapY = Math.max(gridSize * 2, 40);
    const cols = getConfiguredCols(nodes.length, []);

    let info;
    if (mode === "flow") {
        info = layoutFlowColumns(nodes, graph, gapX, gapY, gridSize);
    } else if (mode === "matrix") {
        info = layoutStrictMatrix(nodes, graph, gapX, gapY, gridSize, { cols });
    } else {
        info = layoutMasonry(nodes, graph, gapX, gapY, gridSize, { cols });
    }

    try { graph.change?.(); } catch (_) {}
    markDirty();

    const labelMap = {
        masonry: "紧凑分列",
        flow: "流程分列",
        matrix: "工整矩阵",
    };
    toast(`✨ ${labelMap[mode] || "智能网格"}：${info?.cols || 0} 列 · 间距 ${gapX}px`);
    return nodes.length;
}

export function undoSmartGrid() {
    if (!lastSnapshot || !lastSnapshot.length) {
        toast("↩ 没有可撤销的网格排列");
        return false;
    }
    for (const item of lastSnapshot) {
        if (item?.node) setNodePos(item.node, item.x, item.y);
    }
    lastSnapshot = null;
    try { app?.canvas?.graph?.change?.(); } catch (_) {}
    markDirty();
    toast("↩ 已撤销网格排列");
    return true;
}

function isInsideMoranPanel(el) {
    return !!(el && el.closest && el.closest("#moran-panel, #moran-floating-panel, .moran-panel, .moran-floating-panel"));
}

function ensureSmartStyle() {
    if (document.getElementById("moran-smart-grid-style")) return;
    const style = document.createElement("style");
    style.id = "moran-smart-grid-style";
    style.textContent = `
        .moran-smart-grid-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-top: 8px;
            padding-top: 8px;
            border-top: 1px solid rgba(0, 255, 204, 0.16);
            width: 100%;
            box-sizing: border-box;
            font-size: 12px;
            color: #b9fff4;
        }
        .moran-smart-grid-row button,
        .moran-smart-grid-row select {
            background: rgba(0, 30, 28, 0.85);
            color: #b9fff4;
            border: 1px solid rgba(0, 255, 204, 0.35);
            border-radius: 6px;
            padding: 3px 8px;
            font-size: 12px;
            cursor: pointer;
        }
        .moran-smart-grid-row button.active {
            border-color: #00ffcc;
            color: #00ffcc;
            background: rgba(0, 255, 204, 0.14);
        }
        .moran-smart-grid-row button:hover {
            border-color: rgba(0, 255, 204, 0.85);
        }
    `;
    document.head.appendChild(style);
}

function updateSmartModeButtons() {
    const row = document.getElementById("moran-smart-grid-controls");
    if (!row) return;
    row.querySelectorAll("button[data-grid-mode]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.gridMode === currentMode);
    });
}

function buildSmartControls() {
    const row = document.createElement("div");
    row.id = "moran-smart-grid-controls";
    row.className = "moran-smart-grid-row";
    row.innerHTML = `
        <span style="color:#00ffcc;font-weight:bold;">智能网格：</span>
        <button type="button" data-grid-mode="masonry" title="按拓扑阶段从左到右分列，列内紧凑">🧩 紧凑分列</button>
        <button type="button" data-grid-mode="flow" title="严格按连线层级一列一阶段">📊 流程分列</button>
        <button type="button" data-grid-mode="matrix" title="固定行列严格对齐">🧱 工整矩阵</button>
        <select id="moran-smart-grid-cols" title="列数">
            <option value="auto">自动列数</option>
            <option value="2">2 列</option>
            <option value="3">3 列</option>
            <option value="4">4 列</option>
            <option value="5">5 列</option>
            <option value="6">6 列</option>
        </select>
        <button type="button" id="moran-smart-grid-undo" title="撤销上一次排版">↩ 撤销</button>
    `;

    row.addEventListener("pointerdown", e => e.stopPropagation());

    row.querySelectorAll("button[data-grid-mode]").forEach(btn => {
        btn.addEventListener("click", e => {
            e.preventDefault();
            e.stopPropagation();
            runSmartGridLayout(btn.dataset.gridMode);
        });
    });

    row.querySelector("#moran-smart-grid-undo").addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        undoSmartGrid();
    });

    updateSmartModeButtons();
    return row;
}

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
        if (el.querySelector("button")) return el;
    }
    return candidates[candidates.length - 1] || null;
}

function ensureSmartControls() {
    const panel = findPanel();
    if (!panel) return;

    const existing = panel.querySelector("#moran-smart-grid-controls");
    const anchor = panel.querySelector("#moran-snap-controls")
        || panel.querySelector(".moran-snap-row")
        || panel;

    if (!existing) {
        const row = buildSmartControls();
        if (anchor === panel) panel.appendChild(row);
        else anchor.parentElement?.insertBefore(row, anchor.nextSibling) || panel.appendChild(row);
    } else if (anchor && anchor !== panel && existing.parentElement !== anchor.parentElement) {
        anchor.parentElement?.insertBefore(existing, anchor.nextSibling);
    }
}

function hookGridButton() {
    if (document.__moranSmartGridHookedV2) return;
    document.__moranSmartGridHookedV2 = true;

    const intercept = e => {
        const btn = e.target?.closest?.("button");
        if (!btn || !isInsideMoranPanel(btn)) return;
        if (btn.closest("#moran-smart-grid-controls")) return;

        const text = (btn.textContent || "").replace(/\s+/g, "");
        if (!text.includes("网格排列")) return;

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        // 旧按钮接管为默认「紧凑分列」
        runSmartGridLayout("masonry");
    };

    document.addEventListener("pointerdown", intercept, true);
    document.addEventListener("mousedown", intercept, true);
    document.addEventListener("click", intercept, true);

    window.addEventListener("keydown", e => {
        if (e.altKey && (e.key === "z" || e.key === "Z")) {
            e.preventDefault();
            undoSmartGrid();
        }
    });
}

export function initSmartGrid() {
    if (initialized) return;
    initialized = true;

    ensureSmartStyle();
    hookGridButton();

    const bind = () => {
        ensureSmartControls();
    };
    bind();
    setInterval(bind, 800);

    window.MoranSmartGrid = {
        layout: runSmartGridLayout,
        masonry: () => runSmartGridLayout("masonry"),
        flow: () => runSmartGridLayout("flow"),
        matrix: () => runSmartGridLayout("matrix"),
        undo: undoSmartGrid,
    };
}