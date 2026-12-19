from pathlib import Path
from playwright.sync_api import sync_playwright
import zipfile
folder=Path('样图库验收')
body="""<!doctype html><meta charset="utf-8"><style>
@page{size:A4;margin:16mm}body{font:15px/1.65 'Microsoft YaHei',sans-serif;color:#143e36;margin:0}
h1{font:bold 34px SimSun;margin:10px 0}header{height:153px}img{width:146px;float:right}small{color:#a34529;font-weight:bold;letter-spacing:2px}a{color:#206556}
section{border-top:1px solid #c8d5cd;padding:15px 0 12px;display:grid;grid-template-columns:120px auto;gap:5px}
p{margin:6px 0 0;color:#455953}strong{color:#a34529}b{font-size:17px}
footer{background:#edf4ee;border-radius:10px;padding:12px 16px;font-size:14px}
</style>
<header><img src="../web/mobile.png"><small>墨检　 /　 第 25 题　 ·　 现场提词卡</small><h1>五分钟走完作品发布前自查</h1><a href="https://projects.wuduoyi.cn/saig25/">https://projects.wuduoyi.cn/saig25/</a><p>首页选择「标准自测」，全选 20 张，点击「开始检测」。</p></header>
<section><strong>0:00 – 0:50</strong><div><b>导入作品，看批次进度</b><p>“文化创意团队发稿前要确认三件事。画面能否看到 AI 声明？文件中有没有生产信息？每张素材有没有来源记录？”</p></div></section>
<section><strong>0:50 – 1:50</strong><div><b>01 号样图 → 角标放大 → 查看文件元数据</b><p>先读绿色对照栏的现场结果，解释「未见显式」是需要检查的作品数量。点击筛选，再点「已检 / 全部」返回。说明未检出不等于实拍。</p></div></section>
<section><strong>1:50 – 3:10</strong><div><b>找一张未标图 → 生成副本并回读 → 重新导入副本复验</b><p>展示 17 号无标样图，核对演示机构和右下角位置。回导后点「查看原图」「查看复验副本」，对照角标和元数据。队列增至 21 张，标准样图仍为 20 张，复验副本不参与样图计分。</p></div></section>
<section><strong>3:10 – 4:20</strong><div><b>登记副本来源 → 核对授权 → 导出本批结果</b><p>展示来源、授权状态和凭证。按实际情况逐项确认字体、肖像、底图和留档。导出 CSV，打开打印预览展示带缩略图的自查单，按 Esc 返回。</p></div></section>
<section><strong>4:20 – 5:00</strong><div><b>检测历史 → 手机扫码</b><p>演示搜索「17」，再打开二维码邀请体验。“原件保持不变，刷新可恢复当前批次，历史仅保存在当前浏览器。请下载副本和登记表归档。”</p></div></section>
<footer>现场备用路线　若时间紧，选择「快速体验」，拖入 A04，点击「开始检测」和「补标复验」。上传图片由本站服务器处理，请使用已获授权的素材。演示样本成绩仅适用于标识检测。</footer>"""
(folder/'现场提词卡.html').write_text(body,'utf8')
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page()
 p.goto((folder/'现场提词卡.html').resolve().as_uri())
 pdf=p.pdf(path=folder/'现场提词卡.pdf',print_background=True,prefer_css_page_size=True,scale=.94)
 print('pages',pdf.count(b'/Type /Page\n'))
 b.close()
with zipfile.ZipFile('墨检-新版现场演示材料.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in folder.iterdir():
  if f.name!='last.png' and f.suffix in ('.pdf','.csv','.png','.json'):z.write(f,('公网实测截图/' if f.name[:2].isdigit() else '')+f.name)
 z.write('web/scenes.zip','32张场景与来源.zip')
 z.write('web/mobile.png','手机扫码.png')
with zipfile.ZipFile('墨检-新版现场演示材料.zip') as z:
 print(z.testzip(),len(z.namelist()))


