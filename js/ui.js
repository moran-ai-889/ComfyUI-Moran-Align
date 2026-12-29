import { getIconHTML } from "./config.js";
import { injectStyles } from "./styles.js";

export function initUI() {
    if (document.getElementById("moran-floating-btn")) return document.getElementById("moran-floating-panel");
    injectStyles();

    const btn = document.createElement("div");
    btn.id = "moran-floating-btn"; btn.title = "墨染星河";
    const panel = document.createElement("div");
    panel.id = "moran-floating-panel";

    panel.innerHTML = `
        <div class="mr-close" id="moran-close">✖</div>
        <div class="mr-tabs">
            <button class="mr-tab-btn active" data-tab="colors">🎨 预设颜色</button>
            <button class="mr-tab-btn" data-tab="align">📐 对齐排版</button>
            <button class="mr-tab-btn" data-tab="group">📦 组框控制</button>
        </div>

        <div class="mr-tab-content active" data-tab-content="colors">
            <div class="mr-sec" style="border:none;padding-bottom:0;">
                <div class="mr-sec-t">🎨 传统国风预设色</div>
                <div class="mr-color-scroll-area" id="moran-color-area"></div>
                <div style="margin-top:8px;display:flex;align-items:center;gap:8px;">
                    <span>透明度</span>
                    <input type="range" id="moran-alpha" min="0" max="100" value="100" style="flex:1;accent-color:#00ffcc;">
                    <span id="moran-alpha-val" style="width:35px;text-align:right;color:#00ffcc;">100%</span>
                </div>
            </div>
        </div>

        <div class="mr-tab-content" data-tab-content="align">
            <div class="mr-sec">
                <div class="mr-sec-t">🤖 智能自动识别分组</div>
                <div class="mr-grid">
                    <button class="mr-btn mr-btn-wide mr-auto-btn" id="mr-auto-selected">🤖 选中节点自动分组</button>
                    <button class="mr-btn mr-btn-wide mr-auto-btn" id="mr-auto-all">🌐 全图自动分组排版</button>
                </div>
            </div>
            <div class="mr-sec">
                <div class="mr-sec-t">📐 智能对齐与分布</div>
                <div class="mr-grid">
                    <button class="mr-btn" data-align="left">${getIconHTML("left.svg", "⬅")}左对齐</button>
                    <button class="mr-btn" data-align="center-h">${getIconHTML("width-center.svg", "↔")}水平居中</button>
                    <button class="mr-btn" data-align="right">${getIconHTML("right.svg", "➡")}右对齐</button>
                    <button class="mr-btn" data-align="dist-h">${getIconHTML("horizontal-flow.svg", "⇹")}左右等距</button>
                    <button class="mr-btn" data-align="top">${getIconHTML("top.svg", "⬆")}顶对齐</button>
                    <button class="mr-btn" data-align="center-v">${getIconHTML("height-center.svg", "↕")}垂直居中</button>
                    <button class="mr-btn" data-align="bottom">${getIconHTML("bottom.svg", "⬇")}底对齐</button>
                    <button class="mr-btn" data-align="dist-v">${getIconHTML("vertical-flow.svg", "⇳")}上下等距</button>
                </div>
                <div class="mr-grid" style="margin-top:6px;">
                    <button class="mr-btn mr-btn-wide" data-align="flow-h">⇉ 横向一行</button>
                    <button class="mr-btn mr-btn-wide" data-align="flow-v">⇊ 纵向一列</button>
                </div>
            </div>
            <div class="mr-sec">
                <div class="mr-sec-t">📏 尺寸与排列</div>
                <div class="mr-grid">
                    <button class="mr-btn" data-align="same-w">${getIconHTML("width-max.svg", "⬌")}等宽</button>
                    <button class="mr-btn" data-align="same-h">${getIconHTML("height-max.svg", "⬍")}等高</button>
                    <button class="mr-btn" data-align="same-size">${getIconHTML("size-max.svg", "⛶")}等大</button>
                    <button class="mr-btn" onclick="window.gridLayout()">${getIconHTML("collapse.svg", "▦")}网格排列</button>
                </div>
            </div>
        </div>

        <div class="mr-tab-content" data-tab-content="group">
            <div class="mr-sec" style="background:#2a1a2a;padding:8px;border-radius:6px;border:1px solid #553355;">
                <div class="mr-sec-t" style="color:#ff99ff;margin-bottom:6px;">🔠 组标题字号</div>
                <div class="mr-grid">
                    <button class="mr-btn mr-font-btn" data-fontsize="24">默认</button>
                    <button class="mr-btn mr-font-btn" data-fontsize="60">大</button>
                    <button class="mr-btn mr-font-btn" data-fontsize="80">超大</button>
                    <button class="mr-btn mr-font-btn" data-fontsize="120">巨无霸</button>
                </div>
            </div>
            <div class="mr-sec">
                <div class="mr-sec-t">📦 智能组框控制</div>
                <div class="mr-grid">
                    <button class="mr-btn mr-btn-wide" id="mr-group-create">📦 创建组框</button>
                    <button class="mr-btn mr-btn-wide" id="mr-group-compact">🗜️ 组内收缩</button>
                    <button class="mr-btn mr-btn-full mr-auto-btn" id="mr-group-super">⚡ 设为独立生图框</button>
                    <button class="mr-btn mr-btn-full" id="mr-group-mute" style="color:#ff5555">🔇 整组静音</button>
                    <button class="mr-btn mr-btn-full" id="mr-group-bypass" style="color:#ffaa00">⏭️ 整组旁路</button>
                </div>
            </div>
        </div>

        <div class="mr-close-cfg" style="margin-top:10px;padding-top:10px;border-top:1px solid #2a3a3a;">
            <label for="mr-close-on-canvas" style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:#9adfd0;user-select:none;">
                <input type="checkbox" id="mr-close-on-canvas" style="width:15px;height:15px;margin:0;accent-color:#00ffcc;cursor:pointer;">
                <span>单击桌面空白处自动收起面板</span>
            </label>
        </div>
    `;

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    // 关键：点击面板不冒泡到画布，防止清空选中组
    panel.addEventListener("pointerdown", e => e.stopPropagation());

    const syncOpen = () => btn.classList.toggle("moran-open", panel.classList.contains("show"));
    btn.onclick = () => { panel.classList.toggle("show"); syncOpen(); };
    document.getElementById("moran-close").onclick = () => { panel.classList.remove("show"); syncOpen(); };

    // 「单击桌面是否自动收起」开关：记在浏览器本地，默认开启（保持原来的手感）
    const CLOSE_KEY = "moran_align_close_on_canvas";
    const closeCb = document.getElementById("mr-close-on-canvas");
    if (closeCb) {
        let on = true;
        try {
            const v = localStorage.getItem(CLOSE_KEY);
            if (v !== null) on = v !== "0";
        } catch (e) {}
        closeCb.checked = on;
        closeCb.addEventListener("change", () => {
            try { localStorage.setItem(CLOSE_KEY, closeCb.checked ? "1" : "0"); } catch (e) {}
        });
    }

    const tabBtns = panel.querySelectorAll(".mr-tab-btn");
    const tabContents = panel.querySelectorAll(".mr-tab-content");
    tabBtns.forEach(tb => tb.onclick = () => {
        tabBtns.forEach(b => b.classList.remove("active"));
        tabContents.forEach(c => c.classList.remove("active"));
        tb.classList.add("active");
        panel.querySelector(`.mr-tab-content[data-tab-content="${tb.dataset.tab}"]`)?.classList.add("active");
    });

    return panel;
}