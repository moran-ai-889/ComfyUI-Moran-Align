import { app } from "../../../scripts/app.js";
import { initUI } from "./ui.js";
import { initColors } from "./color.js";
import { initAlign } from "./align.js";
import { initAutoGroup } from "./auto_group.js";
import { initGroupOps } from "./group_ops.js";
import { initGroupPatch } from "./group_patch.js";
import { initSnapGuides } from "./snap_guides.js";
import { initResizeHandles } from "./resize_handle.js";
import { initSmartGrid } from "./smart_grid.js";

// 关键：在模块加载时立刻打组框补丁，不能等 setup 的 800ms
try { initGroupPatch(); } catch (e) { console.error("🌌 initGroupPatch early:", e); }

app.registerExtension({
    name: "MoranGalaxy.FloatingUI",
    async setup() {
        // 再打一次兜底
        try { initGroupPatch(); } catch (e) {}

        setTimeout(() => {
            let panel = null;
            try { panel = initUI(); } catch (e) { console.error("🌌 initUI:", e); }
            if (panel) {
                try { initColors(panel); } catch (e) { console.error("🌌 initColors:", e); }
                try { initAlign(panel); } catch (e) { console.error("🌌 initAlign:", e); }
                try { initAutoGroup(panel); } catch (e) { console.error("🌌 initAutoGroup:", e); }
                try { initGroupOps(panel); } catch (e) { console.error("🌌 initGroupOps:", e); }
            }
            try { initResizeHandles(); } catch (e) { console.error("🌌 initResizeHandles:", e); }
            try { initSnapGuides(); } catch (e) { console.error("🔵 initSnapGuides:", e); } 
            try { initSmartGrid(); } catch (e) { console.error("🔵 initSmartGrid:", e); }
        }, 400);
    }
});