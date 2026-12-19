"""Rebuild the offline comparison from local, per-image results."""
from score_public import *
from html import escape
from collections import Counter
D=ROOT
def write(n,s):(D/n).write_text(s,'utf8')
def table(head,rows):
    return '<table><thead><tr>'+''.join('<th>'+str(s)+'</th>' for s in head)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+str(x)+'</td>' for x in row)+'</tr>' for row in rows)+'</tbody></table>'
def frac(h,n):return str(h)+' / '+str(n)
def pct(h,n):return f'{100*h/n:.1f}%' if n else '—'
def inventory():
    c=load('public/catalog.json');r=load('public/results.json')
    assert len(c)==700 and set(c)==set(r)
    co=load('COCO-复测.json')
    return dict(OpenImages=stats((v,r[i]) for i,v in c.items()),COCO=stats((v,v['result']) for v in co.values()))
score=inventory()
old=load('上版评分.json')
a=score['OpenImages']['groups'];b=score['COCO']['groups']
v=old['OpenImages']['groups'];w=old['COCO']['groups']
rows=load('challenge/results.json');dev=load('实测.json')['summary']
assert len(rows)==126
poses=load('街区规则复测.json')['poses']
pushed=sum(p['push'] for p in poses[:8])
ride=sum(p['push'] for p in poses[8:])
rules=sum(len(load(n+'.json')['tests']) for n in ('事件复测','场景规则复测','街区规则复测'))
res=load('低清复测.json')
low=[sum(v[str(px)]['hit'] for v in res.values()) for px in [0,48,16,8]]
ms=score['OpenImages']['ms']
labels={'Wheelchair':'轮椅被框为两轮车 ↓','Bicycle':'自行车','Motorcycle':'摩托车归为机动车','Car':'汽车归为机动车','Knife':'刀具','Kitchen knife':'厨房刀','Sword':'剑类','Umbrella':'雨伞','Baseball bat':'棒球棒','Bread':'面包'}
def positive(g):
    z=a[g]
    return [labels[g],z['images'],frac(v[g]['hit'],z['gt']),frac(z['hit'],z['gt']),pct(z['hit'],z['gt'])]
def negative(g):
    z=a[g]
    return [labels[g],z['images'],v[g]['any_box'],z['any_box'],pct(z['any_box'],z['images'])]
def sample(sub):
    n=[x for x in rows if x['mode']=='06' and sub(x)]
    pos=sum(x['truth']==1 for x in n);neg=sum(x['truth']==0 for x in n)
    hits=sum(x['truth']==1 and bool(x['result']['items']) for x in n)
    fp=sum(x['truth']==0 and bool(x['result']['items']) for x in n)
    return [frac(hits,pos),frac(fp,neg),pct(hits,hits+fp),pct(hits,pos),pct(fp,neg)]
# An exploratory visual subset of the COCO box crops, not a new ground-truth dataset.
seen=[];n=0;sources=Counter()
for i,x in load('COCO-复测.json').items():
    if x['group']!='Knife':continue
    pending=set(range(len(x['boxes'])))
    matches={}
    for d in x['result']['items']:
        best,j=max(((iou(np.array(x['boxes'][j][1:]),np.array(d['box'])),j) for j in pending),default=(0,None))
        if best>=.5:
            pending.remove(j);matches[j]=d;sources[d['source']]+=1
    for j,box in enumerate(x['boxes']):
        if n in (1,5,7,12,16,22,23):
            seen.append(dict(file=i,box_index=j,box=box,matched=matches.get(j)))
        n+=1
write('手部可见子集.json',json.dumps(seen,ensure_ascii=False,indent=2))
held=sum(bool(r['matched']) for r in seen)
style="""*{box-sizing:border-box}body{font:15px/1.7 system-ui;color:#153739;background:#f4f7f6;margin:0 auto;max-width:1050px;padding:25px 4%}a,small{color:#086e61}h1{font-size:29px;margin:7px 0}h2{font-size:20px;margin:28px 0 8px}h3{font-size:16px}article{border-left:4px solid #11796b;background:#e3f4ee;padding:15px}article.warn{background:#fff1df;border-color:#c97925}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;background:white;font-size:14px}th,td{border-bottom:1px solid #e2eceb;padding:7px;text-align:left}th{background:#e5eeed}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(164px,1fr));gap:12px}figure{margin:0;padding:6px;border:1px solid #d6e6e3;background:white;border-radius:8px}img{width:100%;object-fit:contain;height:156px;background:#142a32;border-radius:5px;display:block}figcaption{font-size:13px}span{color:#954515}select{padding:5px;border-radius:5px}aside{padding:12px;background:white;position:sticky;top:0;box-shadow:0 3px 8px #172b320f}input{vertical-align:middle;accent-color:#087669}p{margin:10px 0}h2 a{font-size:14px}@media(max-width:650px){table{font-size:12px}td,th{padding:4px}body{font-size:14px}}"""
h=f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>见微 · 两题复测与错例</title><style>{style}</style>
<small>见微　/　SAIG 02 + 06　　离线开发复测　　<a href="时序演练.html">打开时序演练 ↗</a></small>
<h1>哪些目标找回了，哪些仍会漏</h1>
<article>在相同的 700 张 Open Images、74 张 COCO 上重跑两题。增补 62 张授权公开图和 64 张生成图，另保留原有 81 张生成样例。模型只接收像素与题号，连续图片另传序号和复查选项。开发中查看过结果，所有数据均用于排查问题，不能据此推断街区准确率。</article>
<h2>02　辅助出行与两轮车</h2>
{table(['类别','图片','未二筛','上一版','本版'],[[labels[g],a[g]['images'],frac(a[g]['before'],a[g]['gt']),frac(v[g]['hit'],a[g]['gt']),frac(a[g]['hit'],a[g]['gt'])] for g in ('Wheelchair','Bicycle','Motorcycle','Car')])}
<p>每个标注框只匹配一次，要求交并比 ≥ 0.5。轮椅一行统计与轮椅重叠的两轮车框，越少越好。其余统计同组命中的标注框。COCO 人物同框图中，自行车 {b['Bicycle']['hit']}/29，摩托车 {b['Motorcycle']['hit']}/34。公开图中含竞技、陈列和摆拍，无法验证老街电动车占比。</p>
<p>将 16 张生成图的车速统一设为 1 m/s，按实际模型输出的最高分两轮框、脚点、手腕、膝部和躯干测算。推行组 {pushed}/8 被降级，骑行组 {ride}/8 被误降级。单张照片在复核台不使用假设速度。<a href="街区规则复测.json">逐张姿态与规则记录</a>。童车和推车仍缺独立框级考核，公开图库 #580、#582、#586 可复查。</p>
<h2>06　定位框命中率</h2>
{table(['类别','图片','上一版','本版','本版召回'],[positive(g) for g in ('Knife','Kitchen knife','Sword')]+[['COCO 人物同框',22,'7 / 36',frac(b['Knife']['hit'],36),pct(b['Knife']['hit'],36)],['其中长边 ≤64 px','同组','2 / 23',frac(b['Knife']['small_hit'],23),pct(b['Knife']['small_hit'],23)]])}
<article class="warn">“人物同框”包含桌上餐刀。逐框查看局部后选出 7 个可见手与器具接触的框，其中命中 {held} 个。包括一例滚轮切割器，属于主观小样本。<a href="手部可见子集.json">框号及命中来源</a>。COCO 全部命中来自{'、'.join(k+' '+str(n)+' 个' for k,n in sources.items())}。不能把融合结果归功于手腕裁剪。</article>
<p>取公开图中 24 个长边至少 180 像素的单刀目标，缩整幅图并按 JPEG 质量 60 压缩。按原图、约 48、16、8 像素分组，分别命中 {'、'.join(map(str,low))} 个。降质试验仅模拟分辨率损失。原图裁剪可以减少缩放损失，无法恢复原本没有的细节。</p>
<h2>06　干扰物有候选的图片数</h2>
{table(['场景','图片','上一版','本版','本版触发率'],[negative(g) for g in ('Umbrella','Baseball bat','Bread')]+[['COCO 雨伞',18,w['Umbrella']['any_box'],b['Umbrella']['any_box'],pct(b['Umbrella']['any_box'],18)]])}
<p>任意候选均计入，包括低优留档。公开图标注可能不完整，有候选不等于逐张确认误报。以上为抽样照片触发率，不能换算成每小时告警。原版 75 张生成刀具与干扰图再次运行，正组 {sum(r['hit'] for r in dev['knife'].values())}/20，负组 {sum(r['false_alarm'] for r in dev['knife'].values())}/55。<a href="实测.json">包括全部失误文件名</a>。</p>
<h2>06　新增街区对照　<a href="#compare">筛查错例 ↘</a></h2>
{table(['来源','正组有框','负组有框','精确率','召回率','负组触发率'],[[name]+sample(lambda x:x['ai']==ai) for name,ai in [('公开图',False),('生成图',True)]])}
<p>按图评估，正图有任意候选即算命中，不能说明框位置正确。生成的档口切菜属于刀具外观正例，区域内的风险另行降级。4 张古装道具剑外观模糊，单列候选情况，不作为普通负例。生成图来自四组网格拆图，同组构图相似。公开图含静物和手持图，自拍杆含局部特写，不能全部当作手持远景。</p>
<h2>时延与复核边界</h2>
{table(['公开图','数量','中位 ms','P95 ms','最大 ms','超过 1 秒'],[[f'第 {m} 题',v['n'],v['p50'],v['p95'],v['max'],v['over']] for m,v in sorted(ms.items())])}
<p>本机 i9-13980HX CPU，从解码到模型返回，含姿态和竞争复查，不含浏览器交互、冷启动及传输。两题共 {rules} 条规则检查，包括手工坐标和两张生成街景。当前没有真实挥舞、人群反应、长时跟踪、真实透视误差或每小时误报数据。</p>
<h2>来源与复现</h2>
<p><a href="图片署名.html">原图库逐图署名</a> · <a href="增补图片署名.html">新增图片署名</a> · <a href="上版评分.json">上版结果</a> · <a href="公开图评分.json">本版结果</a> · <a href="先读我.md">运行说明</a></p>
<p>原图库按 <a href="https://storage.googleapis.com/openimages/web/download_v7.html">Open Images</a> 验证、测试集分组抽取，主抽样种子 61218，补标题及人物同框图，审看 719 张后留 700 张。另查 <a href="https://cocodataset.org/#download">COCO 2017 val</a> 许可编号 4 的人物同框图，初选 78 张留 74 张，原图不再分发。新增 58 张 Open Images 和 4 张 Wikimedia Commons。未做跨库近似去重，模型曾使用同源数据训练。无真实监控图。</p>
<h2 id="compare">新增图片 · 调节最低分，查看漏检与误报</h2>
<p>只对二筛后保留的框做回放。不同模型的置信度未校准，此处用最高分演示取舍，不改变复核台参数。点图可查看原图。</p>
<aside><select id="filter"><option value="bad">只看错例</option><option value="all">全部 06</option><option value="props">道具剑</option><option value="02">推行与骑行</option></select>　<select id="set"><option value="ai">生成图</option><option value="real">公开图</option></select>
<label>　最低分 <input type="range" id="cut" min="0" max="100" value="0"><output id="value"></output></label><div id="metric"></div></aside><section>'''
for x in rows:
    traffic=x['mode']=='02';items=x['result']['items']
    top=max([d['score'] for d in items]+[-1])
    truth='02' if traffic else 'prop' if x['truth'] is None else str(x['truth'])
    name=x['file'];url='challenge/'+name
    push=next((p['push'] for p in poses if p['file']==name),False)
    label='推行降级' if push else '未降级'
    h+=f'''<figure data-source="{'ai' if x['ai'] else 'real'}" data-y="{truth}" data-s="{top}"><a href="{url}"><img src="{url}" alt="{escape(x['group'])}"></a><figcaption>{x['group']} · {name}<br><span>{label if traffic else ''}</span></figcaption></figure>'''
h+='''</section><script>
const $=id=>document.getElementById(id);
function show(){
 let mode=$('filter').value,cut=+$('cut').value/100;
 $('value').textContent=Math.round(cut*100)+'%';
 const fixed=mode==='02'||mode==='props';
 $('set').disabled=fixed;$('cut').disabled=mode==='02';
 let pos=0,neg=0,tp=0,fp=0,prop=0;
 for(const f of document.querySelectorAll('figure')){
  let d=f.dataset,score=+d.s,ok=score>=cut,y=d.y;
  f.hidden=true;
  if(y==='02'){f.hidden=mode!=='02';continue}
  if(fixed?d.source!=='ai':d.source!==$('set').value)continue;
  if(y==='1'){pos++;if(ok)tp++}else if(y==='0'){neg++;if(ok)fp++}else if(ok)prop++;
  const bad=y==='1'&&!ok||y==='0'&&ok;
  f.hidden=mode==='02'||(mode==='bad'&&!bad)||(mode==='props'&&y!=='prop');
  f.querySelector('span').textContent=(y==='prop'?'道具 · ':bad?(ok?'误报 · ':'漏检 · '):'')+(ok?'有候选 '+(score*100).toFixed(1)+'%':'无候选')
 }
 const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
 $('metric').textContent=mode==='02'?'统一假设 1 m/s，仅检查模型姿态与几何。':mode==='props'?'道具剑有候选 '+prop+'/4，未测真实动态。':'精确率 '+pct(tp,tp+fp)+'　召回率 '+pct(tp,pos)+'　正例命中 '+tp+'/'+pos+'　负例触发 '+fp+'/'+neg;
}
for(const x of ['filter','cut','set'])$(x).oninput=show;show()
</script></html>'''
doc,rest=h.split('<script>')
js,end=rest.split('</script>')
write('interactive.js',js)
write('公开图实测.html',doc+'<script src="interactive.js"></script>'+end)
def page(m,title,cards,steps,method,limits):
    name=m+'-一页说明.html'
    top=(ROOT/name).read_text('utf-8-sig').split('<h1>')[0]
    cards=''.join(f'<section>{k}<strong>{v}</strong>{n}</section>' for k,v,n in cards)
    instructions=''.join(f'<li>{s}</li>' for s in steps)
    write(name,top+f'''<h1>{title}</h1>
<p>解压至可写目录，双击「启动{m}.cmd」，保持运行窗口开启。Windows x64，建议 8 GB 内存及 Edge 或 Chrome，随包提供运行环境，无需联网或独显。</p>
<figure>{cards}</figure><h2>五分钟演示 · 每步约一分钟</h2><ol>{instructions}</ol>
<h2>方法与适用条件</h2><p>{method}</p><h2>自测限制</h2><p>{limits}</p>
<p>点击查看 <a href="公开图实测.html">分组实测及全部新增错例</a> · <a href="时序演练.html">模拟时序</a> · <a href="增补图片署名.html">新增图片来源</a></p>
<footer>仅处理许可公开图、AI 生成图或经同意的自拍，禁用真实监控图。所有提示需人工核实，不识别身份，不自动处置。定位框交并比要求 ≥ 0.5。耗时为 i9-13980HX 上 CPU 解码至推理返回。Open Images、COCO 和生成图分开统计。模型及许可详见「先读我.md」。</footer></html>''')
page('02','车流统计与机动车、非机动车穿行识别',[
 ('自行车框命中',frac(a['Bicycle']['hit'],287),'138 张公开图'),('轮椅误匹配','31 → '+str(a['Wheelchair']['hit']),'121 个轮椅框'),('393 张公开图',str(ms['02']['p95'])+' ms','单张耗时 P95')],[
 '重载样例，查看汽车、自行车和行人计数。选第 2 张，核对同一车辆的轨迹号和驶入提示。',
 '展开同机位设置，填日期和首图时刻。保留快速混行提示，按入口登记两次，检查只计一笔，导出汇总。',
 '样例画宽 16 米、间隔 0.5 秒。把间隔改为 4 秒，观察速度变化。调整时段检查慢行降级。',
 '在同一平面按远左、远右、近右、近左点选实测矩形，填宽和纵深后保存。演示图缺真实尺寸，只用于展示操作。',
 '在公开图库查看轮椅 #315，在街区对照查看推行图。单图只看姿态，打开时序演练比较连续骑行和推行。'],
 'YOLOX-S 找车和人，OIV7 复查类别，CLIP 检查局部，RTMPose 估计姿势。以地面点和速度关联轨迹。4 米内至少两人、最近距离及速度均越限才提示快速混行。分时规则不压制高危混行。',
 f"摩托车命中 {a['Motorcycle']['hit']}/143。推行组在假设 1 m/s 下排除 {pushed}/8，真实推行电动车未验证。配对会受遮挡和抖动影响，未验证一小时误报或入口长期稳定性。")
page('06','管制刀具类物品识别 · 外观提示与人工复核',[
 ('剑类框命中',frac(a['Sword']['hit'],39),'Open Images'),('人物同框刀具',frac(b['Knife']['hit'],36),'COCO 标注框'),('307 张公开图',str(ms['06']['p95'])+' ms','单张耗时 P95')],[
 '重载样例，第 1 张比对原图、候选分数和局部图。点击局部图继续放大。',
 '查看雨伞和折扇，手动排除误报，导出复核记录。未检出也可点原图检查。',
 '在街区对照中查看手持长剑与古装道具剑。检查腕肘和竞争物件，点开手部原图复核。',
 '查看档口切菜图，绘制餐饮区并保存，确认一般提示降级。再看手持菜刀漏例，解释遮挡与小目标边界。',
 '打开时序演练，切换平静、腕部急转和两人外移。对比餐饮区内外的优先级，说明模拟坐标的限制。'],
 'RTMPose 定位腕肘，原图裁切后由 D-FINE 检测，OIV7 补剑类和匕首，保留人物阶段刀具交叉检查。CLIP 对比正负词。只能判断外观和相邻帧变化，无法判断法律属性、意图或惊恐。',
 f"刀具命中 {a['Knife']['hit']}/132，厨房刀 {a['Kitchen knife']['hit']}/56。COCO 长边 ≤64 像素命中 {b['Knife']['small_hit']}/23。Open Images 雨伞 {a['Umbrella']['any_box']}/76 张有框。没有现场时序准确率或每小时误报数据。")
print('report',rules,held,low,sample(lambda x:x['ai']),sample(lambda x:not x['ai']))

