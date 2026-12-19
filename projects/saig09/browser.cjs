const {chromium} = require('playwright')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dest=path.join(__dirname,'proof')
fs.mkdirSync(dest,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:1440,height:910},acceptDownloads:true})
 const errors=[],external=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('request',r=>{if(!/^(http:\/\/127\.0\.0\.1:18909\/|blob:|data:)/.test(r.url()))external.push(r.url())})
 const click=s=>page.locator(s).click()
 const shot=async name=>{await page.waitForFunction(()=>[...document.images].every(i=>!i.src||i.complete&&i.naturalWidth>0));await page.screenshot({path:path.join(dest,name+'.png'),fullPage:name!=='00-gallery'})}
 const run=async q=>{
   await page.fill('#q',q)
   let res=page.waitForResponse(r=>r.url().endsWith('/search')&&r.request().postDataJSON().query.q===q,{timeout:90000})
   const t=Date.now()
   await click('#form .primary')
   const ans=await (await res).json()
   await page.waitForFunction(n=>document.querySelectorAll('.tile').length===n&&[...document.querySelectorAll('.tile img')].every(i=>i.complete&&i.naturalWidth>0),ans.ids.length)
   return {...ans,uiMs:Date.now()-t}
 }
 const save=async (s,file)=>{
   let dl=page.waitForEvent('download');await click(s)
   await (await dl).saveAs(path.join(dest,file+'.zip'))
 }
 await page.goto('http://127.0.0.1:18909/')
 await page.waitForSelector('.tile')
 assert.equal(await page.locator('.tile').count(),32)
 await shot('00-gallery')
 for(const k of ['商品','物品','动作','街景']){
  await click('[data-kind="'+k+'"]')
  await page.waitForSelector('.tile')
  assert.ok((await page.locator('.rank').allTextContents()).every(t=>t===k))
 }
 await click('#reset')
 const product=await run('蓝色耳机的商品图')
 assert.equal(product.ids[0],'18')
 await shot('06-product')
 const action=await run('正在往杯子里倒水')
 assert.equal(action.ids[0],'21')
 await shot('07-action')
 const related=await run('蓝色耳机')
 assert.ok(related.ids.includes('18')&&related.ids.includes('22'))
 await shot('08-related')
 await run('下午三点后穿红外套背黑色双肩包的人')
 assert.equal(await page.locator('.tile img').first().getAttribute('src'),'/img/01')
 assert.ok((await page.textContent('#live')).includes('· 0'),'复测需新开空现场库')
 await shot('01-search')
 await save('#export','batch')
 await click('.tile:first-child')
 await shot('02-detail')
 await save('#one','one')
 await click('#detail .close')
 await click('#reset')
 await page.selectOption('#camera','A')
 await page.fill('#start','15:10')
 await page.fill('#end','15:30')
 let filtered=await run('红外套黑背包')
 assert.deepEqual(filtered.ids,['01'])
 await shot('03-filter')
 await click('#reset')
 await click('#upload')
 const uploads=['17','21','27','31','12','01'].map((n,i)=>({name:'test-'+(6-i)+'.png',mimeType:'image/png',buffer:fs.readFileSync(path.join(__dirname,'sample',n+'.png'))}))
 await page.setInputFiles('#files',uploads)
 await page.selectOption('#newCam','C')
 await page.fill('#newTime','17:09')
 await shot('04-import')
 let before=Date.now()
 await click('#build')
 await page.waitForFunction(()=>document.querySelector('#notice').innerText.includes('已入库 6 张'),null,{timeout:160000})
 let importMs=Date.now()-before
 const live=await run('用铁锤把钉子敲进木头')
 assert.equal(live.hits[0].camera,'C')
 assert.equal(live.hits[0].time,'17:09')
 const matches=await page.evaluate(async()=>{
   const a=await Promise.all([document.querySelector('.tile img').src,'/img/31'].map(async src=>{
    const img=new Image();img.src=src;await img.decode()
    let c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);return c.toDataURL()
   }));return a[0]===a[1]
 })
 assert.ok(matches)
 await shot('05-live')
 page.once('dialog',d=>d.accept())
 await click('#clear')
 await page.waitForSelector('.empty')
 await click('#demo')
 const times=[],street=[]
 for(const [q,expected] of require('./gold.json').slice(0,10)){
  const r=await run(q)
  street.push({q,expected,ids:r.ids,hit:r.ids.includes(expected)})
  times.push(r.uiMs)
 }
 await page.setViewportSize({width:390,height:844})
 await run('蓝色耳机')
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 await shot('mobile')
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 let proof={times,street,product,action,related,importMs,live,filtered,matches,external,errors}
 fs.writeFileSync(path.join(dest,'browser.json'),JSON.stringify(proof,null,2))
 console.log(JSON.stringify({times,importMs,live:live.uiMs,matches}))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
