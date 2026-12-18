import { getGraph, isValidNode, inGroup, markDirty, toast } from "./utils.js";

let running = false;

export async function triggerSuperGenerate(frame) {
    if (running) return toast("⚡ 正在生图中...");
    const graph = getGraph();
    if (!graph || !frame) return;

    const targetNodes = (graph._nodes || []).filter(n => isValidNode(n) && inGroup(n, frame));
    if (!targetNodes.length) return toast("框内没有节点");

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

    markDirty();
    toast(`⚡ 超级生图：「${frame.title || "工作流"}」${skipped ? `（临时跳过 ${skipped} 个其他节点）` : ""}`);

    try {
        if (typeof app.queuePrompt === "function") await app.queuePrompt(0, 1);
        else document.getElementById("queue-button")?.click();
    } catch (e) {
        console.error("超级生图失败", e);
        toast("❌ 生图失败");
    } finally {
        saved.forEach((m, n) => n.mode = m);
        running = false;
        markDirty();
    }
}