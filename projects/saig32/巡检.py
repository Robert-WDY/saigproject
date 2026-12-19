import subprocess,html,sys,zipfile,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent/'表单提交'
out.mkdir(exist_ok=True)
cmd="""date '+%Y-%m-%d %H:%M:%S %Z'
systemctl is-active guest-saig32
systemctl is-active caddy
systemctl is-enabled guest-saig32
curl -so /dev/null -w '%{http_code}\\n' http://127.0.0.1:19332/health
for path in / /guide.html /facts.js /memory.js /api/route; do curl -so /dev/null -w '%{http_code} %{time_total}\\n' --resolve projects.wuduoyi.cn:443:127.0.0.1 https://projects.wuduoyi.cn/saig32$path; done"""
for i in range(3):
 r=subprocess.run(['ssh','-o','BatchMode=yes','-o','ConnectTimeout=9','isif-admin',cmd],capture_output=True,text=True)
 if not r.returncode:break
r.check_returncode()
dt,app,web,boot,health,*checks=map(html.escape,r.stdout.strip().splitlines())
assert len(checks)==5
s="""<!doctype html><meta charset=utf-8><title>巴公房子 · 运维后台</title><style>body{margin:0;background:#faf7f2;font:19px 'Microsoft YaHei';color:#382922}header{background:#803327;color:white;padding:24px 8%;letter-spacing:2px}main{width:84%;margin:auto}h1{margin:40px 0 10px}p{color:#746257}section{display:flex;gap:20px;margin:32px 0}article,table{background:white;border-radius:15px;border:1px solid #e8ddd3}article{padding:24px;flex:1}b{display:block;margin-top:12px;font:600 32px system-ui;color:#24634f}table{width:100%;border-spacing:0;text-align:left}td,th{padding:15px 24px;border-bottom:1px solid #eee5de}th{color:#853627}small{float:right}code{font-size:17px}</style><header>巴公房子　 /　 运维后台<small>SAIG　32　 ·　 只读巡检</small></header><main><h1>住客助手运行状态</h1><p>projects.wuduoyi.cn/saig32/　 ·　 服务器采样时间 """+dt+'</p><section>'
for k,v in [('问答服务 · Node.js',app),('HTTPS 网关 · Caddy',web),('服务开机自启',boot),('健康检查','HTTP '+health)]:
 s+=f'<article>{k}<b>{v}</b></article>'
s+='</section><h3>站点访问检查</h3><table><tr><th>检查项</th><th>请求路径</th><th>HTTP 状态码</th><th>服务器内耗时</th></tr>'
for (name,path),value in zip([('问答首页','/'),('住客须知','/guide.html'),('双语资料库','/facts.js'),('会话记忆','/memory.js'),('接口访问限制','/api/route')],checks):
 status,elapsed=value.split()
 s+=f'<tr><td>{name}</td><td><code>GET /saig32{path}</code></td><td>{status}</td><td>{float(elapsed)*1000:.1f} ms</td></tr>'
s+='</table><p>通过服务器回环地址检查 HTTPS 路由。问答接口只接受 POST，GET 返回 404 或 405 符合预期。</p></main>'
f=out/'只读巡检.html'
f.write_text(s,'utf8')
with sync_playwright() as p:
 b=p.chromium.launch()
 page=b.new_page(viewport={'width':1440,'height':900})
 page.goto(f.as_uri())
 page.screenshot(path=out/'06-后台运行状态.png',full_page=True)
 print(page.inner_text('body'))
 b.close()
for x in (out.parent/'服务器演示').glob('*.png'):shutil.copyfile(x,out/x.name)
with zipfile.ZipFile(out.parent/'第32单-前后台截图.zip','w',zipfile.ZIP_DEFLATED) as z:
 for x in sorted(out.glob('*.png')):z.write(x,x.name)
