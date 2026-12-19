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

 p.setDefaultTimeout(20000)
 const click=s=>p.locator(s).first().click(),shot=name=>p.screenshot({path:dir+name+width+'.png'}),ready=()=>p.waitForSelector('.freeLayout:not([inert])')
 const dl=async (sel,file)=>{
  const d=p.waitForEvent('download',{timeout:24000})
  await click(sel);await (await d).saveAs(dir+file);await ready()
 }
 await p.goto(site+'#customize')
 await ready()
 const layer=()=>p.evaluate(()=>JSON.parse(localStorage['walk-free-v1']).boards)
 const pic=p.locator('#shelf button').nth(3)
 await shot('start')
 if(width>500)await pic.dragTo(p.locator('#surface'))
 else await pic.tap()
 await ready()

 await p.waitForSelector('#free-angle')
 await p.locator('#free-angle').evaluate(e=>{e.value=-7;e.dispatchEvent(new Event('input'))})
 await click('#addText');await ready()
 await p.fill('#freeFields textarea','巴公暮色')
 assert.equal((await layer())[1][0].angle,-7)
 await shot('studio')
 await click('#sceneView')
 await p.waitForFunction(()=>document.querySelector('#surface').width===1500)
 await shot('tote')
 if(width>500){
  await dl('#exportPhoto','tote.png')
  await dl('#exportPDF','tote.pdf')
 }
 await click('[data-mode="0"]')
 await click('#backView')
 await p.fill('#oneRecipient','小林')
 await p.fill('#oneCode','43001')
 await p.fill('#oneAddress','湖北省武汉市江岸区\n巴公房子 文创小店')
 await p.fill('#oneWords','夕阳把红砖照得发亮，\n下次一起走走吧。')
 await click('#exportPDF');await ready()
 assert.match(await p.textContent('#freeInfo'),/6 位/)
 await p.fill('#oneCode','430014')
 await p.evaluate(()=>document.fonts.ready)
 await shot('post')
 if(width>500)await dl('#exportPDF','post.pdf')
 await click('#designView')
 await click('#layerList .layerRow:last-child button')
 await p.locator('#free-angle').evaluate(e=>{e.value=0;e.dispatchEvent(new Event('input'))})
 await p.locator('#free-width').evaluate(e=>{e.value=155;e.dispatchEvent(new Event('input'))})
 await shot('front')
 if(width>500)await dl('#exportPDF','post.pdf')
 await click('[data-mode="2"]')
 for(const [i,shape] of ['票根','拱窗','花窗','方形'].entries()){
  await click('#freeShapes button:nth-child('+(i+1)+')')
  await click('#layerList .layerRow:last-child button')
  await p.locator('#free-width').evaluate(e=>{e.value=101;e.dispatchEvent(new Event('input'))})
  const d=p.waitForEvent('download')
  await click('#exportPDF')
  const pdf=await d
  assert.equal(pdf.suggestedFilename(),shape+'-成品.pdf')
  await pdf.saveAs(dir+'cut-'+width+'-'+i+'.pdf');await ready()
 }
 await click('#freeShapes button:nth-child(3)')
 if(width>500){
  await click('#moreExports summary');await dl('#freeZip','magnet.zip')
 }
 await shot('cut')
 await click('#moreExports summary');await click('#toBag');await ready()
 assert.equal((await layer())[1].length,3)
 await click('#delLayer')
 assert.equal((await layer())[1].length,2)
 await click('#undoFree')
 assert.equal((await layer())[1].length,3)
 await click('#moreLayers summary')
 await p.selectOption('#arrange','row')
 const row=(await layer())[1]
 assert.ok(row[0].x<row[2].x)
 await click('#layerList .layerRow:last-child button')
 await click('#freeFields details summary')
 await p.selectOption('#layerShape','花窗')
 await p.locator('#crop-zoom').evaluate(e=>{e.value=130;e.dispatchEvent(new Event('input'))})
 assert.equal((await layer())[1][0].zoom,130)
 await shot('combo')
 await click('#sceneView')
 await p.waitForFunction(()=>document.querySelector('#surface').width===1500)
 if(width>500)await dl('#exportPhoto','combo.png')
 await click('#leaveFree')
 await click('#cases a')
 await p.waitForURL(/#[a-f0-9]{32}$/)
 await click('.card .media')
 await ready()
 assert.equal(await p.locator('#custom').count(),0)
 assert.deepEqual(errors,[])
 console.log(width,'PASS')
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})


