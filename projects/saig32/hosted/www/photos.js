const shotLinks={
 "4-0": [
  "https://dimg04.c-ctrip.com/images/1mc0h12000iijnqyx174F_W_1280_853_R5_Q70.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "4-1": [
  "https://dimg04.c-ctrip.com/images/1mc1f12000h1rhbs99B47_W_1280_853_R5_Q70.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "4-2": [
  "https://dimg04.c-ctrip.com/images/1mc1x12000iijnza10D85_W_1280_853_R5_Q70.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "12-6": [
  "https://dimg04.c-ctrip.com/images/1mc3q12000iijs2yb5C49_Z_1280_853_R50_Q90.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "12-12": [
  "https://dimg04.c-ctrip.com/images/1mc6u12000iijie2pB504_Z_1280_853_R50_Q90.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "12-13": [
  "https://dimg04.c-ctrip.com/images/1mc6412000iijejuy836B_Z_1280_853_R50_Q90.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "12-11": [
  "https://dimg04.c-ctrip.com/images/1mc3e12000h13k1mw55F2_Z_1280_853_R50_Q90.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "4-4": [
  "https://dimg04.c-ctrip.com/images/1mc3z12000iijrjv42A3E_W_1280_853_R5_Q70.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "4-6": [
  "https://dimg04.c-ctrip.com/images/1mc2c12000h13pxno8B98_W_1280_853_R5_Q70.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "12-23": [
  "https://dimg04.c-ctrip.com/images/1mc4k12000iikk9bt9674_R_600_360_Q70.jpg",
  "https://hotels.ctrip.com/hotels/124576571.html"
 ],
 "8-3": [
  "https://dimg04.c-ctrip.com/images/1mh3512000ufgs6trFD63_D_180_180.jpg?proc=autoorient",
  "https://you.ctrip.com/sight/wuhan145/1489529.html"
 ],
 "8-5": [
  "https://dimg04.c-ctrip.com/images/1mh3e12000ufgon4sF841_D_180_180.jpg?proc=autoorient",
  "https://you.ctrip.com/sight/wuhan145/1489529.html"
 ],
 "9-4": [
  "https://dimg04.c-ctrip.com/images/1mh3q12000scb0gnrB574_D_180_180.jpg?proc=autoorient",
  "https://you.ctrip.com/sight/wuhan145/119534.html"
 ],
 "9-3": [
  "https://dimg04.c-ctrip.com/images/1mh7412000scarot3B0B9_D_180_180.jpg?proc=autoorient",
  "https://you.ctrip.com/sight/wuhan145/119534.html"
 ],
 "10-2": [
  "https://dimg04.c-ctrip.com/images/0100a12000a0o8p3n3A59_D_350_230_Q90.png?proc=autoorient",
  "https://you.ctrip.com/food/wuhan145/16489942-dianping179289645.html"
 ],
 "10-3": [
  "https://dimg04.c-ctrip.com/images/0104r12000a0o8lby7CE6_D_350_230_Q90.png?proc=autoorient",
  "https://you.ctrip.com/food/wuhan145/16489942-dianping179289645.html"
 ],
 "11-2": [
  "https://dimg04.c-ctrip.com/images/0101b12000mag1lib97A6_D_350_230_Q90.jpg?proc=autoorient",
  "https://you.ctrip.com/food/wuhan145/5285840-dianping15766205.html"
 ],
 "11-4": [
  "https://dimg04.c-ctrip.com/images/10030900000046z601F2C_D_350_230_Q90.jpg?proc=autoorient",
  "https://you.ctrip.com/food/wuhan145/5285840-dianping15766205.html"
 ]
}
const galleries={
 exterior:['巴公房子外观','Bagong House exterior','4-0','4-1'],
 entrance:['巴公邸酒店入口','Hotel entrance','4-2'],
 courtyard:['巴公房子红砖庭院','Brick courtyard','12-6'],
 room:['巴公邸客房示例','Guest rooms','12-12','12-13'],
 interior:['酒店起居空间','Hotel interiors','12-11','4-4'],
 restaurant:['酒店用餐空间','Hotel dining area','4-6','12-23'],
 street:['黎黄陂路街景','Lihuangpi Road','8-3','8-5'],
 river:['汉口江滩','Hankou riverfront','9-4','9-3'],
 beef:['刘记三狗牛肉面馆','San Gou Beef Noodles','10-2','10-3'],
 noodles:['蔡林记 · 户部巷店','Cai Lin Ji · Hubu Lane','11-2','11-4']
}
for(const [key,[zh,en,k]] of Object.entries(galleries)){
 facts[key]={id:key,zh:zh+'实拍。',en:'Photos · '+en+'.',refs:[['携程 · '+zh,'Ctrip · '+en,shotLinks[k][1]]]}
}
facts.unpictured={id:'unpictured',zh:'暂时没有核实过的对应照片，可以向前台确认。',en:'I don’t have a verified photo of that. Please check with reception.',refs:facts.unknown.refs}
const byTopic={history:['exterior'],restoration:['courtyard'],heritage:['exterior'],checkin:['entrance'],address:['entrance'],amenities:['interior'],dining:['restaurant'],nearby:['street','river'],food:['beef','noodles']}
function photoKeys(s){
 const tests={room:/卧室|客房|房间|套房|床铺|bedroom|guest ?room|\brooms?\b|suite/i,interior:/酒店内|室内|内部|里面|客厅|起居|interior|inside/i,restaurant:/餐厅|餐馆内|用餐环境|restaurant|dining area/i,courtyard:/天井|庭院|中庭|courtyard/i,entrance:/门口|入口|大门|entrance/i,river:/江滩|riverfront/i,street:/黎黄陂|lihuangpi/i,beef:/牛肉面|三狗|beef noodles/i,noodles:/热干面|蔡林记|hot dry noodles|reganmian/i,exterior:/外观|红砖楼|外立面|exterior/i}
 return Object.keys(tests).filter(k=>tests[k].test(s))
}
function realReply(q,prev,ui){
 const lang=replyLanguage(q,ui)
 const askPhoto=/图|照[片相]|实拍|实景|长啥样|长什么样|啥样|看看|看下|photo|pic\b|pics|picture|image|look like|show me/i.test(q)
 if(/路线图|地图|时间表|示意图|map|diagram/i.test(q))return null
 let keys=photoKeys(q)
 if(!askPhoto&&!/热干面|牛肉面|客房环境|房间怎么样|酒店内部|房间装修/.test(q))return null
 if(askPhoto&&/泳池|浴室|洗手间|健身房|大堂|pool|bathroom|gym|lobby|早餐|breakfast/i.test(q)&&!keys.includes('restaurant'))keys=['unpictured']
 if(!keys.length){
  if(/附近|景点|周边|nearby|sights/i.test(q))keys=['nearby']
  else if(/美食|小吃|吃的|food|snack/i.test(q))keys=['food']
  else if(/酒店|hotel/i.test(q))keys=['exterior','room']
  else if(/巴公|建筑|房子|building|house/i.test(q))keys=['exterior']
  else if(/再|还有|刚才|那|它|发张|有图|more|that|it|another/i.test(q))keys=prev.filter(k=>galleries[k]||byTopic[k])
 }
 if(!keys.length&&/随便|图片|照片|实拍|photo|image/i.test(q))keys=['unpictured']
 if(!keys.length)return null
 if(keys.length===1&&keys[0]==='interior')keys.push('room')
 return {lang,engine:'local',parts:keys.slice(0,4).map(k=>facts[k])}
}
function showPhotos(body,id,en,q){
 const named=photoKeys(q).filter(k=>['street','river','beef','noodles','courtyard'].includes(k))
 const keys=galleries[id]?[id]:named.length?named:byTopic[id]
 if(!keys)return false
 const specific=photoKeys(q).filter(k=>keys.includes(k))
 for(const key of specific.length?specific:keys){
  if(body.querySelector('[data-gallery="'+key+'"]'))continue
  const [zh,title,...ids]=galleries[key]
  const row=elem('div','photos','',body)
  row.dataset.gallery=key
  for(const k of keys.length>1&&!specific.length?ids.slice(0,1):ids){
   const [url,source]=shotLinks[k]
   const fig=elem('figure','','',row)
   const link=elem('a','', '',fig)
   link.href=url;link.target='_blank';link.rel='noreferrer'
   const img=elem('img','','',link)
   img.alt=en?title:zh;img.referrerPolicy='no-referrer';img.loading='lazy'
   img.onerror=()=>{link.textContent=en?'Open original photo':'查看原图'}
   img.src=url
   const cap=elem('figcaption','', '',fig)
   elem('span','',img.alt,cap)
   const ref=elem('a','',en?'Photo · Ctrip ↗':'图源 · 携程 ↗',cap)
   ref.href=source;ref.target='_blank';ref.rel='noreferrer'
  }
 }
 return true
}
