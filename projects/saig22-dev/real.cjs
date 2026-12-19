const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert'),path=require('path')
;(async()=>{
const live=process.argv[2]==='new',actual=process.argv[2]==='actual'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:950},acceptDownloads:true})
const screenshots=__dirname+(live||actual?'/road/':'/gude/')
fs.mkdirSync(screenshots,{recursive:true})
const snap=async(n)=>await p.screenshot({path:screenshots+n+'.png',fullPage:true})
p.on('pageerror',err=>console.log('JS error',err));p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
try{
 const url='http://127.0.0.1:18222/'
 const file=actual?'/road.id':'/live.id'
 await p.goto(url+(live?'':'#'+fs.readFileSync(__dirname+file,'utf8').trim()))
 if(live){
  await p.fill('input','武汉黎黄陂路')
  await p.locator('form button').click()
  await p.waitForURL(/#[0-9a-f]{32}/,{timeout:6000})
  fs.writeFileSync(__dirname+'/road.id',p.url().split('#')[1])
  await snap('01-查询')
 }
 await p.waitForFunction(()=>document.querySelectorAll('article').length===3||document.querySelector('#status').textContent.includes('没有生成'),null,{timeout:200000})
 if(!await p.locator('article').count())throw Error(await p.textContent('#detail'))
 if(live)await snap('02-取材')
 await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('新图已生成')||!document.querySelector('#retry').hidden,null,{timeout:420000})
 console.log(await p.textContent('#status'))
 await snap('03-三张新图')
 if(await p.locator('#pack').isDisabled())throw Error(await p.textContent('#grid'))
 await p.locator('.media').nth(1).click()
 await p.fill('textarea','见字如面。\n下回一起去这里走走吧。')
 await p.waitForTimeout(600);await snap('04-寄语')
 await p.fill('textarea','')
 await p.locator('#types button').nth(2).click();await snap('05-帆布袋')
 await p.locator('#types button').last().click()
 const waiting=p.waitForEvent('download',{timeout:60000})
 await p.locator('#pack').click()
 const f=await waiting;console.log(f.suggestedFilename());await f.saveAs(screenshots+'sample.zip')
 await p.setViewportSize({width:390,height:844});await snap('mobile');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 console.log('PASS')
}finally{await browser.close()}
})()
