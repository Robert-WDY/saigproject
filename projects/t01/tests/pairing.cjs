// Two loopback listeners and two separate browser contexts. No LAN interface is opened in this test.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict')
const home=path.resolve(process.env.DESK_ROOT||path.join(__dirname,'..'))
const exe=process.env.DESK_PY||'python'
const script='import server,tempfile,threading; db=tempfile.TemporaryDirectory(); a=server.make_server(db.name,0,demo=True); b=server.make_server(db.name,0,require_code=True,shared=a.desk); a.links=["http://127.0.0.1:"+str(b.server_port)+"/t01-10/"]; threading.Thread(target=b.serve_forever,daemon=True).start();print(a.server_port,b.server_port,b.pin,flush=True);a.serve_forever()'
const proc=spawn(exe,['-B','-u','-X','utf8','-c',script],{cwd:home,windowsHide:true,stdio:['ignore','pipe','inherit']})
const session=new Promise((resolve,reject)=>{
  const t=setTimeout(()=>reject(Error('local test startup timeout')),10000)
  proc.stdout.once('data',b=>{clearTimeout(t);resolve(b.toString().trim().split(' '))})
  proc.once('exit',()=>{clearTimeout(t);reject(Error('application closed'))})
})
let browser
;(async()=>{
 const [a,b,code]=await session
 const url=port=>'http://127.0.0.1:'+port+'/t01-10/'
 browser=await chromium.launch({channel:'chrome',headless:true})
 const desktop=await browser.newPage({viewport:{width:1380,height:830}})
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[],external=[]
 for(const p of [desktop,mobile]){
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(7500)
   await p.route('**/*',r=>{let u=r.request().url();if(!u.startsWith('http://127.0.0.1:')&&!u.startsWith('blob:')&&!u.startsWith('data:')){external.push(u);return r.abort()}return r.continue()})
 }
 await desktop.goto(url(a))
 await desktop.waitForSelector('#detail .ready')
 assert.equal(await desktop.locator('#pairDesk').count(),1)
 await desktop.click('#pairDesk')
 assert.equal(await desktop.locator('#qrUrl').textContent(),url(b))
 assert.equal(await desktop.locator('#qr canvas').count(),1)
 assert.ok(!(await desktop.innerText('#modal')).includes(code))
 // Optional local decoder verifies the canvas contains the second listener address only.
 if(process.env.QR_DECODER){
   const {createRequire}=require('node:module')
   const decoder=createRequire(__filename)(process.env.QR_DECODER)
   const pix=await desktop.locator('#qr canvas').evaluate(c=>({data:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data),width:c.width,height:c.height}))
   const result=decoder(new Uint8ClampedArray(pix.data),pix.width,pix.height)
   assert.equal(result?.data,url(b))
   console.log('QR decode OK')
 }
 await desktop.click('#close')
 await mobile.goto(url(b))
 await mobile.waitForSelector('#pin')
 assert.equal(await mobile.locator('#rows [data-eid]').count(),0)
 await mobile.fill('#pin',code==='00000000'?'11111111':'00000000')
 await mobile.click('#pair button')
 await mobile.waitForFunction(()=>document.querySelector('#pairError')?.innerText.includes('不匹配'))
 await mobile.fill('#pin',code)
 await mobile.click('#pair button')
 await mobile.waitForSelector('#rows [data-eid]')
 await mobile.reload()
 await mobile.waitForSelector('#rows .ready')
 await mobile.click('#rows [data-eid="15"]')
 await mobile.click('#actions [data-op=confirm]')
 await mobile.fill('#memo','手机端复看完成')
 await mobile.click('#apply')
 await desktop.waitForSelector('#detail .confirmed')
 assert.ok((await desktop.innerText('#detail')).includes('手机端复看完成'))
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 console.log('PASS. Separate paired loopback listener, wrong code, reload, manual review, desktop sync. Emulated phone only.')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();proc.kill()})

