'use strict';
const auto='机动车',bike='非机动车',ped='行人',rider='骑行者',blade='疑似刀具';
const foot=({box:[l,t,r,b]})=>[(l+r)/2,b];
function inside([x,y],poly){
 let yes=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [a,b]=poly[i],[c,d]=poly[j];
  if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
 }
 return yes;
}
function area(poly){
 return Math.abs(poly.reduce((s,[x,y],i)=>{let [a,b]=poly[(i+1)%poly.length];return s+x*b-y*a},0))/2;
}
function allowed(time,windows,offset=0){
 const minutes=s=>{const [h,m]=s.split(':').map(Number);return h*60+m};
 if(!time||!windows)return false;
 const now=(minutes(time)+offset/60)%1440;
 return windows.split(/[,，]/).some(range=>{
  if(!/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(range.trim()))return false;
  const [s,e]=range.trim().split('-').map(minutes);
  return s<=e?now>=s&&now<e:now>=s||now<e
 })
}
// Four points follow the boundary of a measured ground rectangle.
function homography(g){
 if(!g||g.points?.length!==4||!(g.width>0&&g.depth>0))return null;
 const p=g.points,rows=[],corners=[[0,0],[g.width,0],[g.width,g.depth],[0,g.depth]];
 if(area(p)<.002)return null;
 for(let i=0;i<4;i++){
   const [x,y]=p[i],[a,b]=p[(i+1)%4],[c,d]=p[(i+2)%4],[u,v]=corners[i];
   if((a-x)*(d-b)-(b-y)*(c-a)<.0003)return null;
   rows.push([x,y,1,0,0,0,-x*u,-y*u,u],[0,0,0,x,y,1,-x*v,-y*v,v]);
 }
 for(let j=0;j<8;j++){
   let k=j;
   for(let n=j+1;n<8;n++)if(Math.abs(rows[n][j])>Math.abs(rows[k][j]))k=n;
   [rows[j],rows[k]]=[rows[k],rows[j]];
   const div=rows[j][j];if(Math.abs(div)<1e-8)return null;
   rows[j]=rows[j].map(v=>v/div);
   for(let n=0;n<8;n++)if(n!==j){
     const m=rows[n][j];rows[n]=rows[n].map((x,i)=>x-m*rows[j][i]);
   }
 }
 const [a,b,c,d,e,f,h,k]=rows.map(row=>row[8]);
 return ([x,y])=>{
   const z=h*x+k*y+1;
   if(Math.abs(z)<1e-6)return null;
   const u=(a*x+b*y+c)/z,v=(d*x+e*y+f)/z;
   if(!Number.isFinite(u+v)||u<-.001||v<-.001||u>g.width+.001||v>g.depth+.001)return null;
   return [u,v]
 }
}
function pushEvidence(v,people,speed,aspect){
 if(![1,3].includes(v.cls))return null;
 const [l,t,r,b]=v.box,w=r-l,h=b-t;
 let best=null;
 for(const person of people){
   const [x,y,u,z]=person.box,P=person.pose||{};
   if(u<l-w*.48||x>r+w*.48||y>t||z<t||z>b+.35*h)continue;
   const torso=[5,6,11,12].map(j=>P[j]).filter(Boolean);
   const cx=torso.length>=2?torso.reduce((s,p)=>s+p[0],0)/torso.length:(x+u)/2;
   const shift=Math.abs(cx-(l+r)/2)/w;
   const ankle=[P[15],P[16]].filter(Boolean);
   const grounded=ankle.some(p=>Math.abs(p[1]-b)<.24*h);
   const wrist=[P[9],P[10]].some(p=>p&&p[0]>=l-.15*w&&p[0]<=r+.15*w&&Math.abs(p[1]-t)<.4*h);
   let straight=false;
   for(const j of [11,12]){
     const hip=P[j],knee=P[j+2],foot=P[j+4];
     if(!hip||!knee||!foot)continue;
     const a=[hip[0]-knee[0],(hip[1]-knee[1])*aspect],b=[foot[0]-knee[0],(foot[1]-knee[1])*aspect];
     if((a[0]*b[0]+a[1]*b[1])<-.83*Math.hypot(...a)*Math.hypot(...b))straight=true;
   }
   const slow=speed!==null&&speed<=5.4;
   const score=Number(shift>.27&&shift<1.12)+Number(grounded)+Number(straight)+Number(wrist)+Number(y<t-.34*h)+Number(slow);
   const pushed=slow&&score>=5&&shift>.27&&shift<1.12&&grounded&&wrist&&straight;
   const rank=Number(wrist)*4+Number(grounded)+Number(shift<.5)-shift;
   if(!best||rank>best.rank)best={pushed,score,rank,shift,grounded,wrist,straight,slow,person:person.box};
 }
 return best
}
function analyze(frames,zones,config){
 let flow=0,entries=0,tracks=[],next=1,serial=0;
 const map=homography(zones.ground);
 return frames.map((f,n)=>{
  const events=[],observations=[],humans=f.items.filter(d=>d.cls===0&&[rider,ped].includes(d.kind));
  const [w,h]=f.size,dist=([x,y],[a,b])=>Math.hypot(x-a,(y-b)*h/w);
  const project=map||(([x,y])=>config.metres>0&&!zones.ground?[x*config.metres,y*config.metres*h/w]:null);
  const metric=(p,q)=>{let a=project(p),b=project(q);return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):null};
  const linked=!!(config.sequence&&n>0&&String(frames[n-1].size)===String(f.size));
  if(!linked){flow=0;entries=0;tracks=[]}
  const vehicles=f.items.filter(d=>[auto,bike].includes(d.kind)||(!d.manual&&d.screen&&['轮椅','婴儿车','手推车'].includes(d.kind)&&[1,3].includes(d.cls)));
  tracks=tracks.filter(t=>n-t.n<=3);
  const candidates=[],pairs=new Map(),used=new Set();
  for(const tr of tracks)for(const v of vehicles){
    const gap=n-tr.n,ratio=(v.box[2]-v.box[0])/tr.width;
    const pred=tr.p.map((x,i)=>x+tr.velocity[i]*gap);
    const err=Math.min(dist(pred,foot(v)),dist(tr.p,foot(v))+.04);
    if(tr.type===([1,3].includes(v.cls)?'two':v.kind)&&err<Math.min(.32,.18+tr.width*.6)&&ratio>.46&&ratio<2.2)
      candidates.push({tr,v,cost:err+.06*Math.abs(Math.log(ratio))+.025*(gap-1)+.02*(v.score<.5)});
  }
  for(const {tr,v} of candidates.sort((a,b)=>a.cost-b.cost)){
   if(used.has(tr)||pairs.has(v))continue;
   used.add(tr);pairs.set(v,tr)
  }
  for(const v of vehicles){
    const p=foot(v),last=pairs.get(v),idx=f.items.indexOf(v),gap=last?n-last.n:1;
    const delta=last?metric(last.p,p):null;
    const speed=delta!==null&&config.dt>0?delta*3.6/(gap*config.dt):null;
    const tr=last||{id:next++,type:[1,3].includes(v.cls)?'two':v.kind,counted:false,issued:{},first:n};
    if(!last)tracks.push(tr);
    const ev=pushEvidence(v,humans,speed,h/w);
    const confirmed=v.screen&&(v.screen.chair>=.5||v.screen.cart>=.5||v.margin>=.025)&&v.screen.vehicle<.35;
    const restored=!!(!v.manual&&v.screen&&!confirmed&&v.context===v.kind&&![auto,bike].includes(v.kind)&&speed!==null&&speed>6);
    const kind=restored?(v.cls===1?bike:auto):v.kind;
    const excluded=![auto,bike].includes(kind)||(!v.manual&&ev?.pushed);
    const obs={idx,id:tr.id,speed,kind:excluded&&ev?.pushed?'疑似推行':kind,excluded:!!excluded,evidence:ev,ground:project(p),restored};
    observations.push(obs);
    const prev=last?.p;
    Object.assign(tr,{n,p,width:v.box[2]-v.box[0],velocity:prev?p.map((v,i)=>(v-prev[i])/gap):[0,0]});
    if(excluded){
      if(tr.counted&&n-tr.first<=1){flow--;tr.counted=false}
      continue;
    }
    if(!tr.counted){flow++;tr.counted=true}
    const relaxed=allowed(config.start,config.windows,n*(config.dt||0));
    const slow=speed!==null&&speed<=6;
    const priority=speed!==null&&config.limit>0&&speed>config.limit;
    const distances=f.items.filter(o=>o.kind===ped).map(o=>metric(foot(o),p)).filter(d=>d!==null);
    const nearby=distances.filter(d=>d<=4).length,nearest=Math.min(...distances);
    for(const [key,name] of [['ban','禁行区'],['walk','步行区']]){
      if(!inside(p,zones[key])){delete tr.issued[key];continue}
      if(tr.issued[key])continue;
      const cross=!!prev&&!inside(prev,zones[key]);
      if(cross&&key==='ban')entries++;
      const quiet=!cross||slow||(relaxed&&!priority&&speed!==null);
      tr.issued[key]=true;
      const note=slow?' · 低速或推行待核':relaxed&&quiet?' · 放宽时段':'';
      events.push({idx,track:tr.id,text:kind+(cross?'疑似驶入':'位于')+name+note,cross,zone:key,quiet,relaxed});
    }
    if(priority&&!slow&&nearby>=2&&nearest<=(config.distance||3)){
      if(tr.risk===undefined){
        tr.event=++serial;
        events.push({idx,track:tr.id,event:tr.event,frame:n,text:'疑似快速穿行 · 约 '+speed.toFixed(1)+' km/h',speed,nearby,nearest,relaxed});
      }
      tr.risk=n;obs.event=tr.event;
    }
  }
  return {flow,entries,events,linked,observations,calibration:map?'四点透视':config.metres>0?'等比例估算':'未标定'};
 });
}

function inspectBlade(f,previous,d,stall,c){
 const mid=([l,t,r,b])=>[(l+r)/2,(t+b)/2],p=mid(d.box);
 const aspect=f.size[1]/f.size[0],dist=(a,b)=>Math.hypot(a[0]-b[0],aspect*(a[1]-b[1]));
 const linked=!!(c.sequence&&previous&&String(previous.size)===String(f.size)&&c.dt>0&&c.dt<=1);
 const local=(f.people||[]).filter((_,i)=>i!==d.arm?.person).map(mid).filter(x=>dist(x,p)<.38);
 let angle=null,outward=0;
 if(linked){
   const last=previous.items.filter(x=>x.arm&&x.arm.side===d.arm?.side&&dist(mid(x.box),p)<.2)
      .sort((a,b)=>dist(mid(a.box),p)-dist(mid(b.box),p))[0];
   if(d.arm&&last&&dist(d.arm.elbow,last.arm.elbow)<.09){
     const direction=a=>Math.atan2((a.wrist[1]-a.elbow[1])*aspect,a.wrist[0]-a.elbow[0]);
     angle=Math.acos(Math.cos(direction(d.arm)-direction(last.arm)))*180/Math.PI;
   }
   const before=(previous.people||[]).filter((_,i)=>i!==last?.arm?.person).map(mid);
   for(const x of local){
     before.sort((a,b)=>dist(a,x)-dist(b,x));
     if(!before.length||dist(x,before[0])>.15)continue;
     if(dist(x,p)-dist(before[0],p)>.03)outward++;
     before.shift();
   }
 }
 const stallHit=inside(p,stall||[]),motion=angle!==null&&angle>=45&&angle/c.dt>=100;
 const scatter=outward>=2,urgent=!!d.arm&&(motion||scatter);
 const risk=urgent?3:(d.arm&&linked||stallHit||d.weak?1:2);
 return {stallHit,linked,nearby:local.length,outward,angle,motion,urgent,scatter,risk,quiet:risk===1,
  title:urgent?'高优复核 · 手持候选伴随动态':stallHit?'餐饮区内 · 降级留档':risk===1?'低优留档 · 暂无升级证据':'疑似刀具外观 · 请人工核对'};
}
if(typeof module!=='undefined')module.exports={homography,pushEvidence,analyze,inside,area,inspectBlade,allowed};

