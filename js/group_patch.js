import { measureTextWidth } from "./utils.js";

function isMoranFrame(g) {
    return !!(g && (
        g._moranWorkflowFrame ||
        g.color === "#00ffcc" ||
        /超级生图框|独立工作流/.test(g.title || "")
    ));
}

export function applyGroupPatch() {
    const LG = window.LiteGraph;
    if (!LG || !LG.LGraphGroup) return false;
    const proto = LG.LGraphGroup.prototype;
    if (proto._moranPatchedV3) return true;
    proto._moranPatchedV3 = true;

    const origSerialize = proto.serialize;
    const origConfigure = proto.configure;

    try {
        Object.defineProperty(proto, "titleHeight", {
            get() {
                return (this.font_size || 20) * 1.4;
            },
            set(v) {
                // 兼容外部写入，不覆盖 font_size 计算
                if (v != null && !Number.isNaN(Number(v))) {
                    this.font_size = Math.max(8, Math.round(Number(v) / 1.4));
                }
            },
            configurable: true
        });
    } catch (_) {}

    proto.draw = function(canvas, ctx) {
        const fs = Number(this.font_size) || 20;
        const titleH = fs * 1.4;
        const pos = this._pos || this.pos;
        const sz = this._size || this.size;
        if (!pos || !sz) return;

        const x = pos[0], y = pos[1], h = sz[1];
        let w = sz[0];
        const color = this.color || "#3f789e";
        const isFrame = isMoranFrame(this);
        if (isFrame) this._moranWorkflowFrame = true;

        const title = (this.title || "Group") + (this.pinned ? " 📌" : "");

        // 标题自动撑宽并同步 _bounding，防止截断
        const titleW = measureTextWidth(title, `${fs}px Arial`);
        const needW = Math.ceil(12 + titleW + 12);
        if (w < needW) {
            w = needW;
            if (this.size) this.size[0] = w;
            if (this._bounding) this._bounding[2] = w;
        }

        ctx.save();

        if (isFrame) {
            ctx.globalAlpha = 0.12 * canvas.editor_alpha;
            ctx.fillStyle = "#00ffcc";
            ctx.fillRect(x, y, w, h);

            ctx.globalAlpha = 0.85 * canvas.editor_alpha;
            ctx.strokeStyle = "rgba(0,255,204,0.78)";
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 5]);
            ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
            ctx.setLineDash([]);
        } else {
            ctx.globalAlpha = 0.25 * canvas.editor_alpha;
            ctx.fillStyle = color;
            ctx.strokeStyle = color;
            ctx.beginPath(); ctx.rect(x + 0.5, y + 0.5, w, titleH); ctx.fill();
            ctx.beginPath(); ctx.rect(x + 0.5, y + 0.5, w, h); ctx.fill();
            ctx.globalAlpha = canvas.editor_alpha;
            ctx.stroke();
        }

        // 右下角视觉三角
        ctx.beginPath();
        ctx.moveTo(x + w, y + h);
        ctx.lineTo(x + w - 40, y + h);
        ctx.lineTo(x + w, y + h - 40);
        ctx.fillStyle = "#00ffcc";
        ctx.fill();

        // 标题
        ctx.font = `${fs}px Arial`;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = isFrame ? "#00ffcc" : "#FFF";
        ctx.fillText(title, x + 10, y + fs * 0.95);

        if (this.selected || this.is_selected) {
            ctx.strokeStyle = "#FFF";
            ctx.lineWidth = 1;
            ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
        }

        ctx.restore();
    };

    proto.serialize = function() {
        let data = {};
        try {
            data = origSerialize ? (origSerialize.apply(this, arguments) || {}) : {};
        } catch (_) {}

        const pos = this._pos || this.pos;
        const sz = this._size || this.size;

        if (this._bounding) {
            data.bounding = Array.from(this._bounding);
        } else if (pos && sz) {
            data.bounding = [pos[0], pos[1], sz[0], sz[1]];
        }

        data.title = this.title;
        data.color = this.color;
        data.font_size = Number(this.font_size) || 20;

        if (isMoranFrame(this)) data._moranWorkflowFrame = true;
        if (this._moranAutoGroup) data._moranAutoGroup = true;

        return data;
    };

    proto.configure = function(data) {
        try {
            if (origConfigure) origConfigure.apply(this, arguments);
        } catch (_) {}

        if (!data) return;

        if (Array.isArray(data.bounding)) {
            if (this._bounding) {
                for (let i = 0; i < 4; i++) {
                    if (data.bounding[i] != null) this._bounding[i] = data.bounding[i];
                }
            }
            const pos = this.pos || this._pos;
            const sz = this.size || this._size;
            if (pos) { pos[0] = data.bounding[0]; pos[1] = data.bounding[1]; }
            if (sz) { sz[0] = data.bounding[2]; sz[1] = data.bounding[3]; }
        }

        if (data.title) this.title = data.title;
        if (data.color) this.color = data.color;

        // 关键：必须再写一次 font_size，防止原生 configure 忽略/重置
        if (data.font_size != null && !Number.isNaN(Number(data.font_size))) {
            this.font_size = Number(data.font_size);
        }

        this._moranWorkflowFrame = !!(data._moranWorkflowFrame || isMoranFrame(this));
        this._moranAutoGroup = !!data._moranAutoGroup;
    };

    return true;
}

export function restoreGroupFontSizes() {
    const graph = app.canvas?.graph || app.graph;
    if (!graph?._groups) return;
    graph._groups.forEach(g => {
        if (isMoranFrame(g)) g._moranWorkflowFrame = true;
    });
    reorderFramesToBottom(graph);
}

// 层级置底兜底：组框命中按 _groups 逆序遍历（末尾先命中）。把外层生图框排到数组最前，
// 内部分组小框留在末尾，保证小框优先被点选、拉伸手柄正常出现；小框之间相对顺序保持不变。
function reorderFramesToBottom(graph) {
    if (!Array.isArray(graph?._groups)) return;
    const frames = graph._groups.filter(g => g._moranWorkflowFrame);
    const rest = graph._groups.filter(g => !g._moranWorkflowFrame);
    if (frames.length) graph._groups = [...frames, ...rest];
}

export function initGroupPatch() {
    if (applyGroupPatch()) {
        hookLoadGraphData();
        return;
    }

    let tries = 0;
    const timer = setInterval(() => {
        if (applyGroupPatch()) {
            clearInterval(timer);
            hookLoadGraphData();
        } else if (++tries > 300) {
            clearInterval(timer);
        }
    }, 10);
}

function hookLoadGraphData() {
    if (!app?.loadGraphData || app.loadGraphData.__moranHooked) return;
    app.loadGraphData.__moranHooked = true;

    const origLoad = app.loadGraphData.bind(app);
    app.loadGraphData = async function(graphData, ...args) {
        applyGroupPatch();
        const result = await origLoad(graphData, ...args);
        // 加载后再兜底一次
        try {
            const groups = graphData?.groups;
            const cur = app.canvas?.graph || app.graph;
            if (Array.isArray(groups) && cur?._groups) {
                cur._groups.forEach((g, idx) => {
                    const src = groups[idx];
                    if (src && src.font_size != null) {
                        g.font_size = Number(src.font_size);
                    }
                    if (src && src._moranWorkflowFrame) g._moranWorkflowFrame = true;
                });
            }
            restoreGroupFontSizes();
            app.canvas?.setDirty?.(true, true);
        } catch (_) {}
        return result;
    };
}