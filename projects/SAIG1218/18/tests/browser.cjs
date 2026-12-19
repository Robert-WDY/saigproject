const {chromium}=require('playwright'), assert=require('node:assert/strict'),path=require('path'),cases=require('./cases.json')
const url='http://127.0.0.1:18218/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+path.resolve('tests/1.wav')+'%noloop']})
 try{
 const p=await browser.newPage({viewport:{width:1400,height:940},locale:'zh-CN'})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
 p.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
 p.setDefaultTimeout(5500)
 const click=k=>p.locator('[data-act="'+k+'"]:visible').first().click()
 const snap=async(name,fullPage=true)=>{await p.waitForTimeout(210);await p.screenshot({path:'screens/'+name+'.png',fullPage})}
 const fill=(s,v)=>p.fill(s,v)
 const metrics=()=>p.locator('.metrics strong').allTextContents()
 await p.goto(url)
 await snap('01-记账台')
 const base=await metrics()
 await click('mic')
 await p.waitForSelector('[data-act=finish]')
 await p.waitForTimeout(4200)
 await click('finish')
 await p.waitForSelector('#words')
 console.log('fake mic',await p.inputValue('#words'))
 assert.equal(await p.inputValue('.money'),'540.00')
 await click('close')
 for(let i=1;i<=10;i++){
   await click('type')
   await p.setInputFiles('#audiofile','tests/'+i+'.wav')
   await p.waitForFunction(()=>document.querySelector('#words')?.value)
   const fields=await p.locator('.draft').evaluateAll(els=>els.map(el=>[...el.querySelectorAll('select,input')].map(x=>x.value)))
   assert.deepEqual(fields,cases[i-1].slice(1).map(([k,n,q,u,c])=>[k,n,String(q),u,(c/100).toFixed(2)]))
   if(i===10)await snap('02-语音核对',false)
   await click(i===10?'save':'close')
 }
 console.log('audio import 10/10')
 for(const group of ['blind','holdout','verify','regression']){
  const cases=require('../'+group+'.json')
  let total=0
  for(const [j,[sentence,kind,value]] of cases.entries()){
   await click('type')
   await p.setInputFiles('#audiofile','tests/'+group+(j+1)+'.wav')
   await p.waitForFunction(()=>document.querySelector('#words')?.value)
   const money=await p.inputValue('.money')
   const gotKind=await p.inputValue('.kind')
   const name=await p.inputValue('.name')
   if(group==='verify' && j===5)assert.equal(name,'油')
   if(money===value.toFixed(2)&&gotKind===(kind==='收入'?'sale':'buy')) total++
   else console.log(group,j+1,'mismatch',await p.inputValue('#words'),money)
   await click('close')
  }
  console.log(group,'audio',total,'/',cases.length)
  assert.ok(total>=9)
 }
 await click('type');await fill('#words','晚餐收款八十元')
 assert.ok(await p.isDisabled('[data-act=save]'))
 await click('parse');assert.equal(await p.inputValue('.money'),'80.00');await click('close')

 assert.equal(parseInt((await metrics())[3]),parseInt(base[3])+46)
 await p.reload()
 await click('nav1');assert.deepEqual(await metrics(),base)
 await snap('03-日报')
 await click('weekly');await snap('04-周报')
 let weekly=await metrics()
 const sums=await p.locator('tbody tr').evaluateAll(els=>els.reduce((s,e)=>{const cells=e.querySelectorAll('td');if(cells.length===5)for(let i=0;i<4;i++)s[i]+=Number(cells[i+1].textContent.replaceAll(',',''));return s},[0,0,0,0]))
 assert.deepEqual(weekly.map(x=>Number(x.replace(/[^0-9.-]/g,''))),sums)
 await click('prev');assert.notDeepEqual(await metrics(),weekly)
 await click('nav2');await snap('05-明日备料')
 const bowls=async()=>parseInt(await p.innerText('.big'))
 let rain=await bowls();await click('sky晴天');assert.ok(await bowls()>rain)
 await click('nav0');await click('today')
 await p.setViewportSize({width:390,height:844})
 for(let k of ['nav0','nav1','weekly','nav2','nav0','type']){
   await click(k)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
   if(k==='nav0')await p.screenshot({path:'tests/mobile.png',fullPage:true})
 }
 await click('close')
 const auth=async(name,create=true,pass='paperboat123')=>{
   await click('account');if(create)await click('register')
   await fill('#username',name);await fill('#password',pass);
   if(create)await fill('#again',pass)
   await click(create?'create':'login')
   if(pass==='paperboat123')await p.waitForSelector('dialog',{state:'hidden'})
 }
 const lock=async()=>{await click('account');await click('lock')}
 await auth('店主甲')
 assert.equal(await p.locator('button.row').count(),0)
 await click('type');await fill('#words','卖了三碗牛肉面，进了十斤白萝卜花了二十元');await click('parse');await click('save')
 await p.waitForSelector('button.row')
 assert.equal(await p.locator('button.row').count(),2)
 assert.deepEqual(await metrics(),['¥60.00','¥20.00','¥40.00','3 碗'])
 let storage=await p.evaluate(()=>JSON.stringify(localStorage))
 assert.ok(!/白萝卜|店主甲|paperboat123|牛肉面/.test(storage))
 await lock();await auth('店主乙')
 assert.equal(await p.locator('button.row').count(),0)
 await p.reload()
 await auth('店主甲',false,'wrongpass123')
 await p.waitForFunction(()=>document.querySelector('#error')?.textContent.includes('口令不正确'))
 await click('close');await auth('店主甲',false)
 assert.equal(await p.locator('button.row').count(),2)
 await p.locator('button.row').first().click();await fill('.money','56.80');await click('save')
 await p.waitForFunction(()=>document.querySelector('.metrics').textContent.includes('56.80'))
 await p.locator('button.row').first().click();await click('delete');await click('remove')
 await p.waitForFunction(()=>document.querySelectorAll('button.row').length===1)
 assert.deepEqual(errors,[])
 console.log('reports / weather / mobile / account isolation / edit / delete: OK')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})