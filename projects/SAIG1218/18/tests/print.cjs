const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXE})
 try{
 const p=await browser.newPage()
 await p.goto(require('url').pathToFileURL(require('path').resolve('tests/guide.html')).href)
 await p.pdf({path:'一页说明.pdf',format:'A4',preferCSSPageSize:true,printBackground:true})
 }finally{await browser.close()}
})()
