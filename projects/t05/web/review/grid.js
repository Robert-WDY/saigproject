"use strict";
const cx=c=>c.box[0]+c.box[2]/2,cy=c=>c.box[1]+c.box[3]/2;
const mid=a=>a.length?a.slice().sort((a,b)=>a-b)[a.length>>1]:0;
const numeric=s=>String(s).normalize('NFKC').trim().replace(/^[¥￥$]\s*|元$|\s/g,'');
const asNum=s=>/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(numeric(s))?numeric(s).replaceAll(',',''):'';
// Find recurring numeric columns using the other lines of this page, including headers split over two cells.
function bands(cells,width){
 const nums=cells.filter(c=>asNum(c.text)),groups=[],height=mid(nums.map(c=>c.box[3]))||15;
 for(const c of nums.sort((a,b)=>cy(a)-cy(b))){
  const g=groups.at(-1);
  if(g&&cy(c)-mid(g.map(cy))<=height*.68)g.push(c);else groups.push([c])
 }
 for(const g of groups)g.sort((a,b)=>cx(a)-cx(b));
 const seeds=groups.filter(g=>g.length>=3&&cx(g.at(-3))>width*.16);
 if(seeds.length<2)return [];
 const centers=[-3,-2,-1].map(i=>mid(seeds.map(g=>cx(g.at(i)))));
 const radius=centers.map((x,i)=>Math.min(width*.08,Math.min(x-(centers[i-1]||0),(centers[i+1]||width)-x)*.48));
 const result=[];
 for(const g of groups){
  const cols=centers.map((x,i)=>g.filter(c=>Math.abs(cx(c)-x)<radius[i]).sort((a,b)=>Math.abs(cx(a)-x)-Math.abs(cx(b)-x))[0]);
  if(cols.filter(Boolean).length<2)continue;
  const y=mid(cols.filter(Boolean).map(cy));
  const id=g.find(c=>cx(c)<centers[0]-radius[0]&&cx(c)<width*.3&&/^\d{1,4}$/.test(c.text));
  result.push({cols,y,id,centers,radius,height})
 }
 return result
}
