/* Chromium 静态图演练，全程使用临时库，阻止并记录任何外部请求。 */
const { chromium } = require('playwright')
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const {spawn} = require('node:child_process')
const assert = require('node:assert/strict')
const home = path.resolve(process.env.DESK_ROOT || path.join(__dirname, '..'))
const output = path.resolve(process.env.DESK_OUT || path.join(home,'evidence'))
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'t01-10-test-'))
const started = Date.now()
const report={checks:[], errors:[], external:[], shots:[]}
const check = name=>{report.checks.push(name);console.log(name)}
fs.mkdirSync(output,{recursive:true})
const python=process.env.DESK_PY || (fs.existsSync(path.join(home,'runtime','python.exe')) ? path.join(home,'runtime','python.exe'):'python')
const proc = spawn(python,['-B','-u','-X','utf8','server.py','--port','0','--data',tmp],{cwd:home,windowsHide:true,stdio:['ignore','pipe','inherit']})
const address = new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('启动超时')),15000)
  proc.stdout.on('data',d=>{let result=d.toString().match(/http:\/\/127\.0\.0\.1:\d+\/t01-10\//);if(result){clearTimeout(timer);resolve(result[0])}})
  proc.on('error',reject)
  proc.once('exit',()=>{clearTimeout(timer);reject(Error('启动失败'))})
})
let browser, page
;(async()=>{
  const url=await address
  const origin=new URL(url).origin
  browser=await chromium.launch({channel:process.env.CHANNEL || 'chrome',headless:true})
  report.chromium=browser.version()
  const ctx=await browser.newContext({viewport:{width:1440,height:920}})
  ctx.setDefaultTimeout(5000)
  await ctx.route('**/*',r=>{
    const u=r.request().url()
    if(u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:'))return r.continue()
    report.external.push(u);return r.abort()
  })
  ctx.on('page',p=>{
    p.on('pageerror',e=>report.errors.push(String(e)))
    p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())})
  })
  page=await ctx.newPage()
  await page.addInitScript(()=>{
    window.beeps=0
    const osc=AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator=function(){window.beeps++;return osc.call(this)}
  })
  await page.goto(url)
  await page.click('#platforms')
  await page.click('#chime')
  await page.waitForSelector('#chime[aria-pressed=true]')
  const launch=async id=>{
    const [p]=await Promise.all([ctx.waitForEvent('page'),page.click('[data-kind='+id+'] a')])
    await p.waitForSelector('#send:enabled')
    assert.equal(await p.locator('#receipts details').count(),5)
    return p
  }
  const patrol=await launch('patrol'),line=await launch('hotline'),sensor=await launch('sensor')
  const shot=async(p,name)=>{
    await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'})
    report.shots.push(name)
  }
  await shot(page,'platforms')
  await page.click('#close')
  await page.click('#filterToggle')
  await page.selectOption('#channelFilter','sensor')
  await page.click('#filterToggle')
  const selected=await page.innerText('#eventNo')
  const mirror=await browser.newPage({viewport:{width:390,height:844}})
  await mirror.goto(url)
  await mirror.waitForSelector('#rows [data-eid]')
  report.ms={}
  // 从页面收到点击事件到目标页面 DOM 更新。测试驱动定位按钮、等待动画的时间另计。
  const observe=async(p,selector)=>p.evaluate(selector=>{
    window.receivedAt=null
    const observer=new MutationObserver(()=>{
      if(document.querySelector(selector)){window.receivedAt=Date.now();observer.disconnect()}
    })
    observer.observe(document.body,{attributes:true,childList:true,subtree:true})
  },selector)
  const timed=async(key,from,button,to,selector)=>{
    await observe(to,selector)
    await from.locator(button).evaluate(el=>el.addEventListener('click',()=>{window.sentAt=Date.now()},{once:true,capture:true}))
    await from.click(button)
    await to.waitForSelector(selector)
    const start=await from.evaluate(()=>window.sentAt)
    report.ms[key]=(await to.evaluate(()=>window.receivedAt))-start
    assert.ok(report.ms[key]>=0&&report.ms[key]<3000,key+' timing '+report.ms[key])
    return start
  }
  await observe(mirror,'#priority:not([hidden])')
  const mobileStart=await timed('patrolToBoard',patrol,'#send',page,'#priority:not([hidden])')
  await mirror.waitForSelector('#attention:visible')
  report.ms.otherContext=(await mirror.evaluate(()=>window.receivedAt))-mobileStart
  assert.ok(report.ms.otherContext>=0&&report.ms.otherContext<3000)
  assert.equal(await page.innerText('#eventNo'),selected)
  assert.equal(await page.locator('[data-eid="16"]').count(),0)
  assert.equal(await page.evaluate(()=>window.beeps),4)
  await page.click('#attention')
  assert.equal(await page.innerText('#eventNo'),'J0016')
  assert.match(await page.innerText('#detail'),/优先核实/)
  await page.waitForSelector('#detail .scene.ready')
  await shot(page,'urgent')
  check('三个来源各显示本平台记录，重要提示跨筛选提醒且不改变当前选择，试听和新增各触发两音符')
  await line.click('#send')
  await page.waitForSelector('[data-eid="17"]')
  await sensor.click('#send')
  await page.waitForSelector('[data-eid="18"]')
  assert.equal(await page.locator('#rows .item').first().getAttribute('data-eid'),'16')
  for(const [p,id] of [[patrol,16],[line,17],[sensor,18]]){
    await p.waitForSelector('details[data-id="'+id+'"]')
    assert.equal(await p.locator('#receipts details').count(),6)
  }
  async function act(action,note,p,id,state){
    await page.click('#actions [data-op='+action+']')
    await page.fill('#memo',note)
    await timed(action+id,page,'#apply',p,'details[data-id="'+id+'"][data-status='+state+']')
    await page.waitForSelector('#modal',{state:'hidden'})
    assert.ok((await p.innerText('details[data-id="'+id+'"] summary')).includes(note.normalize('NFKC')))
  }
  await act('confirm','已核对，等待步道巡查反馈。',patrol,16,'confirmed')
  assert.match(await page.innerText('#attention'),/1 待处置/)
  await page.click('[data-nav=daily]')
  await page.waitForSelector('.carry[data-jump="16"]')
  assert.match(await page.innerText('.channelSummary'),/其中重要\s+1/)
  await page.click('#attention')
  await act('resolve','巡查已回报，通道恢复畅通。',patrol,16,'resolved')
  await page.waitForSelector('#priority',{state:'hidden'})
  await patrol.waitForSelector('#feedback:has-text("已处置")')
  await patrol.click('[data-id="16"] summary')
  await shot(patrol,'receipt')
  await page.click('[data-nav=daily]')
  await page.waitForSelector('#print:enabled')
  assert.equal(await page.locator('.carry[data-jump="16"]').count(),0)
  await page.click('[data-nav=board]')
  await page.click('[data-eid="17"]')
  await act('reject','现场核对为正常推行。',line,17,'false')
  await page.click('[data-eid="18"]')
  await act('confirm','已核对模拟客流。',sensor,18,'confirmed')
  check('确认仍在重要提醒和交接中，处置后移除，热线误报、感知确认均按编号回到对应来源')
  await page.click('[data-eid="16"]')
  await act('reopen','演练重新核对。',patrol,16,'pending')
  await page.waitForSelector('#attention:visible')
  await line.fill('#message','路口补充模拟提示')
  await line.check('#important')
  await page.click('#platforms')
  await line.click('#send')
  await page.waitForSelector('#modalReminder:visible')
  await page.click('#close')
  await page.waitForSelector('#attention:has-text("2 待复核")')
  await page.click('#attention')
  assert.equal(await page.locator('#priorityList button').count(),2)
  await page.click('[data-important="19"]')
  assert.equal(await page.innerText('#eventNo'),'J0019')
  await patrol.reload()
  await patrol.waitForSelector('details[data-id="16"][data-status=pending]')
  for(const p of [patrol,line,sensor,page]){
    for(const width of [320,390,768,1024,1366]){
      await p.setViewportSize({width,height:780})
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+p.url()+' @'+width)
    }
  }
  check('重新复核恢复提醒，多个重要提示逐条选择，刷新保持状态，来源页与总台五档宽度检查')
  assert.deepEqual(report.errors,[])
  assert.deepEqual(report.external,[])
  report.ok=true;console.log(report.ms)
})().catch(async e=>{
  console.error(e,report.errors)
  if(page)await page.screenshot({path:path.join(output,'channelFailure.png')}).catch(()=>{})
  process.exitCode=1
}).finally(async()=>{
  report.elapsedSeconds=+((Date.now()-started)/1000).toFixed(2)
  fs.writeFileSync(path.join(output,'channels.json'),JSON.stringify(report,null,2))
  if(browser)await browser.close()
  proc.kill()
})
