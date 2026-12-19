"use strict";
const $=(q,r=document)=>r.querySelector(q), $$=(q,r=document)=>[...r.querySelectorAll(q)];
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`).replaceAll("'","&#39;");
const cnNum=n=>Number(n).toLocaleString("zh-CN",{maximumFractionDigits:2,minimumFractionDigits:2});
const money=n=>"¥"+cnNum(n), meters=n=>Number(n)/1000+" m", copy=x=>structuredClone(x);
const minute=s=>s?s.replace('T',' ').slice(5,16):"—";
const orders=["issue","redo","suspect","review","absent","approved"];
const states={absent:"未打卡",review:"待验收",suspect:"疑似不符",redo:"待返工",approved:"已验收",issue:"受阻"};
const arrows={up:"↑ 向上",down:"↓ 向下",left:"← 向左",right:"→ 向右","":"无箭头"};
const paths={
 grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
 plan:"M3 4h18v16H3zM10 4v7H3m12 9v-5h6M7 15v1m9-8h1",
 receipt:"M5 21V3l3 1.8L12 3l4 1.8L19 3v18l-3-1.8L12 21l-4-1.8L5 21ZM9 8l3 3 3-3m-6 4h6m-6 3h6m-3-4v6",
 printer:"M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1",
 camera:"M3 7h4l2-3h6l2 3h4v13H3z M15.5 13.2a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
 clipboard:"M9 5H5v16h14V5h-4M9 3h6v4H9zM8 13l3 3 5-5",
 clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
 history:"M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 1",
 calendar:"M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m4 0h1",
 pin:"M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
 plus:"M12 5v14M5 12h14", x:"m6 6 12 12M6 18 18 6",check:"m4 12 5 5L20 6",
 arrow:"M4 12h16m-6-6 6 6-6 6",right:"m9 6 6 6-6 6",left:"m15 6-6 6 6 6",down:"m6 9 6 6 6-6",
 download:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",upload:"M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
 edit:"m4 15 12-12 5 5-12 12-6 1zM14 5l5 5M14 20h7",
 square:"M4 4h16v16H4zM9 4v4m5-4v3m6 3h-4m4 5h-3",
 expand:"M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
 image:"M3 4h18v16H3zM3 18l6-6 5 5 3-3 4 4M17 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
 people:"M15 21v-3q0-4-6-4t-6 4v3M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 3q4 0 4 4v3",
 box:"M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5",
 file:"M6 3h8l5 5v13H5V3zM14 3v6h5M9 13h6m-6 4h4",
 shield:"M12 2q5 3 9 3 0 13-9 17Q3 18 3 5q4 0 9-3zm-4 10 3 3 5-6",
 lock:"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
 alert:"M12 3 2 21h20L12 3zm0 6v5m0 3v.4",info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-9-1v5m0-9v.5",
 help:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14m0 3v.1",
 folder:"M3 5h7l2 2h9v13H3zM3 10h18",archive:"M3 4h18v5H3zM5 9v11h14V9m-9 4h4",
 refresh:"M20 10a8 8 0 1 0-1 7M20 4v6h-6",
 qr:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zm11 0h3v3h4m-7 0v4h3m4 0v-1",
 save:"M5 3h12l4 4v14H3V3zM7 3v6h9V3M7 21v-7h10v7",
 mobile:"M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 19h2",
 search:"M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
 trash:"M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-7 5v5m4-5v5",
 wand:"M3 18 15 6l3 3L6 21zM11 10l3 3M7 2v5M4 4.5h6M18 14v6m-3-3h6M20 2v3m-1.5-1.5h3",
 more:"M5 12h.1M12 12h.1M19 12h.1",link:"M8 13 5 16a3 3 0 0 0 4 4l4-4m-2-8 4-4a3 3 0 0 1 5 4l-4 4M8 16l8-8",
 next:"M5 19 19 5M6 5h13v13",undo:"M4 10h11a5 5 0 1 1 0 10h-4M10 4l-6 6 6 6",
 tray:"M3 12h5l2 3h4l2-3h5v8H3zm0 0 3-8h12l3 8",
 move:"M12 2v20M2 12h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3",
 monitor:"M3 4h18v13H3zm9 13v4m-4 0h8", list:"M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"
};
function icon(name,size=18){return `<svg class="ico" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.file}"/></svg>`}
function btn(txt,action,ico='',cls='',args=''){return `<button type="button" class="btn ${cls}" data-action="${action}" ${args}>${ico?icon(ico):''}${esc(txt)}</button>`}
function tool(title,act,ico,args=''){return `<button type="button" class="iconbtn" aria-label="${esc(title)}" title="${esc(title)}" data-action="${act}" ${args}>${icon(ico)}</button>`}
function pill(t,type=""){return `<span class="pill ${type}">${esc(t)}</span>`}
function badge(status){return pill(states[status]||"未打卡",status||"absent")}
function field(title,key,value="",attr="",type="text",cls=""){return `<label class="input ${cls}"><span>${esc(title)}</span><input name="${key}" type="${type}" value="${esc(value)}" ${attr}></label>`}
function select(title,key,value,options,cls=''){return `<label class="input ${cls}"><span>${esc(title)}</span><select name="${key}">${Object.entries(options).map(([k,v])=>`<option value="${esc(k)}" ${value===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`}
function area(title,key,value="",placeholder="",rows=3,extra=""){return `<label class="input span"><span>${esc(title)}</span><textarea name="${key}" rows="${rows}" placeholder="${esc(placeholder)}" ${extra}>${esc(value)}</textarea></label>`}
function box(msg,kind="hint"){return `<div class="notice ${kind}">${icon(kind==='warn'?'alert':kind==='good'?'check':'info',17)}<span>${esc(msg)}</span></div>`}
function qstr(obj){return new URLSearchParams(obj).toString()}
async function request(url,payload=null,headers={},raw=false){
 const opts={headers,cache:"no-store",referrerPolicy:"no-referrer"};
 if(payload!==null){opts.method="POST";opts.headers={...headers,"X-Requested-With":"Changji","Content-Type":"application/json"};opts.body=JSON.stringify(payload)}
 let resp;
 try{resp=await fetch(url,opts)}catch(e){throw new Error("连接中断，请确认工作台已启动并检查网络，再重试。")}
 if(!resp.ok){let msg;try{msg=(await resp.json()).error}catch{}const e=Error(msg||"暂时无法完成操作，请刷新重试");e.status=resp.status;throw e}
 return raw?resp:resp.json()
}
const actions={};
let toastTimer;
function toast(t,warn=false){
 const n=$("#toast");clearTimeout(toastTimer);
 n.className=warn?"show bad":"show";n.innerHTML=icon(warn?"alert":"check")+`<span>${esc(t)}</span>`;
 toastTimer=setTimeout(()=>n.className="",warn?5400:3000)
}
function fail(err){
 const m=$("#modal");
 if(m?.open && $(".modalError",m)){
   const s=$(".modalError",m);s.innerHTML=box(err.message||err,"warn");
   if(err.status===409)s.innerHTML+=btn("刷新项目","reload","refresh","small");
 }else toast(err.message||String(err),true)
}
function modal(title,body,footer='',size=''){
 const el=$("#modal");el.className=size;
 el.innerHTML=`<div class="mhead"><h2 id="modalTitle">${esc(title)}</h2>${tool("关闭","close","x")}</div><div class="mbody">${body}</div><div class="modalError" role="alert"></div>${footer?`<div class="mfoot">${footer}</div>`:''}`;
 if(!el.open)el.showModal();
 $(".mbody",el).scrollTop=0
}
function closeModal(){$("#modal").close()}
actions.close=closeModal;actions.reload=()=>location.reload();
async function perform(b){
 if(!b||b.disabled||b.dataset.working)return;
 const act=b.dataset.action, fn=actions[act];
 if(!fn)return;
 b.dataset.working="1";b.setAttribute("aria-busy","true");
 if($("#modal")?.open&&$(".modalError"))$(".modalError").innerHTML="";
 try{await fn(b.dataset,b)}catch(e){fail(e)}
 finally{delete b.dataset.working;b.removeAttribute("aria-busy")}
}
document.addEventListener("click",ev=>{
 const b=ev.target.closest("[data-action]");if(!b)return;
 if(b.tagName!=="LABEL")ev.preventDefault();
 perform(b)
});
document.addEventListener("submit",e=>e.preventDefault());
function readFile(file){
 if(!file||!file.size||file.size>24576000)throw Error("请选择有效文件，单个文件不能超过 24 MB");
 return new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.onerror=()=>no(Error("文件读取失败"));f.readAsDataURL(file)})
}
function formValues(id){
 const f=$(id);if(!f.reportValidity())throw Error("请补齐标出的内容");return Object.fromEntries(new FormData(f))
}
function countTasks(points,tasks){
 const n=Object.fromEntries(orders.map(k=>[k,0]));
 points.forEach(p=>n[tasks[p.id]?.status||"absent"]++);return n
}
function spec(p){return p.kind==="existing"?esc(p.location):`${p.w} × ${p.d} × ${p.h} mm`}
function summarySpec(i){return `${i.width/1000} × ${i.depth/1000} m`}
function drawMap(job,options={}){
 const {points,info:i}=job;
 const W=i.width,D=i.depth, pad=Math.max(W,D)*.078, sw=Math.max(W,D)/930;
 const y0=i.mode==="forum"?3200:1400;
 const label=(x,y,t,size=18,c="#62736c")=>`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${size*sw}" fill="${c}" font-weight="600">${esc(t)}</text>`;
 const colors={wall:i.color||"#ae5333",booth:"#ac7451",desk:"#357465",sign:"#bf4925",stage:"#434e51",chair:"#4a636a",board:"#925638",table:"#306557"};
 const statusColor={review:"#bd8211",suspect:"#c24e29",issue:"#b34035",approved:"#2b7559",redo:"#a5311c",absent:"#87928f"};
 const id='outline'+(options.uid||'p');
 return `<svg viewBox="${-pad} ${-pad*.77} ${W+2*pad} ${D+pad*1.77}" class="floorview" role="group" aria-label="按净尺寸绘制的点位图">
 <defs><pattern id="${id}" width="1000" height="1000" patternUnits="userSpaceOnUse"><path d="M0 1000V0H1000" fill="none" stroke="#bec8be" stroke-width="${sw*1.4}"/></pattern></defs>
 <rect width="${W}" height="${D}" fill="#fffefb" stroke="#75867b" stroke-width="${sw*2}"/>
 ${options.base?`<image href="${esc(options.base)}" width="${W}" height="${D}" preserveAspectRatio="none" opacity=".48"/>`:""}
 <rect width="${W}" height="${D}" fill="url(#${id})"/>
 <rect x="${(W-i.aisle)/2}" y="${y0}" width="${i.aisle}" height="${D-y0}" fill="#e1eee5" opacity=".86"/>
 ${label(W/2,-pad*.39,meters(W),21)}${label(-pad*.48,D/2,meters(D),18)}
 ${[1,2,3].map(n=>`<path d="M${W/2-sw*9} ${y0+n*(D-y0)/4}l${sw*9} ${-sw*9} ${sw*9} ${sw*9}" fill="none" stroke="#88a995" stroke-width="${sw*3}"/>`).join('')}
 ${label(W/2,D+pad*.46,"↑   入口    /    "+meters(i.aisle)+" 通道",20,"#3e7561")}
 ${(i.zones||[]).map((z,n)=>`<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.d}" fill="#efc4b4" stroke="#c27e65" stroke-width="${sw}"/>${label(z.x+z.w/2,z.y+z.d/2,'禁'+(n+1),Math.min(15,z.w/sw/2.4,z.d/sw*.64),'#823321')}`).join('')}
 ${points.map(p=>{
 const a=options.tasks?statusColor[options.tasks[p.id]?.status||'absent']:colors[p.kind];
 const white=(parseInt(a.slice(1,3),16)*.299+parseInt(a.slice(3,5),16)*.587+parseInt(a.slice(5,7),16)*.114)<163;
 return `<g transform="translate(${p.x} ${p.y})" data-point="${p.id}" ${options.click?`role="button" tabindex="0" data-action="${options.click}" data-code="${p.id}" aria-label="${esc(p.id+' '+p.name)}"`:""}>
 <title>${p.id} · ${esc(p.name)} · ${spec(p)}</title>
 ${p.id===options.active?`<rect x="${-sw*5}" y="${-sw*5}" width="${p.w+10*sw}" height="${p.d+10*sw}" rx="${sw*5}" fill="none" stroke="#e77540" stroke-width="${sw*4}"/>`:""}
 <rect width="${p.w}" height="${p.d}" rx="${Math.min(p.d*.1,sw*4)}" fill="${a}" />
 ${label(p.w/2,p.d/2,p.id,Math.min(21,p.w/sw/(p.id.length*.72),p.d/sw*.72),white?"#fff":"#152c24")}</g>`}).join('')}</svg>`
}
document.addEventListener("keydown",e=>{
 if((e.key==="Enter"||e.key===" ")&&e.target.matches("g[data-action]")){e.preventDefault();perform(e.target)}
});

function handoverInfo(v){
 if(!v?.updated)return "";
 const lines=[["进场",v.arrive?.replace("T"," ")],["撤场",v.leave?.replace("T"," ")],["集合",v.gate],["找",v.contact]];
 return `<div class="handoverText"><div>${lines.filter(([,s])=>s).map(([k,s])=>`<span><b>${k}</b> ${esc(s)}</span>`).join("")}</div>
 ${v.note?`<p>${esc(v.note)}</p>`:""}<small>${esc(minute(v.updated))} 更新</small></div>`
}

