function ink(c){
 const [r,g,b]=c.slice(1).match(/../g).map(x=>parseInt(x,16))
 return r*.299+g*.587+b*.114>155?'#152c2b':'#fff'
}
function draw(iso,empty=false){
 const {w,d,color}=job
 const pt=(x,y,z=0)=>iso?[80+x*36+(d-y)*21,170+x*8+y*19-z*40]:[68+x*46,56+y*46]
 const width=iso?160+w*36+d*21:136+w*46,height=iso?256+w*8+d*19:125+d*46
 const poly=(pts,fill,stroke='none')=>'<polygon points="'+pts.map(p=>pt(...p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'"/>'
 const text=(x,y,t,size=18,c='#27423f')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" font-size="'+size+'" fill="'+c+'" font-weight="bold">'+t+'</text>'
 const rect=(x,y,a,b,z=0)=>[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]]
 let s='<svg role="img" aria-label="'+(iso?'空间效果示意':'按比例点位图')+'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" style="background:#f4f6fa">'
 if(iso){
  s+='<defs><linearGradient id="stone" x2="0.3" y2="1"><stop stop-color="#e5dfcf"/><stop offset=".55" stop-color="#fffaf0"/><stop offset="1" stop-color="#eee4d3"/></linearGradient><linearGradient id="glass" x2=".8" y2=".9"><stop stop-color="#afc5c4"/><stop offset=".65" stop-color="#f3f5e8"/><stop offset="1" stop-color="#fff"/></linearGradient><linearGradient id="wood"><stop stop-color="#ae582b"/><stop offset="1" stop-color="#db9351"/></linearGradient></defs>'
  s+=poly([[0,d,0],[w,d,0],[w,d,-.26],[0,d,-.26]],'#b8ad99')
  s+=poly([[0,0,0],[0,d,0],[0,d,-.26],[0,0,-.26]],'#928978')
  s+=poly([[0,0,0],[w,0,0],[w,0,2.85],[0,0,2.85]],'#ded8ca')
  s+=poly([[0,0,0],[0,d,0],[0,d,2.85],[0,0,2.85]],'#b6b5a8')
  const panes=Math.ceil(d/1.8)
  for(let i=0;i<panes;i++){
   const a=d*i/panes+.055,b=d*(i+1)/panes-.055
   s+=poly([[0,a,.24],[0,b,.24],[0,b,2.7],[0,a,2.7]],'url(#glass)','#fbfaf3')
  }
  for(const start of [0,w/2+3.2]){
   for(let x=start+.18;x<start+w/2-3.2;x+=.26)s+=poly([[x,0,0],[x+.08,0,0],[x+.08,0,2.8],[x,0,2.8]],'#b496724a')
  }
 }
 s+=poly(rect(0,0,w,d),iso?'url(#stone)':'#fffdf7','#9aada7')
 if(!iso&&job.base)s+='<image href="'+job.base+'" x="68" y="56" width="'+w*46+'" height="'+d*46+'" opacity=".5" preserveAspectRatio="none"/>'
 if(!iso)for(let i=1;i<w;i++)s+=poly([[i,0],[i,d]],'none','#e7e6dd')
 if(!iso)for(let i=1;i<d;i++)s+=poly([[0,i],[w,i]],'none','#e7e6dd')
 if(iso){
  for(let y=1;y<d;y+=2.4)s+=poly([[0,y,0],[0,Math.min(y+1.3,d),0],[4,Math.min(y+2.5,d),0],[4,Math.min(y+1.2,d),0]],'#fff9')
  s+=poly(rect(w/2-1,3.1,2,d-3.1),color+'1a')
  for(const x of [w/2-.98,w/2+.94])s+=poly(rect(x,3.1,.04,d-3.1),color+'55')
 }else s+=poly(rect(w/2-1,3.1,2,d-3.1),'#d5e5ffad')
 function block(x,y,a,b,z,h,c){
  s+=poly([[x,y+b,z],[x+a,y+b,z],[x+a,y+b,h],[x,y+b,h]],c)
  s+=poly([[x,y,z],[x,y+b,z],[x,y+b,h],[x,y,h]],'#253350')
  s+=poly(rect(x,y,a,b,h),c,'#ffffff88')
  s+=poly(rect(x,y,a,b,h),'#ffffff35')
 }
 for(const [i,r] of (job.zones||[]).entries()){
  s+=poly(rect(r.x,r.y,r.a,r.b),'#b74a43','#93352c')
  if(iso && original() && job.key==='a')block(r.x,r.y,r.a,r.b,0,2.85,'#868790');s+=text(...pt(r.x+r.a/2,r.y+r.b/2,iso && original() && job.key==='a'?2.85:0),'Z'+(i+1),12,'white')
 }
 for(const p of [...(empty?[]:points)].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const {x,y,a,b,h,k,id}=p, fill=['D','E','F'].includes(k)?'#ac5d2b':color
  if(!iso){s+=poly(rect(x,y,a,b),fill,'#fff');s+=text(...pt(x+a/2,y+b/2),id,k==='C'?(id.length>3?8:10):13,ink(fill));continue}
  s+=poly([[x,y],[x+a,y],[x+a,y+b],[x+a-h*.28,y+b+h*.2],[x-h*.28,y+b+h*.2],[x-h*.28,y+h*.2]],'#38271125')
  if(k==='C'){
   for(const dx of [.04,.425])for(const dy of [.05,.415])block(x+dx,y+dy,.035,.035,0,.44,'#455953')
   block(x,y,a,b,.4,.48,color);block(x,y+.42,a,.08,.48,h,color)
  }else{
   block(x,y,a,b,0,h,k==='E'||k==='D'?'url(#wood)':fill)
   if(k==='E'||k==='D')block(x,y,a,b,h-.04,h,'#e9bd83')
   if(k==='A'){
    const [u,v]=pt(x,y+b,h)
    s+='<g transform="matrix(1 .222 0 1 '+u+' '+v+')"><circle cx="185" cy="34" r="21" fill="#f6c375"/><path d="M0 92 Q45 50 110 82 T216 65 V110 H0" fill="#ffffff28"/><path d="M0 102 Q40 74 115 92 T216 78 V111 H0" fill="#112c2d33"/><text x="12" y="27" font-size="8" fill="'+ink(color)+'">S T U D I O　 /　 2 6</text><text x="12" y="60" fill="'+ink(color)+'" font-size="16"  font-weight="bold" textLength="'+Math.min(145,Math.max(32,Array.from(job.title).length*18))+'" lengthAdjust="spacingAndGlyphs">'+esc(job.title)+'</text></g>'
   }
   if(k==='D'){for(let i=0;i<3;i++)block(x+.2+i*.45,y+.16,.3,.32,h,h+.2+i*.1,i===1?'#e5c37a':color)}
   if(k==='F')s+=text(...pt(x+.35,y+b,1),'↑',17,'white')
   if(k==='E')s+=text(...pt(x+.8,y+b,.4),'签到',12,'white')
  }
 }
 if(!iso)s+=text(width/2,30,w+' m')+text(32,height/2,d+' m',14)+text(width-117,height-27,'1 格 = 1 m',14)+text(width/2,height-26,'↑　入口　/　2 m 中轴')
 else s+=text(102,32,'空间效果示意',22,'#172f65')+text(width/2,height-30,'入口侧轴测　·　示意，非实景　·　墙面和采光仅供参考',17)
 return s+'</svg>'
}
