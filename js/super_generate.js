import { getGraph, isValidNode, inGroup, markDirty, toast } from "./utils.js";

let running = false;

// ===== 旁路渲染状态：不写入组框/工作流 JSON，不参与序列化 =====
const renderStates = new WeakMap();
let activeState = null;
let eventsHooked = false;
let clearTimer = null;
let submitWatchdog = null;

const SUCCESS_HOLD_MS = 4500;
const ERROR_HOLD_MS = 6500;
const INTERRUPTED_HOLD_MS = 2500;
const SUBMIT_WATCHDOG_MS = 30000;

function nowMs() {
    return (typeof performance !== "undefined" && performance.now)
        ? performance.now()
        : Date.now();
}

export function getRenderElapsed(state) {
    if (!state) return 0;
    const end = state.endTime || nowMs();
    return Math.max(0, (end - state.startTime) / 1000);
}

export function formatRenderDuration(state) {
    return getRenderElapsed(state).toFixed(1) + "s";
}

export function getRenderState(frame) {
    if (!frame) return activeState;
    if (renderStates.has(frame)) return renderStates.get(frame);
    if (activeState && activeState.frame === frame) return activeState;
    return null;
}

export function getActiveRenderState() {
    return activeState;
}

function createState(frame, targetNodes) {
    const targetIds = new Set(
        targetNodes.map(n => (n && n.id != null ? String(n.id) : "")).filter(Boolean)
    );
    const state = {
        frame,
        status: "submitting",
        startTime: nowMs(),
        execStartTime: null,
        endTime: null,
        total: targetIds.size,
        targetIds,
        completed: new Set(),
        started: new Set(),
        currentNodeId: null,
        currentStep: null,
        skipped: 0,
        promptId: null,
        error: null,
        message: "",
    };
    renderStates.set(frame, state);
    activeState = state;
    return state;
}

function clearStateAfter(state, ms) {
    if (!state) return;
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
        clearTimer = null;
        if (activeState === state) {
            activeState = null;
            markDirty();
        }
        if (state.frame && renderStates.get(state.frame) === state) {
            renderStates.delete(state.frame);
        }
    }, ms);
}

function clearSubmitWatchdog() {
    if (submitWatchdog) {
        clearTimeout(submitWatchdog);
        submitWatchdog = null;
    }
}

function startSubmitWatchdog(state) {
    clearSubmitWatchdog();
    submitWatchdog = setTimeout(() => {
        submitWatchdog = null;
        if (activeState === state && state.status === "submitting") {
            state.endTime = nowMs();
            state.status = "error";
            state.error = { message: "未收到执行事件（超时）" };
            state.message = formatRenderDuration(state);
            clearStateAfter(state, ERROR_HOLD_MS);
            markDirty();
        }
    }, SUBMIT_WATCHDOG_MS);
}

function hookExecutionEvents() {
    if (eventsHooked) return true;
    const api = (typeof app !== "undefined" && app?.api) || window.app?.api || window.api;
    if (!api || typeof api.addEventListener !== "function") return false;
    eventsHooked = true;

    const getDetail = e => (e && e.detail) || {};
    const getNodeId = d => d.node ?? d.node_id ?? d.display_node ?? d.displayNode;

    api.addEventListener("execution_start", e => {
        const state = activeState;
        if (!state || state.status === "success" || state.status === "error" || state.status === "interrupted") return;
        const d = getDetail(e);
        if (d.prompt_id && state.promptId && String(d.prompt_id) !== String(state.promptId)) return;
        if (!state.promptId && d.prompt_id) state.promptId = d.prompt_id;
        clearSubmitWatchdog();
        if (!state.execStartTime) state.execStartTime = nowMs();
        state.status = "running";
        markDirty();
    });

    api.addEventListener("executing", e => {
        const state = activeState;
        if (!state || (state.status !== "running" && state.status !== "submitting")) return;
        const d = getDetail(e);
        const nodeId = getNodeId(d);
        if (nodeId == null) return;
        const key = String(nodeId);
        if (!state.targetIds.has(key)) return;

        if (state.currentNodeId && state.currentNodeId !== key) {
            state.completed.add(state.currentNodeId);
        }
        state.currentNodeId = key;
        state.started.add(key);
        state.currentStep = null;
        state.status = "running";
        clearSubmitWatchdog();
    });

    api.addEventListener("progress", e => {
        const state = activeState;
        if (!state || state.status !== "running") return;
        const d = getDetail(e);
        if (d.value != null && d.max != null) {
            state.currentStep = {
                value: Number(d.value) || 0,
                max: Number(d.max) || 0,
            };
        }
    });

    api.addEventListener("executed", e => {
        const state = activeState;
        if (!state || state.status === "success" || state.status === "error" || state.status === "interrupted") return;
        const d = getDetail(e);
        const nodeId = getNodeId(d);
        if (nodeId == null) return;
        const key = String(nodeId);
        if (state.targetIds.has(key)) {
            state.completed.add(key);
            if (state.currentNodeId === key) state.currentNodeId = null;
        }
    });

    api.addEventListener("execution_success", e => {
        const state = activeState;
        if (!state || state.status === "success" || state.status === "error") return;
        const d = getDetail(e);
        if (d.prompt_id && state.promptId && String(d.prompt_id) !== String(state.promptId)) return;
        clearSubmitWatchdog();
        state.endTime = nowMs();
        state.currentNodeId = null;
        state.currentStep = null;
        state.status = "success";
        state.message = formatRenderDuration(state);
        markDirty();
        clearStateAfter(state, SUCCESS_HOLD_MS);
    });

    api.addEventListener("execution_error", e => {
        const state = activeState;
        if (!state || state.status === "success" || state.status === "error") return;
        const d = getDetail(e);
        if (d.prompt_id && state.promptId && String(d.prompt_id) !== String(state.promptId)) return;
        clearSubmitWatchdog();
        state.endTime = nowMs();
        state.status = "error";
        state.error = {
            nodeId: d.node_id ?? d.node ?? null,
            nodeType: d.node_type || "",
            message: d.exception_message || d.message || "执行失败",
        };
        state.message = formatRenderDuration(state);
        markDirty();
        clearStateAfter(state, ERROR_HOLD_MS);
    });

    api.addEventListener("execution_interrupted", e => {
        const state = activeState;
        if (!state || state.status === "success" || state.status === "error") return;
        clearSubmitWatchdog();
        state.endTime = nowMs();
        state.status = "interrupted";
        state.message = formatRenderDuration(state);
        markDirty();
        clearStateAfter(state, INTERRUPTED_HOLD_MS);
    });

    return true;
}

// 模块加载先尝试挂一次；若 app.api 尚未就绪，首次生图时会重试
hookExecutionEvents();

export async function triggerSuperGenerate(frame) {
    if (running) return toast("⚡ 正在生图中...");
    const active = getActiveRenderState();
    if (active && (active.status === "submitting" || active.status === "running")) {
        return toast("⚡ 正在渲染中...");
    }

    const graph = getGraph();
    if (!graph || !frame) return;

function getLinkOriginId(graph, linkId) {
    const links = graph?.links;
    if (!links || linkId == null) return null;
    const l = links.get
        ? links.get(linkId)
        : (Array.isArray(links)
            ? links.find(x => x && (x.id === linkId || x[0] === linkId))
            : links[linkId]);
    if (!l) return null;
    if (Array.isArray(l)) return l[1] ?? null;
    return l.origin_id ?? l.originId ?? null;
}

function collectTargetNodesWithUpstream(graph, frame) {
    const allNodes = graph._nodes || [];
    const byId = new Map();
    allNodes.forEach(n => {
        if (n && n.id != null) byId.set(String(n.id), n);
    });

    const seeds = allNodes.filter(n => isValidNode(n) && inGroup(n, frame));
    if (!seeds.length) return [];

    const targetSet = new Set(seeds);
    const queue = [...seeds];

    while (queue.length) {
        const cur = queue.pop();
        const inputs = cur.inputs || [];
        for (const inp of inputs) {
            const linkIds = [];
            if (inp.link != null) linkIds.push(inp.link);
            if (Array.isArray(inp.links)) linkIds.push(...inp.links);

            for (const lid of linkIds) {
                const originId = getLinkOriginId(graph, lid);
                if (originId == null) continue;
                const originNode = byId.get(String(originId)) || graph.getNodeById?.(originId);
                if (!originNode || !isValidNode(originNode)) continue;
                if (targetSet.has(originNode)) continue;
                targetSet.add(originNode);
                queue.push(originNode);
            }
        }
    }

    return Array.from(targetSet);
}

const targetNodes = collectTargetNodesWithUpstream(graph, frame);
if (!targetNodes.length) return toast("框内没有节点");

    const hooked = hookExecutionEvents();
    const state = createState(frame, targetNodes);
    startSubmitWatchdog(state);

    running = true;
    const saved = new Map();
    let skipped = 0;

    (graph._nodes || []).forEach(n => {
        if (!isValidNode(n)) return;
        const orig = typeof n.mode === "number" ? n.mode : 0;
        if (targetNodes.includes(n)) {
            if (orig !== 0) { saved.set(n, orig); n.mode = 0; }
        } else {
            if (orig !== 2 && orig !== 4) { saved.set(n, orig); n.mode = 2; skipped++; }
        }
    });

    state.skipped = skipped;
    markDirty();
    toast(`⚡ 超级生图：「${frame.title || "工作流"}」${skipped ? `（临时跳过 ${skipped} 个其他节点）` : ""}`);

    try {
        if (typeof app.queuePrompt === "function") {
            const res = await app.queuePrompt(0, 1);
            if (typeof res === "string" && !state.promptId) state.promptId = res;
            else if (res && typeof res === "object") {
                const pid = res.prompt_id || res.promptId;
                if (pid && !state.promptId) state.promptId = pid;
            }
        } else {
            document.getElementById("queue-button")?.click();
        }

        // 极端兼容：完全拿不到执行事件时，不让状态永远停在“提交中”
        if (!hooked && activeState === state && state.status === "submitting") {
            clearSubmitWatchdog();
            state.endTime = nowMs();
            state.status = "success";
            state.message = "已提交 · " + formatRenderDuration(state);
            clearStateAfter(state, 2500);
        }
    } catch (e) {
        console.error("超级生图失败", e);
        toast("❌ 生图失败");
        if (activeState === state && (state.status === "submitting" || state.status === "running")) {
            clearSubmitWatchdog();
            state.endTime = nowMs();
            state.status = "error";
            state.error = { message: e?.message || String(e) };
            state.message = formatRenderDuration(state);
            clearStateAfter(state, ERROR_HOLD_MS);
        }
    } finally {
        saved.forEach((m, n) => n.mode = m);
        running = false;
        markDirty();
    }
}