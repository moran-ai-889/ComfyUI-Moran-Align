import { measureTextWidth } from "./utils.js";

export function initGroupPatch() {
    const LG = window.LiteGraph;
    if (!LG || !LG.LGraphGroup) return setTimeout(initGroupPatch, 300);
    if (LG.LGraphGroup.prototype._moranPatched) return;
    LG.LGraphGroup.prototype._moranPatched = true;

    try {
        Object.defineProperty(LG.LGraphGroup.prototype, "titleHeight", {
            get() { return this._moranTitleHeight || (this.font_size || 20) * 1.4; },
            set(v) { this._moranTitleHeight = v; },
            configurable: true
        });
    } catch (_) {}

    LG.LGraphGroup.prototype.draw = function(canvas, ctx) {
        const fs = this.font_size || 20;
        const titleH = fs * 1.4;
        const pos = this._pos || this.pos;
        const sz = this._size || this.size;
        if (!pos || !sz) return;

        const x = pos[0], y = pos[1], h = sz[1];
        let w = sz[0];
        const color = this.color || "#3f789e";
        const isFrame = !!this._moranWorkflowFrame;
        const title = (this.title || "Group") + (this.pinned ? " 📌" : "");

        // 标题自动撑宽，不截断
        const titleW = measureTextWidth(title, `${fs}px Arial`);
        const needW = Math.ceil(10 + titleW + 10 + 16);
        if (w < needW) {
            w = needW;
            sz[0] = w;
            if (this.size) this.size[0] = w;
            if (this._size) this._size[0] = w;
            if (this._bounding) this._bounding[2] = w;
        }

        ctx.save();

        if (isFrame) {
            ctx.globalAlpha = 0.12 * canvas.editor_alpha;
            ctx.fillStyle = "#00ffcc";
            ctx.fillRect(x, y, w, h);

            ctx.globalAlpha = 0.85 * canvas.editor_alpha;
            ctx.strokeStyle = "rgba(0,255,204,0.75)";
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

        // 右下角三角
        ctx.beginPath();
        ctx.moveTo(x + w, y + h);
        ctx.lineTo(x + w - 40, y + h);
        ctx.lineTo(x + w, y + h - 40);
        ctx.fillStyle = "#00ffcc";
        ctx.fill();

        // 标题字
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

    const origSerialize = LG.LGraphGroup.prototype.serialize;
    LG.LGraphGroup.prototype.serialize = function() {
        const data = origSerialize.apply(this, arguments) || {};
        const pos = this._pos || this.pos;
        const sz = this._size || this.size;
        if (pos && sz) data.bounding = [pos[0], pos[1], sz[0], sz[1]];
        data.title = this.title;
        data.color = this.color;
        data.font_size = this.font_size || 20;
        if (this._moranWorkflowFrame) data._moranWorkflowFrame = true;
        if (this._moranAutoGroup) data._moranAutoGroup = true;
        return data;
    };

    const origConfigure = LG.LGraphGroup.prototype.configure;
    LG.LGraphGroup.prototype.configure = function(data) {
        try {
            if (data?.bounding && !Array.isArray(data.bounding) && typeof data.bounding === "object") {
                data = { ...data, bounding: [data.bounding[0]||0, data.bounding[1]||0, data.bounding[2]||140, data.bounding[3]||80] };
            }
            origConfigure.apply(this, arguments);
        } catch (_) {}
        if (data) {
            if (data.title) this.title = data.title;
            if (data.color) this.color = data.color;
            this.font_size = data.font_size ? Number(data.font_size) : 20;
            this._moranWorkflowFrame = !!data._moranWorkflowFrame;
            this._moranAutoGroup = !!data._moranAutoGroup;
            if (Array.isArray(data.bounding)) {
                if (this._bounding) {
                    this._bounding[0] = data.bounding[0];
                    this._bounding[1] = data.bounding[1];
                    this._bounding[2] = data.bounding[2];
                    this._bounding[3] = data.bounding[3];
                }
                if (this.pos) { this.pos[0] = data.bounding[0]; this.pos[1] = data.bounding[1]; }
                if (this.size) { this.size[0] = data.bounding[2]; this.size[1] = data.bounding[3]; }
            }
        }
    };
}