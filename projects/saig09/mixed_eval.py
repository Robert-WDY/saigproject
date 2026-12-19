"""Development-visible mixed-catalog queries. No query or expected ID is used in indexing."""
from evaluate import BASE, sample, search, json, hit, hashlib
from multi.scoring_v2 import percentile

cases=[
 ('商品','想买一个放在厨房烧开水的电器，要单独展示的图','17'),
 ('商品','找蓝色头戴式耳机的商品图，不要有人佩戴','18'),
 ('商品','白底红色运动鞋，适合放在网店首页的单品照','19'),
 ('商品','黑色数码相机的正面展示，背景干净','20'),
 ('动作','有人正往杯子里倒热水','21'),
 ('动作','在电脑前戴耳机听东西的人','22'),
 ('动作','跑步前弯下腰把鞋带绑好','23'),
 ('动作','找一个人举着相机对着雪山拍照的画面','24'),
 ('物品','寄快递用的空箱子，里面放着防撞填充物','25'),
 ('物品','我想找一张适合安静阅读的图，书旁边有咖啡','26'),
 ('物品','修家具能用来敲钉子的工具，平放在桌上','27'),
 ('物品','新鲜的柑橘类水果，有的已经切开','28'),
 ('动作','打包发货，正在用胶带封箱','29'),
 ('动作','在咖啡馆用笔记本电脑打字','30'),
 ('动作','有人用工具把钉子敲进木板','31'),
 ('动作','徒手把水果压成一杯鲜榨饮料','32'),
 ('街景','下午三点后穿红外套背黑色双肩包的人','01'),
 ('街景','江边牵着一只棕色小动物散步','06'),
 ('街景','有人穿白上衣骑黄色自行车','07'),
 ('街景','后面有外卖箱的蓝色电瓶车停在墙边','14')]
pairs=[('电热水壶',['17','21']),('蓝色耳机',['18','22']),('红色跑鞋',['19','23']),
       ('相机',['20','24']),('锤子',['27','31']),('橙子',['28','32'])]
def run():
    rows=sample()
    assert len(rows)==32
    results=[]
    for kind,q,key in cases:
        a=search(rows,q,semantic=True)
        assert a['mode'].startswith('语义检索'),a['mode']
        results.append(dict(kind=kind,q=q,target=key,top1=hit(a['ids'],key,1),top5=hit(a['ids'],key,5),**a))
        print(key,a['ids'],a['ms'],flush=True)
    related=[]
    for q,keys in pairs:
        a=search(rows,q,semantic=True)
        assert a['mode'].startswith('语义检索')
        related.append(dict(q=q,targets=keys,both=all(hit(a['ids'],k,5) for k in keys),**a))
        print(q,a['ids'],flush=True)
    output=dict(summary={k:sum(x[k] for x in results) for k in ('top1','top5')},
        pair_hits=sum(x['both'] for x in related),count=len(results),pair_count=len(related),
        files={p:hashlib.sha256((BASE/p).read_bytes()).hexdigest() for p in ['index.json','vision.py','search.py','mixed_eval.py']},
        p95_ms=percentile([a['ms'] for a in results],.95),max_ms=max(a['ms'] for a in results+related),
        results=results,related=related)
    (BASE/'mixed_report.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),'utf8')
    print(output['summary'],output['pair_hits'])
if __name__=='__main__': run()
