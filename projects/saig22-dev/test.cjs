const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('assert')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
let errs=[]
p.on('pageerror',e=>{console.log(e);errs.push(e)})
p.on('request',r=>{if(!/^(blob:|file:)/.test(r.url())) errs.push(r.url())})
const dir=path.resolve('saig22'),s=dir+'/关键截图/'
fs.mkdirSync(s,{recursive:true})
await p.goto(require('url').pathToFileURL(dir+'/index.html').href)
const click=t=>p.getByRole('button',{name:t,exact:true}).first().click({timeout:3000})
const snap=n=>p.screenshot({path:s+n+'.png',fullPage:true})
async function download(selector,name){
 const waiting=p.waitForEvent('download',{timeout:40000})
 await p.locator(selector).first().click()
 const file=await waiting;console.log(file.suggestedFilename());await file.saveAs(__dirname+'/'+name)
}
await snap('01-三套图案')
await p.locator('.work').first().click()
await snap('02-三款产品')
await click('放大冰箱贴')
await download('#single','single.pdf')
await p.waitForTimeout(100)
await click('印刷清单');await snap('03-印刷尺寸')
await click('素材来源');await snap('04-来源追溯')
await download('header .export','default.zip')
await click('图案设计')
await p.fill('input','<bad>');await p.press('input','Enter');assert(await p.locator('input:invalid').count())
await p.fill('input','巴公房子');await p.press('input','Enter')
assert((await p.textContent('h1')).includes('巴公房子'))
await p.evaluate(()=>document.activeElement.blur())
await p.waitForTimeout(500)
await snap('05-现场换题')
await download('header .export','bagong.zip')
await p.setViewportSize({width:390,height:844})
for(let i=0;i<4;i++){
 await p.locator('nav button').nth(i).click()
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.screenshot({path:__dirname+'/m'+i+'.png',fullPage:true})
}
assert.deepStrictEqual(errs,[])
if(fs.existsSync(dir+'/说明.html')){
 await p.goto(require('url').pathToFileURL(dir+'/说明.html').href)
 await p.pdf({path:dir+'/一页说明.pdf',preferCSSPageSize:true,printBackground:true})
}
console.log('OK')
}finally{await b.close()}
})()
