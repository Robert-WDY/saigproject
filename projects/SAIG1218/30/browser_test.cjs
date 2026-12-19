const {chromium}=require('playwright'),{spawn,execFileSync}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs')
const app=spawn('python',['-X','utf8','-B','server.py','--port','0','--no-open'],{windowsHide:true});
let browser;const errors=[];
fs.mkdirSync('screens',{recursive:true});
const shot=async(p,name)=>{assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:'screens/'+name+'.png',fullPage:true})}
const scan=async p=>{
 const raw=await p.locator('aside img').screenshot()
 return execFileSync('python',['-B','-c',"import sys,io;sys.path.insert(0,'.verify');import zxingcpp;from PIL import Image;print(zxingcpp.read_barcode(Image.open(io.BytesIO(sys.stdin.buffer.read()))).text)"],{input:raw}).toString().trim()
}
async function run(){
 const [url,link]=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("server timeout")),18000)
   app.stderr.on('data',s=>console.error(s.toString()))
   app.stdout.once('data',s=>{clearTimeout(timer);resolve(s.toString().trim().split(' '))})
 });
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-proxy-server']})
 const owner=await browser.newPage({viewport:{width:1330,height:910}})
 const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 for(const p of [owner,phone]){p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message))}
 await owner.goto(url);await owner.locator('.sample').first().waitFor();

 assert.equal(await owner.locator('.sample').count(),5)
 await shot(owner,'01-market')
 const start=Date.now();
 await owner.getByText(/新建店铺/).click()
 await owner.fill('#line0','我的店叫湖边的小熊。')
 await owner.fill('#line1','我卖小熊布偶三十八元，手作项链21.5元，花朵胸针12元。')
 await owner.fill('#line2','在黎黄陂路钟楼旁，周日11:30到17:45。')
 await shot(owner,'02-edit')
 await owner.getByText('生成店铺预览').click();await owner.getByText('确认并上线').waitFor()
 await shot(owner,'03-preview')
 await owner.getByText('确认并上线').click()
 await owner.locator('aside img').waitFor()
 const target=await scan(owner);assert.equal(target,link+'?id=6')
 await phone.goto(target);await phone.getByText('湖边的小熊').waitFor()
 const elapsed=Date.now()-start;assert(elapsed<=600000);console.log('Fill through published QR customer page ms',elapsed)
 await shot(owner,'04-share')
 await phone.getByText('最便宜的是哪件').click()
 await phone.locator('#answer').filter({hasText:'花朵胸针 12 元'}).waitFor()
 await shot(phone,'05-phone')
 await phone.getByText('几点收摊').click()
 await phone.locator('#answer').filter({hasText:'17:45'}).waitFor()
 await phone.locator('#query input').fill('手绘书签多少钱')
 await phone.getByRole('button',{name:'提问'}).click()
 await phone.locator('#answer').filter({hasText:'核实'}).waitFor()
 for(let i=1;i<=5;i++){
  await phone.goto(link+'?id='+i)
  await phone.getByText('在哪里').click()
  await phone.locator('#answer').filter({hasText:'黎黄陂路'}).waitFor()
 }
 console.log('PASS five samples, custom publishing, shop isolation, hours, prices')
assert.deepEqual(errors,[]);console.log('PASS desktop + mobile emulation, decoded local QR, no JS errors')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();app.kill()})

