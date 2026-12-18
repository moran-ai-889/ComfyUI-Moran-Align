import "./js/main.js";

const ICON_BASE = new URL("./icons/", import.meta.url).href;

const COLOR_GROUPS = [
    ["🌿 绿", ["#789262","#4A6A59","#7A8B7B","#C2D1B3","#3A5F60","#2D6A4F"]],
    ["🌊 蓝", ["#425066","#2E4A62","#2A6F97","#5D8CA8","#385A7C","#4B5CC4"]],
    ["🌸 红", ["#B565E0","#A782A1","#9D2933","#FF461F","#6C3352","#C04851"]],
    ["🌻 黄", ["#A0522D","#D9B611","#DAA520","#F0C239","#CA6924","#E6A23C"]],
    ["🌑 灰", ["#2B2B2B","#7E8C8D","#D6ECF0","#999999","#3D3B4F","#E0E0E0"]]
];

function getGraph(){ return app.canvas?.graph || app.graph || null; }
function validNode(n){ return !!(n && n.pos && n.size && Number.isFinite(n.pos[0]) && Number.isFinite(n.pos[1]) && Number.isFinite(n.size[0]) && Number.isFinite(n.size[1])); }
function isGroup(g){ return !!(g && g.pos && g.size && (g.constructor?.name === "LGraphGroup" || typeof g.recomputeInsideNodes === "function")); }
function inGroup(n,g){ const x=n.pos[0]+n.size[0]/2, y=n.pos[1]+n.size[1]/2; return x>=g.pos[0]&&x<=g.pos[0]+g.size[0]&&y>=g.pos[1]&&y<=g.pos[1]+g.size[1]; }
function dirty(){ app.canvas?.setDirty?.(true,true); app.graph?.setDirtyCanvas?.(true,true); }
function toast(msg){ let t=document.getElementById("moran-toast"); if(!t){ t=document.createElement("div"); t.id="moran-toast"; document.body.appendChild(t);} t.textContent=msg; t.style.opacity="1"; clearTimeout(t._t); t._t=setTimeout(()=>t.style.opacity="0",2400); }
function hexRgba(hex,a){ return `rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},${a})`; }
function darken(hex,p){ const r=Math.floor(parseInt(hex.slice(1,3),16)*(1-p)),g=Math.floor(parseInt(hex.slice(3,5),16)*(1-p)),b=Math.floor(parseInt(hex.slice(5,7),16)*(1-p)); return "#"+[r,g,b].map(v=>v.toString(16).padStart(2,"0")).join(""); }

function selectedGroups(){
    const graph=getGraph(); if(!graph||!Array.isArray(graph._groups)) return [];
    const res=new Set(graph._groups.filter(g=>g&&(g.selected||g.is_selected||app.canvas?.selected_group===g)));
    if(res.size===0 && app.canvas?.selectedItems){
        app.canvas.selectedItems.forEach(it=>{ if(isGroup(it)) res.add(it); });
    }
    return Array.from(res);
}
function selectedNodes(){
    const graph=getGraph(); if(!graph) return [];
    const res=new Set();
    if(app.canvas?.selectedItems){
        app.canvas.selectedItems.forEach(it=>{
            if(isGroup(it)) (graph._nodes||[]).forEach(n=>{ if(validNode(n)&&inGroup(n,it)) res.add(n); });
            else if(validNode(it)) res.add(it);
        });
    }
    if(res.size===0 && app.canvas?.selected_nodes) Object.values(app.canvas.selected_nodes).forEach(n=>{ if(validNode(n)) res.add(n); });
    if(res.size===0) (graph._nodes||[]).forEach(n=>{ if(validNode(n)&&(n.selected||n.is_selected)) res.add(n); });
    return Array.from(res);
}

function setBounds(g,x,y,w,h){
    g.pos[0]=x; g.pos[1]=y; g.size[0]=w; g.size[1]=h;
    if(g._pos){ g._pos[0]=x; g._pos[1]=y; }
    if(g._size){ g._size[0]=w; g._size[1]=h; }
    if(g._bounding){ g._bounding[0]=x; g._bounding[1]=y; g._bounding[2]=w; g._bounding[3]=h; }
}

function patchGroup(){
    const LG=window.LiteGraph;
    if(!LG||!LG.LGraphGroup) return setTimeout(patchGroup,300);
    if(LG.LGraphGroup.prototype._moranSinglePatched) return;
    LG.LGraphGroup.prototype._moranSinglePatched=true;

    try{
        Object.defineProperty(LG.LGraphGroup.prototype,"titleHeight",{
            get(){ return (this.font_size||20)*1.4; },
            set(v){ this._moranTitleHeight=v; },
            configurable:true
        });
    }catch(_){}

    LG.LGraphGroup.prototype.draw=function(canvas,ctx){
        const fs=this.font_size||20, th=fs*1.4;
        const pos=this._pos||this.pos, sz=this._size||this.size;
        if(!pos||!sz) return;
        const x=pos[0], y=pos[1], h=sz[1]; let w=sz[0];
        const color=this.color||"#3f789e";
        const frame=!!this._moranWorkflowFrame;
        const title=(this.title||"Group")+(this.pinned?" 📌":"");

        // 粗略自动撑宽防截断
        const needW=Math.ceil(20+title.length*fs*0.75);
        if(w<needW){ w=needW; sz[0]=w; if(this._bounding) this._bounding[2]=w; }

        ctx.save();
        if(frame){
            ctx.globalAlpha=0.12*canvas.editor_alpha; ctx.fillStyle="#00ffcc"; ctx.fillRect(x,y,w,h);
            ctx.globalAlpha=0.85*canvas.editor_alpha; ctx.strokeStyle="#00ffcc"; ctx.lineWidth=2; ctx.setLineDash([8,5]); ctx.strokeRect(x+1,y+1,w-2,h-2); ctx.setLineDash([]);
        }else{
            ctx.globalAlpha=0.25*canvas.editor_alpha; ctx.fillStyle=color; ctx.strokeStyle=color;
            ctx.beginPath(); ctx.rect(x+0.5,y+0.5,w,th); ctx.fill();
            ctx.beginPath(); ctx.rect(x+0.5,y+0.5,w,h); ctx.fill();
            ctx.globalAlpha=canvas.editor_alpha; ctx.stroke();
        }
        // 右下角大三角
        ctx.beginPath(); ctx.moveTo(x+w,y+h); ctx.lineTo(x+w-40,y+h); ctx.lineTo(x+w,y+h-40);
        ctx.fillStyle="#00ffcc"; ctx.fill();

        ctx.font=`${fs}px Arial`; ctx.textAlign="left"; ctx.textBaseline="alphabetic";
        ctx.fillStyle=frame?"#00ffcc":"#FFF"; ctx.fillText(title,x+10,y+fs*0.95);

        if(this.selected||this.is_selected){ ctx.strokeStyle="#FFF"; ctx.lineWidth=1; ctx.strokeRect(x-2,y-2,w+4,h+4); }
        ctx.restore();
    };

    const s=LG.LGraphGroup.prototype.serialize;
    LG.LGraphGroup.prototype.serialize=function(){
        const d=s.apply(this,arguments)||{};
        d.title=this.title; d.color=this.color; d.font_size=this.font_size||20;
        if(this._moranWorkflowFrame) d._moranWorkflowFrame=true;
        return d;
    };
    const c=LG.LGraphGroup.prototype.configure;
    LG.LGraphGroup.prototype.configure=function(d){
        c.apply(this,arguments);
        if(d){ if(d.title) this.title=d.title; if(d.font_size) this.font_size=Number(d.font_size); this._moranWorkflowFrame=!!d._moranWorkflowFrame; }
    };
}

function makeUI(){
    if(document.getElementById("moran-floating-btn")) return;
    const st=document.createElement("style");
    st.textContent=`
      #moran-floating-btn{position:fixed;right:22px;bottom:96px;width:48px;height:48px;border-radius:50%;background:radial-gradient(circle at 30% 30%,#1c3a3c,#0d171a 75%);border:1.5px solid #00ffcc;color:#00ffcc;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:99999;box-shadow:0 0 14px rgba(0,255,204,.45);font-size:22px}
      #moran-floating-panel{position:fixed;right:84px;bottom:80px;width:380px;max-height:85vh;overflow:auto;padding:14px;border-radius:12px;background:rgba(20,22,26,.95);border:1px solid rgba(0,255,204,.3);color:#ddd;display:none;z-index:99999;font:12px system-ui}
      #moran-floating-panel.show{display:block}
      .mr-close{float:right;cursor:pointer;color:#999}
      .mr-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:6px}
      .mr-btn{background:#252525;border:1px solid #3a3a3a;color:#ccc;padding:6px;border-radius:6px;cursor:pointer;font-size:11px;min-height:34px}
      .mr-btn:hover{border-color:#00ffcc;color:#fff}
      .mr-sec{margin-bottom:12px;border-bottom:1px solid #2a2a2a;padding-bottom:10px}
      .mr-t{color:#00ffcc;font-weight:bold;margin-bottom:6px}
      .mr-swatches{display:grid;grid-template-columns:repeat(6,1fr);gap:5px;margin:4px 0}
      .mr-sw{height:24px;border-radius:3px;cursor:pointer;border:1px solid #444}
      #moran-super-gen-btn{position:fixed;display:none;padding:6px 12px;border-radius:999px;background:#00ffcc;color:#041f1a;font-weight:bold;border:1px solid #fff;cursor:pointer;z-index:100001;box-shadow:0 0 16px rgba(0,255,204,.6)}
      .moran-resize-handle{position:fixed;width:32px;height:32px;display:none;align-items:center;justify-content:center;background:rgba(20,45,45,.92);border:2px solid #00ffcc;border-radius:8px;color:#00ffcc;cursor:nwse-resize;z-index:100000;user-select:none}
      .moran-resize-handle.left{cursor:nesw-resize}
    `;
    document.head.appendChild(st);

    const btn=document.createElement("div"); btn.id="moran-floating-btn"; btn.textContent="🌌"; btn.title="墨染星河";
    const panel=document.createElement("div"); panel.id="moran-floating-panel";
    panel.innerHTML=`
      <div class="mr-close" id="moran-close">✖</div>
      <div class="mr-sec"><div class="mr-t">🎨 国风预设色</div><div id="moran-colors"></div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span>透明度</span><input id="moran-alpha" type="range" min="0" max="100" value="100" style="flex:1"><span id="moran-alpha-val">100%</span></div>
      </div>
      <div class="mr-sec"><div class="mr-t">📐 对齐排版</div>
        <div class="mr-grid">
          <button class="mr-btn" data-a="left">左对齐</button><button class="mr-btn" data-a="center-h">水平居中</button><button class="mr-btn" data-a="right">右对齐</button><button class="mr-btn" data-a="dist-h">左右等距</button>
          <button class="mr-btn" data-a="top">顶对齐</button><button class="mr-btn" data-a="center-v">垂直居中</button><button class="mr-btn" data-a="bottom">底对齐</button><button class="mr-btn" data-a="dist-v">上下等距</button>
          <button class="mr-btn" style="grid-column:span 2" data-a="flow-h">⇉ 横向一行</button><button class="mr-btn" style="grid-column:span 2" data-a="flow-v">⇊ 纵向一列</button>
        </div>
        <div class="mr-grid"><button class="mr-btn" style="grid-column:span 2" id="mr-auto-sel">🤖 选中自动分组</button><button class="mr-btn" style="grid-column:span 2" id="mr-auto-all">🌐 全图自动分组</button></div>
      </div>
      <div class="mr-sec"><div class="mr-t">📦 组框控制</div>
        <div class="mr-grid">
          <button class="mr-btn" data-fs="24">默认字</button><button class="mr-btn" data-fs="60">大</button><button class="mr-btn" data-fs="80">超大</button><button class="mr-btn" data-fs="120">巨无霸</button>
          <button class="mr-btn" style="grid-column:span 2" id="mr-create">创建组框</button><button class="mr-btn" style="grid-column:span 2" id="mr-compact">组内收缩</button>
          <button class="mr-btn" style="grid-column:span 4" id="mr-super">⚡ 设为独立生图框</button>
          <button class="mr-btn" style="grid-column:span 2" id="mr-mute">静音</button><button class="mr-btn" style="grid-column:span 2" id="mr-bypass">旁路</button>
        </div>
      </div>`;
    document.body.appendChild(btn); document.body.appendChild(panel);

    // 颜色
    const cw=document.getElementById("moran-colors");
    COLOR_GROUPS.forEach(([name,cols])=>{
        const t=document.createElement("div"); t.textContent=name; t.style.cssText="color:#00ffcc;font-size:11px;margin-top:4px";
        const g=document.createElement("div"); g.className="mr-swatches";
        cols.forEach(col=>{
            const s=document.createElement("div"); s.className="mr-sw"; s.style.background=col; s.title=col;
            s.addEventListener("pointerdown",e=>{
                e.stopPropagation(); window.__moranActiveColor=col;
                const a=Number(document.getElementById("moran-alpha").value)/100;
                selectedNodes().forEach(n=>{ n.bgcolor=hexRgba(col,a); n.color=darken(col,.45); n.boxcolor=darken(col,.45); });
                selectedGroups().forEach(gr=>{ gr.color=col; });
                dirty();
            });
            g.appendChild(s);
        });
        cw.appendChild(t); cw.appendChild(g);
    });
    document.getElementById("moran-alpha").oninput=function(){ document.getElementById("moran-alpha-val").textContent=this.value+"%"; };

    btn.onclick=()=>panel.classList.toggle("show");
    document.getElementById("moran-close").onclick=()=>panel.classList.remove("show");

    // 对齐
    panel.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>align(b.dataset.a));

    // 字体
    panel.querySelectorAll("[data-fs]").forEach(b=>b.onclick=()=>{
        const fs=Number(b.dataset.fs), gs=selectedGroups().length?selectedGroups():getGraph()._groups||[];
        gs.forEach(g=>{ const old=(g.font_size||20)*1.4; g.font_size=fs; const d=fs*1.4-old; g.pos[1]-=d; g.size[1]+=d; });
        dirty();
    });

    document.getElementById("mr-create").onclick=createGroup;
    document.getElementById("mr-compact").onclick=compactGroups;
    document.getElementById("mr-mute").onclick=()=>toggleMode(2);
    document.getElementById("mr-bypass").onclick=()=>toggleMode(4);
    document.getElementById("mr-super").onclick=makeSuperFrame;
    document.getElementById("mr-auto-sel").onclick=()=>autoGroup(true);
    document.getElementById("mr-auto-all").onclick=()=>autoGroup(false);
}

function align(type){
    const ns=selectedNodes(); if(ns.length<2) return;
    const it=ns.map(n=>({n,x:n.pos[0],y:n.pos[1],w:n.size[0],h:n.size[1]}));
    const minX=Math.min(...it.map(v=>v.x)), maxX=Math.max(...it.map(v=>v.x+v.w));
    const minY=Math.min(...it.map(v=>v.y)), maxY=Math.max(...it.map(v=>v.y+v.h));
    if(type==="left") it.forEach(v=>v.n.pos[0]=minX);
    if(type==="right") it.forEach(v=>v.n.pos[0]=maxX-v.w);
    if(type==="center-h"){ const c=(minX+maxX)/2; it.forEach(v=>v.n.pos[0]=c-v.w/2); }
    if(type==="top") it.forEach(v=>v.n.pos[1]=minY);
    if(type==="bottom") it.forEach(v=>v.n.pos[1]=maxY-v.h);
    if(type==="center-v"){ const c=(minY+maxY)/2; it.forEach(v=>v.n.pos[1]=c-v.h/2); }
    if(type==="dist-h"&&it.length>2){ it.sort((a,b)=>a.x-b.x); const gap=(maxX-minX-it.reduce((s,v)=>s+v.w,0))/(it.length-1); let x=minX; it.forEach(v=>{v.n.pos[0]=x;x+=v.w+gap;}); }
    if(type==="dist-v"&&it.length>2){ it.sort((a,b)=>a.y-b.y); const gap=(maxY-minY-it.reduce((s,v)=>s+v.h,0))/(it.length-1); let y=minY; it.forEach(v=>{v.n.pos[1]=y;y+=v.h+gap;}); }
    if(type==="flow-h"){ it.sort((a,b)=>a.x-b.x); const cy=(minY+maxY)/2; let x=minX; it.forEach(v=>{v.n.pos[0]=x;v.n.pos[1]=cy-v.h/2;x+=v.w+30;}); }
    if(type==="flow-v"){ it.sort((a,b)=>a.y-b.y); const cx=(minX+maxX)/2; let y=minY; it.forEach(v=>{v.n.pos[0]=cx-v.w/2;v.n.pos[1]=y;y+=v.h+30;}); }
    dirty();
}

function createGroup(){
    const ns=selectedNodes(); if(!ns.length) return toast("请先框选节点");
    let x1=Math.min(...ns.map(n=>n.pos[0])), y1=Math.min(...ns.map(n=>n.pos[1])), x2=Math.max(...ns.map(n=>n.pos[0]+n.size[0])), y2=Math.max(...ns.map(n=>n.pos[1]+n.size[1]));
    const g=new LiteGraph.LGraphGroup("🌌 墨染组");
    setBounds(g,x1-20,y1-60,x2-x1+40,y2-y1+80); g.color="#3f789e"; getGraph().add(g); dirty();
}
function compactGroups(){
    const gs=selectedGroups(); if(!gs.length) return toast("请先点选组框标题");
    gs.forEach(g=>{
        const ns=(getGraph()._nodes||[]).filter(n=>validNode(n)&&inGroup(n,g)); if(!ns.length) return;
        let x1=Math.min(...ns.map(n=>n.pos[0])), y1=Math.min(...ns.map(n=>n.pos[1])), x2=Math.max(...ns.map(n=>n.pos[0]+n.size[0])), y2=Math.max(...ns.map(n=>n.pos[1]+n.size[1]));
        const th=(g.font_size||20)*1.4; setBounds(g,x1-20,y1-20-th,x2-x1+40,y2-y1+40+th);
    }); dirty();
}
function toggleMode(m){
    const gs=selectedGroups(); if(!gs.length) return toast("请先点选组框标题");
    gs.forEach(g=>{
        const ns=(getGraph()._nodes||[]).filter(n=>validNode(n)&&inGroup(n,g));
        const all=ns.every(n=>n.mode===m); ns.forEach(n=>n.mode=all?0:m);
    }); dirty();
}
function makeSuperFrame(){
    const graph=getGraph(); if(!graph) return;
    let target=selectedGroups().sort((a,b)=>b.size[0]*b.size[1]-a.size[0]*a.size[1])[0];
    if(!target){
        const ns=selectedNodes(); if(!ns.length) return toast("请先选组框或节点");
        let x1=Math.min(...ns.map(n=>n.pos[0])), y1=Math.min(...ns.map(n=>n.pos[1])), x2=Math.max(...ns.map(n=>n.pos[0]+n.size[0])), y2=Math.max(...ns.map(n=>n.pos[1]+n.size[1]));
        target=new LiteGraph.LGraphGroup("⚡ 独立工作流 · 超级生图框");
        setBounds(target,x1-22,y1-66,x2-x1+44,y2-y1+88); target.color="#00ffcc"; target.font_size=24; graph.add(target);
    }
    target._moranWorkflowFrame=true; target.color="#00ffcc";
    if(!target.title.includes("超级生图")) target.title="⚡ "+target.title+" · 超级生图框";
    window.__moranLastFrame=target; dirty(); toast("⚡ 已设为独立生图框");
}
function autoGroup(onlySel){
    const graph=getGraph(); if(!graph) return;
    const ns=(onlySel?selectedNodes():(graph._nodes||[])).filter(validNode); if(!ns.length) return toast("没有可处理节点");
    const x0=Math.min(...ns.map(n=>n.pos[0])), y0=Math.min(...ns.map(n=>n.pos[1]));
    const cats=new Map();
    const cls=n=>{ const t=`${n.type} ${n.title}`.toLowerCase();
        if(/lora/.test(t)) return ["LoRA","#4a3b5c",3];
        if(/loader|加载|checkpoint|unet|clip|vae/.test(t)&&!/文本|编码|decode|encode|save|保存/.test(t)) return ["模型/CLIP/VAE加载器","#2b4c5e",1];
        if(/文本|condition|clip.?text/.test(t)) return ["文本与条件","#2e5a44",2];
        if(/vae/.test(t)) return ["VAE编解码","#355c7d",4];
        if(/采样|sampler|latent|空/.test(t)) return ["采样与潜空间","#5e4b2b",5];
        if(/保存|预览|image/.test(t)) return ["图像与输出","#5a2e3b",6];
        return ["其他","#3f3f46",7];
    };
    ns.forEach(n=>{ const [ti,c,o]=cls(n); const k=ti; if(!cats.has(k)) cats.set(k,{ti,c,o,list:[]}); cats.get(k).list.push(n); });
    const arr=[...cats.values()].sort((a,b)=>a.o-b.o);
    let cx=x0, yBottom=y0;
    arr.forEach(({ti,c,list})=>{
        list.sort((a,b)=>a.pos[1]-b.pos[1]);
        let cy=y0, maxW=0;
        list.forEach(n=>{ n.pos[0]=cx; n.pos[1]=cy; cy+=n.size[1]+24; maxW=Math.max(maxW,n.size[0]); });
        const gw=Math.max(maxW+40,ti.length*20+80), gh=(cy-y0-24)+84;
        const g=new LiteGraph.LGraphGroup(ti); setBounds(g,cx-20,y0-62,gw,gh); g.color=c; g._moranAutoGroup=true; graph.add(g);
        yBottom=Math.max(yBottom,y0+gh); cx+=gw+60;
    });
    dirty(); toast("🤖 自动分组完成");
}

function setupOverlay(){
    const sup=document.createElement("button"); sup.id="moran-super-gen-btn"; sup.textContent="⚡ 超级生图";
    const rh=document.createElement("div"); rh.id="moran-resize-handle"; rh.className="moran-resize-handle"; rh.textContent="⤡";
    const lh=document.createElement("div"); lh.id="moran-resize-handle-left"; lh.className="moran-resize-handle left"; lh.textContent="⤢";
    document.body.appendChild(sup); document.body.appendChild(rh); document.body.appendChild(lh);

    const toClient=(cx,cy)=>{
        const el=app.canvas?.canvas, ds=app.canvas?.ds; if(!el||!ds) return null;
        const r=el.getBoundingClientRect();
        const out=typeof ds.convertOffsetToCanvas==="function"?ds.convertOffsetToCanvas([cx,cy]):[(cx+(ds.offset?.[0]||0))*(ds.scale||1),(cy+(ds.offset?.[1]||0))*(ds.scale||1)];
        return [r.left+out[0], r.top+out[1]];
    };
    let active=null;
    const loop=()=>{
        const gs=selectedGroups(); const g=gs[gs.length-1];
        if(g){
            const l=toClient(g.pos[0],g.pos[1]+g.size[1]), r=toClient(g.pos[0]+g.size[0],g.pos[1]+g.size[1]);
            if(l&&r){ rh.style.display="flex"; rh.style.left=(r[0]-18)+"px"; rh.style.top=(r[1]-18)+"px"; lh.style.display="flex"; lh.style.left=(l[0]-14)+"px"; lh.style.top=(l[1]-18)+"px"; }
        }else{ rh.style.display="none"; lh.style.display="none"; }

        const frames=(getGraph()?._groups||[]).filter(x=>x._moranWorkflowFrame);
        const frame=gs.find(x=>x._moranWorkflowFrame)||frames[frames.length-1];
        if(frame){
            const tr=toClient(frame.pos[0]+frame.size[0], frame.pos[1]);
            if(tr){ sup.style.display="block"; sup.style.left=Math.max(8,tr[0]-120)+"px"; sup.style.top=Math.max(64,tr[1]-38)+"px"; window.__moranTargetFrame=frame; }
        }else sup.style.display="none";
        requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    const start=(e,h,side)=>{ const g=selectedGroups().slice(-1)[0]; if(!g) return; e.preventDefault(); e.stopPropagation(); active={g,side,x:e.clientX,y:e.clientY,w:g.size[0],h:g.size[1],px:g.pos[0],scale:app.canvas?.ds?.scale||1}; h.setPointerCapture?.(e.pointerId); };
    rh.onpointerdown=e=>start(e,rh,"r"); lh.onpointerdown=e=>start(e,lh,"l");
    window.addEventListener("pointermove",e=>{ if(!active) return; const dx=(e.clientX-active.x)/active.scale, dy=(e.clientY-active.y)/active.scale; if(active.side==="r"){ active.g.size[0]=Math.max(140,active.w+dx); active.g.size[1]=Math.max(80,active.h+dy); }else{ const nw=Math.max(140,active.w-dx); active.g.pos[0]=active.px+(active.w-nw); active.g.size[0]=nw; active.g.size[1]=Math.max(80,active.h+dy); } dirty(); },true);
    window.addEventListener("pointerup",()=>{ active=null; },true);

    sup.onclick=async(e)=>{
        e.stopPropagation(); const frame=window.__moranTargetFrame; if(!frame) return;
        const graph=getGraph(); const target=(graph._nodes||[]).filter(n=>validNode(n)&&inGroup(n,frame));
        const saved=new Map(); (graph._nodes||[]).forEach(n=>{ const m=n.mode||0; if(target.includes(n)){ if(m!==0){saved.set(n,m);n.mode=0;} } else if(m!==2&&m!==4){ saved.set(n,m); n.mode=2; } }); dirty();
        toast("⚡ 超级生图执行中...");
        try{ await app.queuePrompt(0,1); }catch(err){ console.error(err); toast("❌ 生图失败"); }
        finally{ saved.forEach((m,n)=>n.mode=m); dirty(); }
    };
}

app.registerExtension({
    name:"MoranGalaxy.SingleRecover",
    async setup(){
        setTimeout(()=>{
            try{ makeUI(); }catch(e){ console.error("UI失败",e); }
            try{ patchGroup(); }catch(e){ console.error("补丁失败",e); }
            try{ setupOverlay(); }catch(e){ console.error("悬浮按键失败",e); }
        },800);
    }
});