from 逐题核验 import root,tests,hashfile,src
from pathlib import Path
import zipfile,json,os,html
log=root/'23-34复测.json'
result=json.loads(log.read_text(encoding='utf8'))
notes=[
'138 项检查通过，含中英文、拒答、音频与布局。语音输入使用模拟回调。',
'24 项及界面流程通过。演练、刷新、正式提醒、日历和清空均已验证。提醒依赖页面保持打开。',
'20 张合成图 OCR 全对，PNG、JPEG 元数据和 21 行 CSV 检查通过。需要 Windows OCR 语言包。',
'25 项通过。发布会 52 个点位、5823 元，市集 15 个点位、5835 元。场地净尺寸自拟，效果图为示意。',
'1200 行金额独立复算通过，界面植入 5 处错误均检出。',
'合成图正常、缺失、换色均匹配预期，损坏图片未覆盖旧记录。未试实体相机。',
'核对 10 份成品 PDF 的尺寸、出血、裁线与材质。未实物打样。',
'7 组单元测试通过。扫码开店需同一局域网，未验证现场手机。',
'49 项通过，含 3 份不同的报告。人日与价格为演示假设。',
'离线接口 42 问及隐私、路径、无效输入检查通过。未拨打电话。',
'27 项通过。下载加密信件后本人保管口令，未验证真实托管及 NFC 写卡。',
'56 个班次、20 名虚构员工，培训、计时、结算、合成语音与可访问性检查通过。未用真人麦克风或实体读屏器。']
md=['# SAIG 第 23 至 34 题 · 解压核验','', '2026-12-18 现场备份。先解压全部文件，再打开「开始.html」。需要本机环境的题请按各自一页说明准备依赖。','',
'12 个分包逐包验证 CRC、说明、入口和每题 5 张互不相同的可解码截图。在临时目录复跑所列测试，详见「23-34复测.json」。第 23 题选用带离线音频的《听见江岸》，第 24 题选用含日历导出的现场版。其余题按 SAIG1218 编号取包。','',
'|题号|项目|解压后入口|本机结果与限制|','|---|---|---|---|']
index=['''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SAIG 23–34 · 现场目录</title><style>body{margin:0 auto;max-width:960px;padding:28px 5%;font:16px/1.65 system-ui;color:#153831;background:#f5f4ee}section{border-bottom:1px solid #cad3c9;padding:16px 0}h2{font-size:20px;margin:0}p{margin:5px 0}a{color:#05594a;display:inline-block;padding:9px 15px 9px 0}b{color:#9a411c}code{font-size:15px}</style><b>SAIG　/　2026.12.18</b><h1>第 23 至 34 题 · 现场目录</h1><p>请先完整解压。网页可直接打开。标有 CMD 的项目请在对应文件夹内双击启动，先按说明准备本机依赖。所有结果均为本机复测，现场换样、真人计时与导师评分待验。</p>''']
out=root/'SAIG-23至34-现场交付.zip'
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as dest:
 for i in tests:
  r=result[str(i)]
  assert hashfile(src(i))==r['sha256'] and r['screens']==5 and [x['run'] for x in r['tests']]==tests[i],i
  r['file']=Path(os.path.relpath(src(i),root)).as_posix()
  path=f"{i}/{r['entry']}"
  md.append(f"|{i}|{r['name']}|\u0060{path}\u0060|{notes[i-23]}|")
  link=f'<a href="{path}">打开网页 →</a>' if path.endswith('.html') else f'<code>CMD　{path}</code>'
  index.append(f"""<section><h2>{i}　{r['name']}</h2><p>{notes[i-23]}</p><a href="{i}/{r['guide']}">一页说明</a>{link}</section>""")
  with zipfile.ZipFile(src(i)) as z:
   for n in z.namelist():
    if not n.endswith('/'):dest.writestr(f'{i}/{n}',z.read(n))
 md.extend(['','上述为本机自动检查，不能代替导师现场验收、真人耗时或真实设备试用。未对外提交。第 26 题照片的作者与许可链接随两份成品提供。'])
 log.write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf8')
 doc=root/'23-34核验.md'
 doc.write_text('\n'.join(md)+'\n','utf8')
 dest.writestr('开始.html','\n'.join(index)+'</html>')
 for f in (doc,log):dest.write(f,f.name)
with zipfile.ZipFile(out) as z:
 assert not z.testzip()
 for i in tests:
  with zipfile.ZipFile(src(i)) as source:
   for n in source.namelist():
    if not n.endswith('/'):assert z.read(f'{i}/{n}')==source.read(n)
 print('PASS',len(z.namelist()),out.stat().st_size,hashfile(out))
