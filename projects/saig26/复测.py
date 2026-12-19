from playwright.sync_api import sync_playwright
from pathlib import Path
from decimal import Decimal
import json,time,hashlib, tempfile
import xml.etree.ElementTree as ET
d=Path(__file__).resolve().parent
screens=d/'截图';screens.mkdir(exist_ok=True)
result=[];err=[]
def check(msg,truth):
 assert truth,msg
 result.append(msg)
def view(i):pg.locator('[data-view="%d"]'%i).click()
def click(name):pg.get_by_role('button',name=name,exact=True).click()
def body():return pg.locator('body').inner_text()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
 b=pw.chromium.launch()
 for width in [1440,390]:
  ctx=b.new_context(viewport={'width':width,'height':970},offline=True)
  pg=ctx.new_page();pg.on('pageerror',lambda ex:err.append(str(ex)));pg.set_default_timeout(3600)
  pg.goto((d/'index.html').as_uri())
  for i in range(1,6):
   view(i)
   check(f'{width} 视图 {i} 宽度',pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
   if width==1440:pg.screenshot(path=str(screens/f'{i}.png'),full_page=i==1)
  if width==390:ctx.close();continue
  for j,(name,w,h,m,quantities) in enumerate([('江城创意发布日',16,12,48,dict(A=1,B=1,C=48,E=1,F=1)),('沿江手作市集',20,14,12,dict(A=1,D=12,E=1,F=1))]):
   view(1)
   t=time.perf_counter()
   click(['A　发布会','B　手作市集'][j])
   click('生成四项交付物 →')
   rows=pg.locator('tbody tr').all_inner_texts()
   boxes=[];counts={}
   dims={'A':(6,.4,2.8),'B':(6,2,.3),'C':(.5,.5,.85),'D':(1.8,.75,.9),'E':(1.6,.6,1),'F':(.7,.4,1.8)}
   for row in rows:
    id,title,x,y,a,c,z=row.split('\t')
    x,y,a,c,z=map(float,[x,y,a,c,z])
    counts[id[0]]=counts.get(id[0],0)+1
    assert (a,c,z)==dims[id[0]] and x>=0 and y>=0 and x+a<=w and y+c<=h
    assert not any(x<r and x+a>l and y<bt and y+c>tp for l,tp,r,bt in boxes)
    if id[0] in 'CD':assert x+a<=w/2-1 or x>=w/2+1
    boxes.append((x,y,x+a,y+c))
    text=pg.locator('svg text').filter(has_text=id)
    assert text.count()==1 and abs(float(text.get_attribute('x'))-(68+(x+a/2)*46))<.001
    assert abs(float(text.get_attribute('y'))-(56+(y+c/2)*46))<.001
   check(name+' 点位、坐标、无重叠、通道、实绘中心',counts==quantities)
   with pg.expect_download() as dl:click('下载完整提案 ↓')
   f=d/(name+'-提案.html');dl.value.save_as(f)
   elapsed=time.perf_counter()-t
   check(f'{name} 预填至导出 {elapsed:.2f} s',elapsed<1800)
   isolated=Path(temp)/'proposal.html';isolated.write_bytes(f.read_bytes())
   tab=ctx.new_page();tab.goto(isolated.as_uri())
   check(name+' 独立成品含照片、双图、清单、报价和坐标表',tab.evaluate('document.images[0].naturalWidth>0') and tab.locator('svg').count()==2 and tab.locator('table').count()==3 and '示意' in tab.inner_text('body'))
   amount=Decimal(0)
   for row in tab.locator('table').nth(1).locator('tbody tr').all_inner_texts():
    key,label,qty,rate,line=row.split('\t')
    assert int(qty)==quantities[key] and Decimal(rate[1:])==dict(A=1680,B=2160,C=28.5,D=295,E=460,F=155)[key]
    amount+=int(qty)*Decimal(rate[1:])
    assert Decimal(line[1:])==int(qty)*Decimal(rate[1:])
   check(f'{name} 独立复算 {amount} 元',tab.locator('.sum').inner_text().endswith(str(amount)))
   tab.close()
  view(5);pg.fill('#rateD','0.001');click('应用单价并重算')
  check('拒绝厘位价格','两位小数' in body())
  pg.fill('#rateD','0.01');click('应用单价并重算')
  check('按分求和','2295.12' in body())
  with pg.expect_download() as dl:click('导出报价 CSV')
  check('CSV金额',dl.value.path().read_text('utf-8-sig').endswith('2295.12'))
  view(1);pg.fill('#n','300');click('生成四项交付物 →')
  check('超量拦截','最多容纳' in body())
  # 14.5 m × 11.6 m 的独立底图，1 m = 80 px。绘制 1 m × 1 m 柱位。
  plan=d/'柱位测试底图.png'
  drawing=ctx.new_page()
  drawing.set_content('<body style="margin:0"><svg width="1160" height="928" xmlns="http://www.w3.org/2000/svg"><rect width="1160" height="928" fill="#fff" stroke="#273b3b" stroke-width="10"/><rect x="360" y="240" width="80" height="80" fill="#414141"/><path d="M500 926H660" stroke="#fff" stroke-width="12"/></svg>')
  drawing.locator('svg').screenshot(path=str(plan))
  drawing.close()
  click('B　手作市集')
  t=time.perf_counter()
  pg.fill('#n','7');pg.fill('#title','春日 <测试>');pg.fill('#w','14.5');pg.fill('#d','10')
  pg.fill('#memo','七组手作展位，左侧避开柱子')
  for key,file in [('base',plan),('photo',d/'0.jpg')]:
   pg.set_input_files('#'+key,str(file))
   pg.locator('#'+key+'[data-ready=yes]').wait_for(state='attached')
  click('生成四项交付物 →')
  check('底图比例不符时要求复核','底图宽深比' in body())
  pg.fill('#d','11.6')
  click('生成四项交付物 →')
  check('自定义与底图','春日 <测试>' in body() and pg.locator('svg image').count()==1 and pg.locator('tbody tr').count()==10)
  def zone(x,y,a,c):
   for i,v in enumerate([x,y,a,c]):pg.fill('#zone'+str(i),str(v))
   click('添加禁摆区并重排')
  def occupied():
   for row in pg.locator('tbody tr').all_inner_texts():
    x,y,a,c=map(float,row.split('\t')[2:6])
    if x<5.5 and x+a>4.5 and y<4 and y+c>3:return True
   return False
  check('初始点位与测试柱位相交',occupied())
  zone(6.8,5,1,1)
  check('通道冲突拦截','占用中央通道' in body())
  zone(5,0.4,1,1)
  check('背板冲突拦截','与主题背板冲突' in body())
  zone(4.5,3,1,1)
  check('自动重排后保持7摊且避开柱子',not occupied() and pg.locator('tbody tr').count()==10 and 'Z1' in body())
  click('移除')
  check('移除后恢复',occupied() and 'Z1' not in body())
  zone(4.5,3,1,1)
  for i,label in [(2,'点位图'),(3,'效果示意')]:
   view(i)
   with pg.expect_download() as dl:click('下载'+label+' SVG ↓')
   graphic=ET.parse(dl.value.path()).getroot()
   txt=''.join(graphic.itertext())
   check('单图导出 '+label,'Z1' in txt and ('D07' in txt if i==2 else '示意，非实景' in txt))
  check('换图',pg.locator('img').evaluate('async img=>{await img.decode();return img.src.startsWith("data:image/jpeg") && img.naturalWidth>0}'))
  view(5);pg.fill('#rateD','300.15');click('应用单价并重算')
  with pg.expect_download() as dl:click('下载完整提案 ↓')
  isolated=Path(temp)/'custom.html';dl.value.save_as(isolated)
  elapsed=time.perf_counter()-t
  tab=ctx.new_page();tab.goto(isolated.as_uri())
  check(f'自拟场地从填表到离线导出 {elapsed:.2f} s',elapsed<1800)
  check('自拟成品含双图、底图、禁摆区、明确示意及重算金额',tab.locator('svg').count()==2 and tab.locator('svg image').count()==1 and 'Z1' in tab.inner_text('body') and '示意' in tab.locator('svg').first.text_content() and '4396.05' in tab.locator('.sum').inner_text() and not tab.locator('form,button').count())
  tab.close()
  ctx.close()
 check('无页面脚本异常',not err)
 b.close()
(d/'核验.json').write_text(json.dumps({'通过':len(result),'项目':result,'sha256':hashlib.sha256((d/'index.html').read_bytes()).hexdigest()},ensure_ascii=False,indent=2),'utf8')
print(result)
