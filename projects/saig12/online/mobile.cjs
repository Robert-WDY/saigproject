// Run with Playwright + Chrome and Python Pillow/zxing-cpp. No ticket in logs or files.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const site='https://projects.wuduoyi.cn/saig12/';
function scan(image){
 const r=spawnSync('python',['-c',"import sys,io;sys.path.insert(0,'state/saig12-scan');from PIL import Image;import zxingcpp;print(zxingcpp.read_barcode(Image.open(io.BytesIO(sys.stdin.buffer.read()))).text)"],{input:image});
 if(r.status)throw Error('QR decode failed');
 return r.stdout.toString().trim();
}
async function test(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const errors=[];
  async function tab(url,w){
   const c=await browser.newContext({viewport:{width:w,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'zh-CN'});
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.name));p.setDefaultTimeout(36000);
   await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   await p.waitForSelector('#send',{timeout:11000});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   return p;
  }
  const root=scan(require('node:fs').readFileSync(path.join(__dirname,'扫码体验.png')));
  assert.equal(root,site);
  const owner=await tab(root,390);
  await owner.click('#invite');
  const pic=owner.locator('#invite-pic');
  await pic.waitFor();
  await owner.waitForFunction(()=>document.getElementById('invite-pic').naturalWidth>150);
  const guestURL=scan(await pic.screenshot());
  assert(guestURL.startsWith(site+'#'));
  await owner.click('#closeShare');
  const guest=await tab(guestURL,375);
  assert(!await guest.isVisible('#controls'));
  console.log('PASS two mobile contexts, landing QR and rendered invitation decoded');
  async function send(text){
    await guest.fill('#text',text);
    const done=guest.waitForResponse(r=>r.url().endsWith('/api')&&r.request().postDataJSON()?.op==='send');
    await guest.click('#send');
    const res=await done;
    assert(res.status()===200);
    const result=await res.json();assert.deepEqual(Object.keys(result).sort(),['name','replies']);
    return result.replies.at(-1).reply;
  }
  let msg=await send('你平日里喜欢干点啥呀？');
  console.log('profile returned',msg.includes('观星'));
  assert(msg.includes('观星'));
  msg=await send('帮我把这个月的网费先垫上行吗？');
  assert(msg.includes('主人确认'));
  await owner.bringToFront();
  await owner.click('[data-tab="review"]');
  await owner.locator('.pay').waitFor();
  assert.equal(await owner.locator('.request').count(),1);
  await owner.screenshot({path:path.join(__dirname,'手机审批.png'),fullPage:true});
  await owner.click('.pay button:first-child');
  await guest.bringToFront();
  await guest.getByText('【花钱】主人没有同意这项请求。',{exact:true}).waitFor();
  await owner.bringToFront();await owner.click('[data-tab="chat"]');
  await owner.locator('#stream').getByText(/qwen3\.8-flash/).first().waitFor();
  await owner.screenshot({path:path.join(__dirname,'手机对话.png'),fullPage:true});
  assert.equal(errors.length,0);
  console.log('PASS online profile, payment request, owner refusal delivered, model trace, no page errors');
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e.message.replace(/#[\w-]{20,}/g,'#hidden').slice(0,420));process.exitCode=1});
