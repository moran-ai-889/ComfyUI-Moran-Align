export function injectStyles() {
    if (document.getElementById("moran-ui-styles")) return;

    const style = document.createElement("style");
    style.id = "moran-ui-styles";
    style.textContent = `
        #moran-floating-btn {
            position: fixed; right: 22px; bottom: 96px; width: 48px; height: 48px;
            border-radius: 50%; background: radial-gradient(circle at 30% 30%, #1c3a3c, #0d171a 75%);
            border: 1.5px solid #00ffcc; color: #00ffcc; font-size: 0;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; z-index: 99999;
            box-shadow: 0 6px 20px rgba(0,0,0,0.55), 0 0 14px rgba(0,255,204,0.35);
            transition: transform 0.2s, box-shadow 0.2s;
        }
        #moran-floating-btn::before {
            content: ""; width: 22px; height: 22px; display: block;
            background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2300ffcc' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 2a10 10 0 1 0 10 10'/%3E%3Cpath d='M12 6a6 6 0 1 0 6 6'/%3E%3Ccircle cx='12' cy='12' r='2' fill='%2300ffcc'/%3E%3C/svg%3E") center/contain no-repeat;
        }
        #moran-floating-btn:hover { transform: scale(1.08) translateY(-1px); box-shadow: 0 8px 24px rgba(0,0,0,0.65), 0 0 22px rgba(0,255,204,0.65); }
        #moran-floating-btn.moran-open { border-color: #66ffea; box-shadow: 0 0 0 4px rgba(0,255,204,0.16), 0 0 24px rgba(0,255,204,0.75); }

        #moran-floating-panel {
            position: fixed; right: 86px; bottom: 76px; width: 392px; max-height: 85vh;
            overflow-y: auto; padding: 14px 16px 16px; z-index: 99999; display: none;
            background: rgba(20, 22, 26, 0.94); backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px); color: #ddd;
            border: 1px solid rgba(0, 255, 204, 0.28); border-radius: 14px;
            box-shadow: 0 14px 38px rgba(0, 0, 0, 0.68), inset 0 0 0 1px rgba(255,255,255,0.04);
            font-family: system-ui, sans-serif; font-size: 12px;
        }
        #moran-floating-panel::-webkit-scrollbar { width: 6px; }
        #moran-floating-panel::-webkit-scrollbar-thumb { background: #444; border-radius: 3px; }
        #moran-floating-panel.show { display: block; }

        .mr-tabs { display: flex; align-items: center; gap: 8px; padding: 0 34px 10px 0; margin-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.08); }
        .mr-tab-btn { flex: 1; padding: 9px 6px; border-radius: 9px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); color: #b8c0c8; cursor: pointer; font-size: 12px; font-weight: bold; transition: all 0.18s; }
        .mr-tab-btn:hover { background: rgba(0,255,204,0.08); color: #e6fffb; border-color: rgba(0,255,204,0.35); }
        .mr-tab-btn.active { background: linear-gradient(135deg, rgba(0,255,204,0.18), rgba(0,140,255,0.12)); border-color: #00ffcc; color: #00ffcc; box-shadow: 0 0 12px rgba(0,255,204,0.18); }

        #moran-floating-panel .mr-close {
            position: absolute; top: 17px; right: 13px; width: 24px; height: 24px; border-radius: 50%;
            background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #9aa4ad;
            display: flex; align-items: center; justify-content: center; font-size: 12px; cursor: pointer;
            transition: all 0.2s; z-index: 10;
        }
        #moran-floating-panel .mr-close:hover { background: rgba(255,80,80,0.22); border-color: rgba(255,80,80,0.55); color: #ff6b6b; transform: rotate(90deg); }

        .mr-tab-content { display: none; }
        .mr-tab-content.active { display: block; }
        .mr-sec { margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.06); }
        .mr-sec:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
        .mr-sec-t { font-weight: bold; margin-bottom: 8px; color: #00ffcc; display: flex; justify-content: space-between; align-items: center; letter-spacing: 0.3px; }

        .mr-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
        .mr-btn { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09); color: #ccc; padding: 6px; cursor: pointer; border-radius: 8px; text-align: center; font-size: 11px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; transition: all 0.18s; height: 48px; }
        .mr-btn:hover { background: rgba(0,255,204,0.1); border-color: #00ffcc; color: #fff; transform: translateY(-1px); }
        .mr-btn img { width: 18px; height: 18px; opacity: 0.7; filter: invert(1); }
        .mr-btn:hover img { opacity: 1; filter: drop-shadow(0 0 2px #00ffcc) invert(1); }
        .mr-btn-wide { grid-column: span 2; height: 34px; flex-direction: row; }
        .mr-btn-full { grid-column: span 4; height: 36px; flex-direction: row; }
        .mr-switch { cursor: pointer; color: #00ffcc; }
        .mr-font-btn { background: #332233; border-color: #553355; color: #ff99ff; }
        .mr-font-btn:hover { background: #442244; border-color: #ff99ff; color: #fff; }
        .mr-auto-btn { background: #1e3a2f; border-color: #2ecc71; color: #7bed9f; font-weight: bold; }
        .mr-auto-btn:hover { background: #285040; border-color: #00ffcc; color: #fff; }

        .mr-color-scroll-area { max-height: 340px; overflow-y: auto; border: 1px solid #333; border-radius: 4px; padding: 6px 8px; background: #151515; }
        .mr-color-scroll-area::-webkit-scrollbar { width: 4px; }
        .mr-color-scroll-area::-webkit-scrollbar-thumb { background: #444; border-radius: 2px; }
        .mr-color-group { padding: 4px 0; border-bottom: 1px solid #222; }
        .mr-color-group:last-child { border-bottom: none; }
        .mr-group-title { font-size: 11px; color: #00ffcc; margin-bottom: 4px; font-weight: bold; }
        .mr-color-swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px; }
        .mr-swatch { width: 100%; height: 26px; border-radius: 3px; border: 1px solid #444; cursor: pointer; transition: transform 0.1s; }
        .mr-swatch:hover { transform: scale(1.12); border-color: #fff; box-shadow: 0 0 8px rgba(255,255,255,0.6); }

        .moran-resize-handle {
            position: fixed; width: 34px; height: 34px; display: none;
            align-items: center; justify-content: center;
            background: rgba(20, 45, 45, 0.92); border: 2px solid #00ffcc; border-radius: 8px;
            color: #00ffcc; font-size: 20px; font-weight: bold; cursor: nwse-resize;
            z-index: 100000; box-shadow: 0 0 12px rgba(0,255,204,0.55);
            user-select: none; touch-action: none; transition: transform 0.1s, background 0.1s;
        }
        .moran-resize-handle:hover { transform: scale(1.12); background: #00ffcc; color: #082020; }
        .moran-resize-handle.left { cursor: nesw-resize; }
        .moran-resize-handle.active { background: #00ffcc; color: #082020; transform: scale(1.15); }

        #moran-toast {
            position: fixed; left: 50%; top: 20px; transform: translateX(-50%);
            background: #1f3a3a; color: #00ffcc; border: 1px solid #00ffcc;
            padding: 8px 16px; border-radius: 6px; z-index: 100001; font-size: 13px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.6); transition: opacity 0.3s;
            opacity: 0; pointer-events: none; font-family: system-ui, sans-serif;
        }
    `;
    document.head.appendChild(style);
}