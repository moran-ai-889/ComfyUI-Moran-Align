export function initGroupPatch() {
    const LG = window.LiteGraph;
    if (!LG || !LG.LGraphGroup) {
        setTimeout(initGroupPatch, 300);
        return;
    }
    if (LG.LGraphGroup.prototype._moranSafePatched) return;
    LG.LGraphGroup.prototype._moranSafePatched = true;

    try {
        Object.defineProperty(LG.LGraphGroup.prototype, "titleHeight", {
            get() { return (this.font_size || 20) * 1.4; },
            configurable: true
        });
    } catch (_) {}

    LG.LGraphGroup.prototype.draw = function(canvas, ctx) {
        const fontSize = this.font_size || 20;
        const titleH = fontSize * 1.4;
        const pos = this._pos || this.pos;
        const sizeArr = this._size || this.size;
        if (!pos || !sizeArr) return;

        const x = pos[0], y = pos[1], w = sizeArr[0], h = sizeArr[1];
        const color = this.color || "#3f789e";

        ctx.save();

        ctx.globalAlpha = 0.25 * canvas.editor_alpha;
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.rect(x + 0.5, y + 0.5, w, titleH);
        ctx.fill();

        ctx.beginPath();
        ctx.rect(x + 0.5, y + 0.5, w, h);
        ctx.fill();

        ctx.globalAlpha = canvas.editor_alpha;
        ctx.stroke();

        // 右下角视觉大三角
        ctx.beginPath();
        ctx.moveTo(x + w, y + h);
        ctx.lineTo(x + w - 40, y + h);
        ctx.lineTo(x + w, y + h - 40);
        ctx.fillStyle = "#00ffcc";
        ctx.fill();

        ctx.font = `${fontSize}px Arial`;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#FFF";
        ctx.fillText(this.title + (this.pinned ? "📌" : ""), x + 10, y + fontSize * 0.95);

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
        data.font_size = this.font_size || 20;
        return data;
    };

    const origConfigure = LG.LGraphGroup.prototype.configure;
    LG.LGraphGroup.prototype.configure = function(data) {
        origConfigure.apply(this, arguments);
        this.font_size = (data && data.font_size) ? data.font_size : 20;
    };
}