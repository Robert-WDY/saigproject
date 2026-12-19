const {chromium}=require('playwright'),assert=require('node:assert/strict')
const dir='../../../saig22-dev/',site='https://projects.wuduoyi.cn/saig22/'
require('node:fs').mkdirSync(dir,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [1400]){
 const p=await browser.newPage({viewport:{width,height:950},isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('console',e=>{if(['error','warning'].includes(e.type()))console.log(e.text().slice(0,120))})
 p.setDefaultTimeout(45000)
 if(!process.argv.includes('public'))await p.route(site+'**',r=>{
  const f=new URL(r.request().url()).pathname.slice('/saig22/'.length)
  if(f==='api/status')return r.fulfill({json:{online:true}})
  return r.fulfill({path:'www/'+(f||'index.html')})
 })

 await p.goto(site+'#d1c31a331cc0de125cbd880500e4daaf')
 await p.waitForSelector('.card .media')
 const download=p.waitForEvent('download',{timeout:90000})
 await p.click('#pack')
 await (await download).saveAs(dir+'batchOne.zip')
 assert.deepEqual(errors,[])
 console.log('batch PASS')
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
