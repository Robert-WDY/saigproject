// Feed Windows synthesized WAVs through the browser's microphone interface.
const {chromium}=require('playwright'),path=require('path'),cases=require('./cases.json'),fs=require('fs')
async function run(i){
 const file=path.resolve('tests/'+i+'.wav')
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+file+'%noloop']})
 try{
   const page=await browser.newPage()
   page.setDefaultTimeout(10000)
   await page.goto('http://127.0.0.1:18118/')
   await page.click('[data-act=mic]')
   await page.waitForSelector('[data-act=finish]')
   await page.waitForTimeout(fs.statSync(file).size/32+430)
   await page.click('[data-act=finish]')
   await page.waitForSelector('#words')
   const fields=await page.locator('.draft').evaluateAll(els=>els.map(el=>[...el.querySelectorAll('select,input')].map(x=>x.value)))
   const expected=cases[i-1].slice(1).map(([k,n,q,u,c])=>[k,n,String(q),u,(c/100).toFixed(2)])
   const ok=JSON.stringify(fields)===JSON.stringify(expected)
   console.log(i,await page.inputValue('#words'),ok?'OK':JSON.stringify(fields))
   return Number(ok)
 }finally{await browser.close()}
}
;(async()=>{
 let total=0
 for(let i=1;i<=10;i+=2)total+=(await Promise.all([run(i),run(i+1)])).reduce((a,b)=>a+b)
 console.log(total+'/10')
 if(total<9)process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1})
