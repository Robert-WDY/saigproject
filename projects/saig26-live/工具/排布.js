const $=id=>document.getElementById(id), esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const labels=['活动需求','布置与点位','效果示意','物料清单','价格与报价']
const credit=(file,who,lic,sa=false)=>'<a target="_blank" rel="noopener" href="https://commons.wikimedia.org/wiki/File:'+file+'">'+who+'</a> · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/'+(sa?'by-sa':'by')+'/'+lic+'/">CC BY'+(sa?'-SA':'')+' '+lic+'</a>'
const samples=[
 {key:'a',title:'江城创意发布日',mode:'发布会',w:16,d:12,n:48,budget:6000,color:'#2346bd',memo:'舞台居中，观众分区入座。保留入口签到和中轴通道，避开两侧立柱。',zones:[2,13].flatMap(x=>[4.1,8.1].map(y=>({x,y,a:1,b:1}))),photo:assets['saig-main'],extra:assets['saig-left'],credit:'SAIG 赛场 · 来图 2 张，同场不同视角',inspo:assets.seating,source:credit('WikiConference_North_America_2024_-_Main_hall,_empty.jpg','Jdforrester','4.0'),ref:'舞台视线与座席',idea:'深蓝背板配橙色日轮，座椅呼应主色。两侧柱位留空，进场前检查最后一排视线。'},
 {key:'b',title:'沿江手作市集',mode:'市集',w:20,d:14,n:12,budget:6500,color:'#a14432',memo:'入口签到，双侧设摊。以陶器与木色为主，远端留出合影区。',zones:[],photo:assets.hall,credit:'新奥尔良展厅 · '+credit('Empty_exhibits_hall,_ALA_Liblearnx,_convention_center,_warehouse_district,_New_Orleans,_Louisiana,_USA.jpg','Cory Doctorow','2.0',true),inspo:assets.clay,source:credit('Collection_of_traditional_clay_pots_displayed_outdoors_in_a_craft_market.jpg','Shixart1985','2.0'),ref:'陶器与陈列层次',idea:'陶土红与原木色呼应。入口先签到，再沿两侧选物，远端背板供合影。展品由摊主自备。'}
]
const catalog={
 A:['主题背板','铝架绷布',6,.4,2.8,168000],B:['演讲台面','覆毯拼装板',6,2,.3,216000],
 C:['观众椅','钢架软垫',.5,.5,.85,2850],D:['展售台','木纹板',1.8,.75,.9,29500],
 E:['接待台','贴膜木作',1.6,.6,1,46000],F:['导视牌','配重底座写真板',.7,.4,1.8,15500]}
const prices=Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,v[5]]))
let job,points=[],current=0,dirty=false,loading=0
const money=c=>'¥'+(c/100).toFixed(2),num=x=>+x.toFixed(3)
function intersects(r,t){
 return r.x<t.x+t.a-1e-6 && t.x<r.x+r.a-1e-6 && r.y<t.y+t.b-1e-6 && t.y<r.y+r.b-1e-6
}
function layout(j){
 const zones=j.zones||[]
 if(j.base && Math.abs(j.baseRatio*j.d/j.w-1)>.025)throw Error('底图宽深比 '+j.baseRatio.toFixed(2)+'，填写比例 '+(j.w/j.d).toFixed(2)+'。请核对净尺寸，或裁剪底图至净区后重传。')
 const aisle={x:j.w/2-1,y:3.1,a:2,b:j.d-3.1}
 for(const zone of zones){
  if(zone.x+zone.a>j.w+1e-6||zone.y+zone.b>j.d+1e-6)throw Error('禁摆区超出边界，请先清除旧柱位或调整净尺寸。')
  if(intersects(zone,aisle))throw Error('禁摆区占用中央通道，需调整可用净区。')
 }
 const list=[],w=j.w,d=j.d,mid=w/2,market=j.mode==='市集'
 function place(k,x,y){
  const [title,material,a,b,h]=catalog[k],id=k+String(1+list.filter(r=>r.k===k).length).padStart(2,'0')
  const r={k,id,x:num(x),y:num(y),a,b,h,title,material}
  if(zones.some(t=>intersects(r,t)))throw Error('禁摆区与'+title+'冲突，请重新选择净区。')
  if(x<0||y<0||x+a>w||y+b>d||intersects(r,aisle)||list.some(t=>intersects(r,t)))throw Error('点位重叠或越界，请调整场地。')
  list.push(r)
 }
 place('A',mid-3,.4)
 if(!market)place('B',mid-3,1)
 const step=market?2.35:.68,pitch=market?1.60:1,start=market?3:4.2
 const cols=Math.floor((mid-1.65)/step),rows=Math.floor((d-2.1-start-(market?.75:.5))/pitch)+1
 const k=market?'D':'C', [, ,a,b]=catalog[k],slots=[]
 // Prefer short rows near the center before filling the outer edges.
 for(let i=0;i<2*cols*rows;i++){
  const col=Math.floor(i/2)%cols,row=Math.floor(i/(cols*2))
  const offset=1+col*step
  const x=num(i%2?mid+offset:mid-offset-a),y=num(start+row*pitch)
  if(!zones.some(t=>intersects({x,y,a,b},t)))slots.push({x,y,col,row})
 }
 if(j.n>slots.length)throw Error('当前布置最多容纳 '+slots.length+' 个'+(market?'摊位':'座位')+'。请扩大场地或减少数量。')
 let limit=market?1:6
 while(slots.filter(s=>s.col<limit).length<j.n)limit++
 for(const {x,y} of slots.filter(s=>s.col<limit).slice(0,j.n))place(k,x,y)
 place('E',1,d-1.5);place('F',w-1.7,d-1.4)
 return list
}
function items(){
 return Object.keys(catalog).map(k=>{const rows=points.filter(p=>p.k===k)
 return {...rows[0],qty:rows.length,last:rows.at(-1)?.id,cost:prices[k]*rows.length}}).filter(r=>r.qty)
}
function total(){return items().reduce((s,r)=>s+r.cost,0)}
function original(){
 const s=samples.find(s=>s.key===job.key)
 return s&&!job.base&&['mode','w','d','n','title','memo','color','zones'].every(k=>JSON.stringify(s[k])===JSON.stringify(job[k]))
}
function costNote(){
 if(!job.budget)return '未设预算上限'
 const gap=Math.round(job.budget*100)-total(),rate=prices[job.mode==='市集'?'D':'C']
 if(gap>=0)return '预算内 · 余 '+money(gap)
 const cut=rate?Math.ceil(-gap/rate):Infinity
 return '超预算 '+money(-gap)+(cut<job.n?'，可将数量降至 '+(job.n-cut)+(job.mode==='市集'?' 摊':' 席')+' 或调整单价':'，请复核固定项或增加预算')
}
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const card=(title,html,cls='')=>'<article class="'+cls+'"><h2>'+title+'</h2>'+html+'</article>'
function title(client=false){return '<div class="summary"><div><div class="tag">'+job.mode+'　/　'+job.w+' × '+job.d+' m　/　'+points.length+' 个点位</div><h1>'+esc(job.title)+'</h1></div><div><b>'+money(total())+'</b><small>'+(client?'单场物料估价':costNote())+'</small></div></div>'}



