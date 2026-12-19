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
 await owner.goto(url);await owner.locator('aside img').waitFor();

 const start=Date.now(),target=await scan(owner);assert.equal(target,link)
 await phone.goto(target)
 const click=async(p,s)=>p.getByRole('button',{name:s,exact:true}).click()
 await click(phone,'推荐不辣的面')
 await phone.locator('#answer').filter({hasText:'香菇拌面'}).waitFor()
 await click(phone,'打包')
 await click(phone,'加一份鱼籽炸酱面');await click(phone,'加一份鱼籽炸酱面')
 await click(phone,'加一份卤鸡蛋')
 await shot(phone,'01-menu')
 await click(phone,'核对订单');await phone.getByText('¥36.10').waitFor();await shot(phone,'02-review')
 await click(phone,'确认下单')
 await owner.getByText(/取餐号 001 · 打包/).waitFor()
 const elapsed=Date.now()-start;assert(elapsed<=60000);console.log('QR decode to kitchen ms',elapsed)
 await owner.getByText('¥36.10').waitFor()
 await shot(owner,'03-kitchen')
 await click(owner,'标记出餐 1');await owner.getByText('已出餐').waitFor()
 await click(phone,'再点一单');await click(phone,'加一份香菇拌面');await click(phone,'核对订单')
 await click(owner,'菜单管理');await owner.fill('#f0 [name=price]','18.50')
 await owner.click('#f0 button')
 await phone.getByText('¥18.50').waitFor()
 await owner.check('#f1 input[name=sold]');await owner.click('#f1 button')
 await phone.getByText('已售罄').waitFor()
 assert.equal(await phone.getByRole('button',{name:'加一份香菇拌面'}).count(),0)
 await owner.waitForSelector('#toast',{state:'hidden'});await phone.waitForSelector('#toast',{state:'hidden'})
 await shot(owner,'04-admin');await shot(phone,'05-changed')
 await click(phone,'加一份鱼籽炸酱面');await click(phone,'核对订单');await click(phone,'确认下单')
 await click(owner,'后厨收单');await owner.getByText(/取餐号 002 · 堂食/).waitFor();await owner.getByText('¥36.10').waitFor()
 console.log('PASS price, sold, old ticket, dine-in and takeout')
assert.deepEqual(errors,[]);console.log('PASS desktop + mobile emulation, decoded local QR, no JS errors')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();app.kill()})

