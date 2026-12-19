from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
import pymupdf
root=Path(__file__).resolve().parent
live='--live' in sys.argv
base='https://projects.wuduoyi.cn/saig31/' if live else (root/'www/index.html').as_uri()
with sync_playwright() as pw:
 b=pw.chromium.launch()
 page=b.new_page()
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_viewport_size({'width':320,'height':750})
 page.goto(base+'?library=1')
 page.wait_for_selector('#catalog .record',timeout=9000)
 assert page.locator('#catalog a').count()==34
 assert page.evaluate("new Set([...document.querySelectorAll('#catalog a')].map(a=>a.href)).size===34")
 assert page.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth')
 page.fill('#findRef','退货')
 assert 'Shopify' in page.inner_text('#catalog')
 page.fill('#findRef','R6')
 assert page.locator('#catalog a').count()==1
 page.click('dialog [data-act=close]')
 page.goto(base)
 page.wait_for_function("typeof explainReport==='function'")
 print(page.evaluate("""()=>{
 const nums=new Set(), ids=new Set(), examples=new Set();
 const check=d=>{
   const e=snapshot(d),{r}=e.body;
   if(r.refs.length<6||r.refs.length>8||r.refs.at(-1)!==5||new Set(r.refs).size!==r.refs.length||
     !r.plans.every(p=>r.refs.includes(p.ref))||new Set(r.plans.map(p=>p.ref)).size!==3||
     r.reading.some(row=>referenceBook[row.id][2]!==row.url)||/undefined|NaN|Q2/.test(JSON.stringify(r)))
      throw Error(JSON.stringify([d,r.refs,r.plans.map(p=>p.ref)]));
   r.refs.forEach(x=>ids.add(x)); nums.add(r.refs.length);examples.add(r.refs.join(','));
 };
 for(let i=0;i<6;i++)for(let j=0;j<5;j++)for(let v=0;v<4;v++)for(let m=0;m<4;m++)for(let n=0;n<5;n++)for(let a=0;a<3;a++)check(['测试',i,j,v,m,n,a]);
 check(['匿名企业',null,null,null,null,null,null]);
 return {counts:[...nums],distinct:examples.size,refs:ids.size,library:referenceBook.length}
 }"""))
 for phrase,d,focus in [('采购单和入库单分批到货，发票',['核单',4,1,2,0,3,0],'按采购订单收货'),
   ('没有订单号，发票和入库单分批核对',['核单',4,1,2,0,3,0],'多个字段'),
   ('客人总问包间能坐几人',['酒店',3,0,None,None,None,None],'桌位'),
   ('反复核对重复行',['核对',1,1,0,1,0,0],'重复行'),
   ('经营周报需要去重',['周报',0,4,1,2,2,1],'重复行'),
   ('报价后容易忘了跟进',['销售',2,3,None,0,2,0],'负责人'),
   ('新人总把没校对的稿发给客户',['设计',2,2,None,None,None,None],'审批'),
   ('', ['匿名企业',None,None,None,None,None,None],'资料原文')]:
  res=page.evaluate("""([phrase,d])=>{
    sources=[]; turns=[];
    if(phrase){sources[1]={type:'对话确认',turn:1,quote:phrase,text:phrase};turns=[{q:phrase,answer:'已确认'}]}
    const entry=snapshot(d), r=entry.body.r, pages=drawPages(entry);
    if(pages.links.length!==r.reading.length||pages.length!==5)throw Error('link count');
    return [r.story.method.title,r.refs.length];
  }""",[phrase,d])
  print(phrase,res)
  assert focus in res[0],focus
 for sample in range(1,4):
  page.goto(base+'?sample='+str(sample))
  page.wait_for_selector('.online.focus')
  page.click('[data-act=trace]')
  refs=page.locator('.references a').evaluate_all("links=>links.map(x=>x.href)")
  assert len(refs)==4 and len(set(refs[:-1]))>=2 and refs[-1].endswith('#page=13')
  assert page.locator('.references blockquote').count()==3
  assert page.evaluate("current.body.r.plans.every(p=>factText(current.body,p.fact)&&publicUrl(current.body.r.web.sources[p.ref].url))")
  with page.expect_download() as ev:page.click('[data-act=pdf]')
  with pymupdf.open(ev.value.path()) as doc:
   assert len(doc)==5 and [x['uri'] for x in doc[4].get_links()]==refs
   print('sample',sample,len(refs))
   for i,p in enumerate(doc):p.get_pixmap().save(root/f'tmp/pdfs/s{sample}-{i}.png')
  for width in (320,390,768,1440):
   page.set_viewport_size({'width':width,'height':850})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 # Legacy layout and source IDs remain readable for previously saved records.
 assert page.evaluate("""()=>{
   const e=snapshot(samples[1]), r=e.body.r;
   delete r.reading;delete r.story;r.refs=[1,0,4,5];r.plans.forEach((p,i)=>p.ref=r.refs[i]);
   showReport(samples[1],1,e);
   return drawPages(e).links.length===4&&document.querySelectorAll('.references a').length===4
 }""")
 assert not errors,errors
 b.close()
 print('PASS',base)
