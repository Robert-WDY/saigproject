from pathlib import Path
import re,sys,io,tarfile,subprocess
p=Path('studio')
base=Path('v2/.build/styles')
out=Path('direct');out.mkdir(exist_ok=True)
s=(base/'index.html').read_text('utf8')
six=s.split('<aside class="six">')[1].split('</aside>')[0]
copy=s.split('<article>')[1].split('</article>')[0]+'<div class="row"><button onclick="copyText(\'title\')">复制标题</button><button onclick="copyText(\'body\')">复制正文</button></div>'
html=(p/'create.html').read_text('utf8').replace('__COPY__',copy).replace('__SIX__',six)
script='\n'.join((p/f).read_text('utf8') for f in ['create.js','cloud.js'])
script=script.replace('__REFS__',(p/'catalog.json').read_text('utf8')).replace('__POSTER__','view0.jpg')
html=html.replace('__SCRIPT__',script)
for file in ['index.html','studio.html','menu.html']:(out/file).write_text(html,encoding='utf8')
talk=(base/'talk.html').read_text('utf8')
talk=talk[:talk.index('<section data-t=')]+'''<section data-t="0"><b>00:00 – 00:50</b><h2>从一句话开始</h2>各位老师好，今天演示陶仙居的门店海报和菜单。店主只要说清今天想宣传什么、卖哪些菜，就能生成成品图。先点生成海报，选「复古招贴」。投屏前先用店主码登录。点击生成海报图片。</section>
<section data-t="50"><b>00:50 – 01:50</b><h2>切到门店样稿</h2>顶部导航一直在，切页不会中断任务。两张 A2 海报分别用在门口和取餐处。菜品和门头特征参照高德相册整理，每次都会重新构图。打开一张 PDF，指出 AI 标识。</section>
<section data-t="110"><b>01:50 – 03:10</b><h2>生成菜单</h2>选「青花早餐」，让评委给一个演示菜名和价格，直接把它追加到需求里。系统按描述提取菜名、单价、分类，生成配图并排版。先看上一张海报，完成后再提交菜单。示例价不是店内报价。</section>
<section data-t="190"><b>03:10 – 04:10</b><h2>六图文案</h2>打开六图文案，放大拌面图，演示复制正文。六张图依次介绍鱼籽、拌面方法、吃法和门头，门店账号可以直接使用。发布前按平台提示声明 AI 生成。</section>
<section data-t="250"><b>04:10 – 05:00</b><h2>验收和下载</h2>从作品库取回生成结果，检查菜名、价格、单位和 AI 标识，演示下载 PNG 和打印 PDF。模型若仍在绘制，可展示之前已完成的实例，说明实际状态。以上就是店家从口头想法到可用成品的过程。</section>''' +talk[talk.index('<script>'):]
talk=talk.replace('返回“门店海报”','返回“生成海报”')
(out/'talk.html').write_text(talk,encoding='utf8')
if 'ship' in sys.argv:
 files=['index.html','menu.html','studio.html','talk.html','poster-demo.webp','menu-demo.webp']
 buf=io.BytesIO()
 with tarfile.open(fileobj=buf,mode='w:gz') as t:
  for file in files:t.add(out/file,file)
 cmd="""set -eu
cd /srv/public-projects
test "$(readlink www/saig20)" = /srv/example/releases/saig20-direct-556rpusf/www
d=$(mktemp -d /srv/example/releases/saig20-direct-XXXXXXXX)
chmod 755 "$d"
cp -aL www/saig20 "$d/www"
tar xzf - -C "$d/www"
chmod 644 "$d/www/"{*.html,*.webp}
ln -s "$d/www" "$d/link"
mv -Tf "$d/link" www/saig20
echo "$d"
"""
 for i in range(5):
  r=subprocess.run(['ssh','-o','ConnectTimeout=8','isif-admin',cmd],input=buf.getvalue())
  if r.returncode!=255:break
 sys.exit(r.returncode)

