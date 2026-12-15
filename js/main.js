import { app } from "../../../scripts/app.js";
import { initUI } from "./ui.js";
import { initColors } from "./color.js";
import { initAlign } from "./align.js";
import { initAutoGroup } from "./auto_group.js";
import { initGroupOps } from "./group_ops.js";
import { initGroupPatch } from "./group_patch.js";
import { initResizeHandles } from "./resize_handle.js";

app.registerExtension({
    name: "MoranGalaxy.FloatingUI",
    async setup() {
        setTimeout(() => {
            const panel = initUI();
            initColors(panel);
            initAlign(panel);
            initAutoGroup(panel);
            initGroupOps(panel);
            initGroupPatch();
            initResizeHandles();
            console.log("🌌 墨染星河：模块化加载完成");
        }, 800);
    }
});