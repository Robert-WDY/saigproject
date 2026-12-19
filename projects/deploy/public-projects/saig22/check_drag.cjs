const {chromium}=require('playwright'),assert=require('node:assert/strict')
const dir='../../../saig22-dev/',site='https://projects.wuduoyi.cn/saig22/'
require('node:fs').mkdirSync(dir,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [1400,390]){
 const p=await browser.newPage({viewport:{width,height:950},isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
 p.on('requestfailed',r=>console.log(r.url(),r.failure()))
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('console',e=>{if(['error','warning'].includes(e.type()))console.log(e.text().slice(0,120))})
 p.setDefaultTimeout(45000)
 if(!process.argv.includes('public'))await p.route(site+'**',r=>{
  const f=new URL(r.request().url()).pathname.slice('/saig22/'.length)
  if(f==='api/status')return r.fulfill({json:{online:true}})
  return r.fulfill({path:'www/'+(f||'index.html')})
 })

 const ready=()=>p.waitForSelector('.freeLayout:not([inert])')
 const layers=()=>p.evaluate(()=>JSON.parse(localStorage['walk-free-v1']).boards[1])
 await p.goto(site+'#customize')
 await ready()
 const box=async s=>{const b=await p.locator(s).first().boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}}
 if(width<500){
  const session=await p.context().newCDPSession(p)
  const touch=(type,point)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]})
  const a=await box('#shelf button'),b=await box('#surface')
  await touch('touchStart',a)
  await p.waitForTimeout(330)
  await touch('touchMove',{x:a.x+10,y:a.y+20})
  await touch('touchMove',b)
  await touch('touchEnd')
  await ready()
  assert.equal((await layers()).length,1)
  await p.tap('#delLayer')
 }else{
  const image=await p.locator('#shelf img').first().evaluate(async img=>Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())))
  const transfer=await p.evaluateHandle(data=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(data)],'upload.jpg',{type:'image/jpeg'}));return dt},image)
  await p.dispatchEvent('#surface','drop',{dataTransfer:transfer})
  await ready()
  assert.equal((await layers())[0].name,'upload.jpg')
  await p.click('#delLayer')
 }
 await p.locator('#shelf .tiles').last().locator('button').first().click()
 await ready()
 const first=(await layers())[0]
 await p.click('#addText');await ready()
 await p.fill('#freeFields textarea','武 汉')
 const pos=await box('#surface')
 await p.mouse.move(pos.x,pos.y)
 await p.mouse.down();await p.mouse.move(pos.x+29,pos.y-14,{steps:6});await p.mouse.up()
 const changed=await layers()
 assert.ok(changed[0].x>first.x&&changed[0].y<first.y&&changed[1].text==='武 汉')
 await p.locator('.grip').first().dragTo(p.locator('.grip').last())
 assert.equal((await layers())[0].text,'武 汉')
 await p.click('#moreLayers summary')
 await p.click('[data-filter=text]')
 assert.equal(await p.locator('.layerRow').count(),1)
 await p.click('[data-filter=image]')
 assert.equal(await p.locator('.layerRow').count(),1)
 await p.click('[data-filter=all]')
 await p.reload()
 await ready()
 assert.equal((await layers())[0].text,'武 汉')
 assert.equal(await p.locator('.layerRow').count(),2)
 assert.deepEqual(errors,[])
 console.log(width,'drag/reorder/restore PASS')
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

