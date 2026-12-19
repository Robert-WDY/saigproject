
const el=s=>document.getElementById(s);
let traffic=0,gesture=0;
function menu(id,options,fn){
 options.forEach((s,i)=>{let b=document.createElement('button');b.textContent=s;b.className=i?'':'on';el(id).append(b);
 b.onclick=()=>{for(const c of el(id).children)c.className='';b.className='on';fn(i);draw()}})
}
menu('r',['快速混行','慢速推行','慢速骑行','途中遮挡'],i=>traffic=i);
menu('k',['平静经过','前臂急转','两人外移','无腕部关联'],i=>gesture=i);
const note=(x,y,t)=>'<text x="'+x+'" y="'+y+'">'+t+'</text>';
const point=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const line=(x,y,a,b)=>'<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="#75ecc8" stroke-width="7" stroke-linecap="round"/>';
function human(x){return {cls:0,kind:ped,box:[x-.025,.15,x+.025,.72]}}
function draw(){
 const n=+el('rs').value,j=+el('ks').value;
 el('rn').textContent=n+1;el('kn').textContent=j+1;
 const push=traffic===1,slow=push||traffic===2;
 const frames=Array.from({length:6},(_,i)=>{
  const x=slow?.322+i*.016:.13+i*.133;
  const driver=human(push?x-.085:x),a=push?x-.085:x;
  driver.kind=rider;driver.pose={5:[a,.22],6:[a,.24],9:[x,.52],11:[a,.47],13:[a,.59],15:[a,.72]};
  const car={cls:3,kind:auto,score:.86,box:[x-.067,.52,x+.067,.72]};
  return {size:[820,245],items:[human(.49),human(.55),driver,...(traffic===3&&i===3?[]:[car])]}
 });
 const z={ban:[[.35,.2],[.94,.2],[.94,.94],[.35,.94]],walk:[],ground:{points:[[0,0],[1,0],[1,1],[0,1]],width:16,depth:5}};
 const all=analyze(frames,z,{sequence:true,dt:.25,distance:3,limit:15,start:'07:30',windows:el('relax').checked?'06:00-08:00':''});
 const f=all[n],o=f.observations[0],car=frames[n].items[3];
 const count=all.slice(0,n+1).flatMap(x=>x.events).filter(e=>e.speed).length;
 let fig='<rect x="287" y="49" width="484" height="181" stroke="#ffac7c" fill="#ff955a24"/>'+note(302,73,'禁行区')+note(22,29,'标定地面 16 m × 5 m');
 for(const d of frames[n].items.slice(0,3)){
   const x=foot(d)[0]*820,y=d.kind===rider?153:108;
   fig+=point(x,y,9,d.kind===rider?'#c4b4fb':'#fbd96f')+note(x-14,y-19,d.kind===rider?'伴行人':'行人')
 }
 if(car){const x=foot(car)[0]*820;fig+='<rect x="'+(x-32)+'" y="167" width="64" height="25" rx="10" fill="#83dbcb"/>'+note(x-16,216,'T'+o.id)}
 el('road').innerHTML=fig;
 el('roadmsg').textContent=(f.events.map(e=>e.text).join('　')||(!o?'暂时遮挡':o.excluded?'疑似推行 · 静默':'本帧无新提示'))+'　·　累计快速混行 '+count+' 次';
 el('detail').textContent='去重车辆 '+f.flow+'　驶入 '+f.entries+' 次　'+(o?.speed!=null?'约 '+(o.speed/3.6).toFixed(2)+' m/s':'暂无可用速度')+'　时刻 07:30。放宽常规驶入，快速混行仍提示。';
 function pose(i){
   const theta=gesture===1&&i>=2?-Math.PI/2:0,delta=(gesture===2||gesture===3)&&i>=2?.20:.13;
   const arm={person:0,side:9,elbow:[.45,.55],wrist:[.45+.065*Math.cos(theta),.55+.22*Math.sin(theta)]};
   const [x,y]=arm.wrist;
   const box=[x-.02,y-.04,x+.02,y+.04];
   return {size:[820,245],people:[.43,.49-delta,.49+delta].map(x=>[x-.03,.2,x+.03,.85]),items:[{arm:gesture===3?null:arm,box}],arm}
 }
 const now=pose(j),ev=inspectBlade(now,j>0?pose(j-1):null,now.items[0],el('stall').checked?z.ban:[],{sequence:true,dt:.25});
 const [x,y]=now.arm.wrist;
 el('arms').innerHTML=note(20,29,el('stall').checked?'餐饮区内':'街区通道')+now.people.map(([l,t,r,b],i)=>point((l+r)*410,128,17,i?'#ffdb70':'#c4b4fb')+note((l+r)*410-19,189,i?'旁人':'持物者')).join('')+
 (gesture===3?'':line(369,135,x*820,y*245))+point(x*820,y*245,8,'#ff8d62')+note(x*820+8,y*245-18,'候选');
 el('armmsg').textContent=ev.title;el('armmsg').className=ev.urgent?'red':'';
 el('other').textContent='前臂转角 '+(ev.angle==null?'未知':Math.round(ev.angle)+'°')+'　周边外移 '+ev.outward+' 人　仅手部关联且有动态依据时升级。'
}
for(const id of ['rs','ks','stall','relax'])el(id).oninput=draw;
draw()
