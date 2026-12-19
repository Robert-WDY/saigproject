const cardTopics={
 breakfast:['早餐时段','Breakfast hours'],weekday:['工作日早餐','Weekday breakfast'],weekend:['周末早餐','Weekend breakfast'],
 history:['巴公房子的故事','Bagong House'],restoration:['红砖与庭院','Brickwork & courtyards'],heritage:['历史保护','Heritage'],
 metro:['地铁到店','By metro'],airport_hankou:['机场与火车站','From the airport or station'],
 address:['给司机看','Show your driver'],nearby:['汉口散步','Explore Hankou'],food:['附近美食','Local food'],
 checkin:['入住','Check-in'],checkout:['退房','Check-out'],bags:['行李寄存','Luggage storage'],desk:['联系酒店','Contact the hotel']
}
function pictureReply(s,prev,ui){
 const real=realReply(s,prev,ui);if(real)return real
 if(!/发.{0,5}图|配图|来.{0,4}图|图片|照片|示意图|路线图|时间表|看看.{0,6}(样子|外观)|长啥样|长什么样|有图|图呢|图看|photo|picture|diagram|image|look like|route map/i.test(s))return null
 const lang=replyLanguage(s,ui)
 let id=matchGuest(s,[]).find(k=>cardTopics[k])
 if(/外观|巴公房子|楼房|建筑|building|house|酒店照片/i.test(s)&&!id)id='history'
 if(/地铁|线路图|路线图|metro|subway/i.test(s)&&!id)id='metro'
 if(!id&&/客房|房间|泳池|浴室|大堂|room|pool|lobby|bathroom/i.test(s))return null
 if(!id)id=prev.find(k=>cardTopics[k])
 if(!id&&/照片|图片|photo|picture|image/i.test(s))id='unpictured'
 if(!id)return null
 return {lang,engine:'local',parts:[facts[id]]}
}
function drawCard(id,en){
 const t=(z,e)=>en?e:z
 const text=(x,y,str,size=29,color='#fff4dd')=>'<text x="'+x+'" y="'+y+'" font-family="Arial, Microsoft YaHei, sans-serif" font-size="'+size+'" fill="'+color+'">'+str+'</text>'
 const gold='#ffce91'
 let art=text(32,42,'BAGONG HOUSE     /     WUHAN',20,gold)
 const row=(y,label,val)=>text(32,y,label,25,gold)+text(270,y,val,32)
 if(['history','restoration','heritage'].includes(id)){
  art+='<svg x="318" y="0" width="402" height="268" viewBox="0 0 560 463" preserveAspectRatio="xMidYMid slice">'+document.querySelector('#house').innerHTML+'</svg>'
  art+=text(32,119,t('巴公房子','Bagong House'),38)+text(32,170,'1901 – 1910',29)+text(32,229,t('建筑示意 · 非实景','Illustration, not a photo'),21,gold)
 }else if(['metro','airport_hankou','food','nearby'].includes(id)){
  const stops={
   metro:[t('地铁 1 / 6 号线','Metro lines 1 / 6'),t('大智路 A 口','Dazhi Rd · A'),t('步行约 16 分钟','Walk ~16 min')],
   airport_hankou:[t('地铁 2 号线','Metro line 2'),t('江汉路站','Jianghan Rd'),t('打车至酒店','Taxi to hotel')],
   nearby:[t('黎黄陂路','Lihuangpi Rd'),t('江汉路','Jianghan Rd'),t('汉口江滩','Riverfront')],
   food:[t('兰陵路','Lanling Rd'),t('吉庆街','Jiqing St'),t('蔡锷路','Cai’e Rd')]
  }[id]
  art+='<path d="M125 119H595" stroke="#ffc48a" stroke-width="4"/>'
  stops.forEach((s,i)=>{art+='<circle cx="'+(125+235*i)+'" cy="119" r="12" fill="#fff4dd"/><g text-anchor="middle">'+text(125+235*i,179,s,25)+'</g>'})
  art+=text(32,238,t('行程示意 · 不按比例','Suggested route · not to scale'),20,gold)
 }else if(['breakfast','weekday','weekend'].includes(id)){
  art+=row(120,t('周一至周五','Mon – Fri'),'07:00 – 10:00')+row(195,t('周六、周日','Sat – Sun'),'07:00 – 10:30')+text(32,242,t('武汉当地时间 · 单点早餐','Wuhan local time · À la carte'),20,gold)
 }else if(['checkin','checkout','bags'].includes(id)){
  art+=row(103,t('入住','Check-in'),t('15:00 起','From 3 pm'))+row(164,t('退房','Check-out'),t('12:00 前','By noon'))+row(225,t('行李寄存','Bag storage'),t('免费','Free'))
 }else{
  art+=text(32,108,'武汉风貌巴公邸酒店',40)+text(32,171,'武汉市江岸区洞庭街 73 号',35)+text(32,230,'+86 27 5932 5588',29,gold)
 }
 const src='<svg xmlns="http://www.w3.org/2000/svg" width="720" height="268"><rect width="720" height="268" fill="#803427"/>'+art+'</svg>'
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src)
}
function renderFact(body,part,lang,turn){
 const en=lang==='en',id=part.id,label=cardTopics[id]?.[+en]
 if(label)elem('h3','fact-title',label,body)
 const lines=part[lang].split(/(?<=。)|(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean)
 lines.forEach((s,i)=>{
  const p=elem('p',i?'detail':'lead','',body)
  for(const chunk of s.split(/(\b\d{1,2}:\d{2}|\b19\d{2}\b|\b20\d{2}\b|\d+ 点|\d+ (?:am|pm)\b)/i))
   if(/^\d/.test(chunk)&&chunk.length<=9)elem('strong','',chunk,p)
   else p.append(chunk)
 })
 if(turn.data.engine!=='memory'&&showPhotos(body,id,en,turn.q))return
 if(!label||turn.data.engine==='memory'||body.querySelector('figure'))return
 const fig=elem('figure','visual','',body)
 const img=elem('img','','',fig)
 img.alt=label
 img.src=drawCard(id,en)
 const caption=elem('figcaption','','',fig)
 elem('span','',en?'Illustrated guide':'自绘示意图',caption)
 const save=elem('button','',en?'Save image':'保存图片',caption)
 save.onclick=async()=>{
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=1440;canvas.height=536
  canvas.getContext('2d').drawImage(img,0,0,1440,536)
  const a=document.createElement('a')
  a.href=canvas.toDataURL();a.download='Bagong-'+id+'.png';a.click()
 }
}
