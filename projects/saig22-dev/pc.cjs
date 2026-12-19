const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('assert')
;(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await browser.newPage({offline:true,viewport:{width:1400,height:850}})
p.setDefaultTimeout(6000)
p.on('pageerror',err=>console.error(err))
const base=path.resolve('saig22'),out=base+'/街景明信片/'
await p.goto(require('url').pathToFileURL(base+'/index.html').href)
await p.locator('nav a').click()
await p.waitForSelector('#art canvas')
const cards=await p.evaluate(()=>window.eval('cards'))
const ledger=[['文件','页面','特征与创作取材','事实资料','网址','图片和文字来源','说明']]
for(let i=0;i<3;i++){
 const [place,title,en,line,story,url,src]=cards[i]
 await p.locator('nav button').nth(i).click()
 await p.locator('#art').screenshot({path:__dirname+'/front'+i+'.png'})
 const waiting=p.waitForEvent('download')
 await p.locator('#save').click()
 const file=await waiting
 await file.saveAs(out+file.suggestedFilename())
 ledger.push([file.suggestedFilename(),'正反两面',story,src,url,'插画由 OpenAI 图像生成工具按本单文字描述生成。Codex 编写原创寄语、版面和几何装饰。使用本机字体转成像素。','仅参考公开文字资料，未使用报道照片。画内标注 AI 生成。人物、道具、天气及视点均为艺术创作，非建筑测绘。'])
}
fs.writeFileSync(out+'素材来源.csv','\ufeff'+ledger.map(row=>row.map(v=>'"'+v+'"').join(',')).join('\r\n'))
await p.locator('textarea').fill('见字如晤。\n下次来武汉，一起去黎黄陂路吧。')
await p.locator('#art').screenshot({path:__dirname+'/back.png'})
const dl=p.waitForEvent('download')
await p.locator('#save').click()
await (await dl).saveAs(__dirname+'/wish.pdf')
await p.locator('textarea').fill('1\n2\n3\n4\n5\n6')
await p.locator('#save').click()
assert((await p.textContent('#msg')).includes('超过'))
await p.locator('textarea').fill('')
await p.locator('nav button').first().click()
await p.screenshot({path:__dirname+'/local.png'})
await p.setViewportSize({width:390,height:844})
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
await p.locator('header a').click()
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
console.log('PASS')
}finally{await browser.close()}
})()
