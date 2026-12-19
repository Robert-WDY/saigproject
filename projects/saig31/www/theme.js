// Set the palette before paint. Theme is independent of diagnostic history.
(()=>{
 const root=document.documentElement, key='saig31.appearance', system=matchMedia('(prefers-color-scheme: dark)');
 const options=[
  ['light','浅色','M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0'],
  ['dark','深色','M20.7 14.2A9 9 0 0 1 9.8 3.3 9 9 0 1 0 20.7 14.2Z'],
  ['auto','跟随系统','M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4 M12 17v3m-4 0h8']
 ];
 const symbol=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
 let mode='auto',host,trigger,menu;
 function paint(value){
   const current=options.find(t=>t[0]===value)||options[2];
   mode=current[0];
   root.dataset.theme=mode==='auto'?(system.matches?'dark':'light'):mode;
   const meta=document.querySelector('meta[name="theme-color"]');
   if(meta)meta.content=root.dataset.theme==='dark'?'#101010':'#fafafa';
   if(!host)return;
   trigger.innerHTML=symbol(current[2]);
   trigger.title='外观 · '+current[1];
   trigger.setAttribute('aria-label','切换外观，当前'+current[1]);
   for(const b of menu.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 }
 function restore(){try{paint(localStorage.getItem(key))}catch{paint(mode)}}
 restore();
 system.addEventListener('change',()=>paint(mode));
 addEventListener('storage',e=>{if(e.key===key||e.key===null)restore()});
 addEventListener('pageshow',restore);
 addEventListener('DOMContentLoaded',()=>{
   host=document.querySelector('.appearance');
   if(!host)return;
   host.innerHTML='<button type="button" class="themeOpener" aria-expanded="false" aria-controls="themeMenu"></button><div id="themeMenu" role="group" aria-label="外观">'+
     options.map(([v,t,path])=>'<button type="button" data-mode="'+v+'" aria-label="'+t+'" title="'+t+'">'+symbol(path)+'<span>'+t+'</span></button>').join('')+'</div>';
   trigger=host.firstElementChild;menu=host.lastElementChild;
   function expand(open){
     host.classList.toggle('expanded',open);
     trigger.setAttribute('aria-expanded',String(open));
     if(open)menu.querySelector('[aria-pressed="true"]').focus();
   }
   trigger.onclick=()=>expand(!host.classList.contains('expanded'));
   menu.onclick=e=>{
     const b=e.target.closest('button[data-mode]');if(!b)return;
     paint(b.dataset.mode);
     try{localStorage.setItem(key,mode)}catch{}
     if(host.classList.contains('expanded')){expand(false);trigger.focus()}
   };
   document.addEventListener('pointerdown',e=>{if(!host.contains(e.target))expand(false)});
   host.addEventListener('focusout',e=>{if(e.relatedTarget&&!host.contains(e.relatedTarget))expand(false)});
   host.addEventListener('keydown',e=>{if(e.key==='Escape'){expand(false);trigger.focus()}});
   paint(mode);
 });
})();