'use strict';
const roomEdits={A:{back:[],next:[]},B:{back:[],next:[]}};
let copyWhich='',focusGroup='';
const groupFields={P03:'boards',P04:'stands',P05:'cards'};
function rememberRoom(){
 const h=roomEdits[site],before=JSON.parse(localStorage.getItem(storeKey(site))||'null')||templates[site];
 if(JSON.stringify(before)===JSON.stringify(cfg))return;
 h.back.push(copyAB(before));if(h.back.length>40)h.back.shift();h.next=[]
}
function roomReady(){
 if(files.inputs||files.rates)throw Error('表单有未保存的输入，请先更新或在输入框中撤销。')
}
function roomReplay(redo){
 roomReady();const h=roomEdits[site],from=redo?h.next:h.back;
 if(!from.length)return;
 const previous=from.at(-1),next={...previous,rev:cfg.rev+1};
 localStorage.setItem(storeKey(site),JSON.stringify(next));
 (redo?h.back:h.next).push(copyAB(cfg));from.pop();cfg=next;
 if(!Object.keys(books).length){draft=null;scenario='';extra=false;auditTrail=[]}
 checkResult=null;view='plan';draw();toast(redo?'已重做':'已撤销')
}
function groupMenu(){
 const h=roomEdits[site],items=rows().filter(r=>groupFields[r.id]);
 if(!items.some(x=>x.id===focusGroup))focusGroup=items[0].id;
 return `<div class="ops op roomBar">${btn('撤销','backRoom','sm',h.back.length?'':'disabled')+btn('重做','nextRoom','sm',h.next.length?'':'disabled')}
 <select aria-label="可复制的物料" id="repeatGroup">${items.map(x=>'<option value="'+x.id+'" '+(focusGroup===x.id?'selected':'')+'>'+x.id+' '+x.name+' × '+x.q+'</option>').join('')}</select>
 ${btn('复制','copyRoom','sm')+btn('粘贴一件','pasteRoom','sm',copyWhich?'':'disabled')}</div>
 <small>Ctrl Z 撤销，Ctrl Y 重做。选展板、展架或台卡后按 Ctrl C / V 增加一件，自动排位并重算。台卡按桌组展示。</small>`
}
function bindSlides(){
 const el=$('#visual');if(!el)return;
 $('#repeatGroup').onchange=e=>focusGroup=e.target.value;
 el.querySelectorAll('g[data-point]').forEach(g=>{
  const k=g.dataset.point;
  if(!groupFields[k])return;
  g.style.cursor='pointer';
  g.onclick=()=>{focusGroup=k;$('#repeatGroup').value=k;toast('已选 '+k+'，可复制该组物料')}
 });
 let start;
 el.addEventListener('touchstart',e=>start=e.touches.length===1?e.touches[0]:null,{passive:true});
 el.addEventListener('touchend',e=>{
  if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.clientX,dy=t.clientY-start.clientY;start=null;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*2)handlers.slideRoom({dir:dx<0?1:-1})
 },{passive:true})
}
Object.assign(handlers,{
 slideRoom:d=>{const list=['scene','plan','source'];view=list[(list.indexOf(view)+Number(d.dir)+3)%3];designPage()},
 backRoom:()=>roomReplay(false),nextRoom:()=>roomReplay(true),
 copyRoom:()=>{copyWhich=focusGroup;const b=$('[data-do=pasteRoom]');b.disabled=false;b.textContent='粘贴 '+copyWhich;toast('已复制 '+copyWhich)},
 pasteRoom:()=>{
  roomReady();
  if(!copyWhich||!rows().some(x=>x.id===copyWhich))throw Error('请先复制一个物料。');
  const k=groupFields[copyWhich],limit=k==='cards'?300:20;
  if(cfg[k]>=limit)throw Error('数量已达上限。');
  cfg[k]++;
  const conflict=layoutAB().blocked[0];
  if(conflict){cfg[k]--;throw Error(conflict+' 未增加数量。')}
  focusGroup=copyWhich;commit();view='plan';draw();toast(copyWhich+' 已增加一件')
 },
 visitAB:d=>{
  const el=$('#conditions [name=audience]');el.value=d.v==='其他'?'':d.v;
  el.dispatchEvent(new Event('input',{bubbles:true}));
  document.querySelectorAll('[data-do=visitAB]').forEach(b=>b.classList.toggle('active',b.dataset.v===d.v));
  if(!el.value)el.focus();else toast('主要来宾 · '+el.value+'，更新方案后生效')
 },
 fillAB:d=>{
  const f=$('#conditions'),a=isA(),v=d.case==='limit'?
    {wall:a?5:3,ceiling:a?3:2.6,requested:4,panel:a?6:3.4}:
    {...templates[site],audience:a?'学生':'亲子家庭'};
  for(const [k,value] of Object.entries(v)){
   if(f.elements.namedItem(k))f.elements.namedItem(k).value=value;
   if(k==='columns')value.forEach((col,i)=>col.forEach((n,j)=>f.elements.namedItem('col'+i+j).value=n))
  }
  f.dispatchEvent(new Event('input',{bubbles:true}));
  toast('已填入，可修改。点击更新后应用，保留已有禁放区及单价。')
 },
 trapNow:d=>{const sel=$('#traps');if(!sel)return;sel.value=d.n;sel.dispatchEvent(new Event('change'));$('#errors')?.scrollIntoView({block:'center'})}
});
document.addEventListener('keydown',e=>{
 if(step!==26||e.isComposing||e.altKey||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
 const ctrl=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
 if($('#popup').open){
  if(ctrl&&k==='z'&&$('#undoPick')){e.preventDefault();$('#undoPick').click()}return
 }
 if(!ctrl&&['arrowright','arrowleft'].includes(k)){e.preventDefault();handlers.slideRoom({dir:k==='arrowright'?1:-1});return}
 const fn=({z:e.shiftKey?'nextRoom':'backRoom',y:'nextRoom',c:'copyRoom',v:'pasteRoom'})[k];
 if(!ctrl||!fn||k==='c'&&window.getSelection()?.toString())return;
 e.preventDefault();if(e.repeat)return;
 try{handlers[fn]()}catch(err){toast(err.message)}
});
