"""Additional developer-authored queries, scored separately after tuning."""
from evaluate import BASE, sample, search, hit, json
import hashlib

cases=[
    ('绿灯亮了，背包的人踩在白色横线上','01'),
    ('有人穿红衣在月台等车，带着一件亮黄的行李','02'),
    ('找个穿蓝色带帽上衣、背着深色包走在林荫道的人','03'),
    ('雨里的是透明的伞，外衣像柠檬一样的颜色','04'),
    ('找一张台阶旁能看到石头栏杆，还有一把红伞的','05'),
    ('河边散步，手里有根绳子，旁边跟着只棕色的小动物','06'),
    ('背对我们，白上衣，脚蹬着一辆自行车','07'),
    ('施工区域，边上有几个红白相间的锥桶','08'),
    ('手上托着一个棕色的方盒，旁边有花','09'),
    ('一个人推着带篷的车，周围都是花草','10')]
rows=sample()
results=[]
for q,key in cases:
    res=search(rows,q)
    results.append(dict(q=q,target=key,top1=hit(res['ids'],key,1),top5=hit(res['ids'],key,5),**res))
out=dict(top1=sum(x['top1'] for x in results),top5=sum(x['top5'] for x in results),
         search_sha256=hashlib.sha256((BASE/'search.py').read_bytes()).hexdigest(),results=results)
(BASE/'challenge.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),'utf8')
print(out['top1'],out['top5'])
for r in results:print(r['target'],r['ids'])
