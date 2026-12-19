import sys,json,time
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import engine
cases=[
    ('warm','spark','约朋友周六去东湖骑车，首选下午两点在梨园门口碰面，下午四点前都可以，时间你帮我定。','周六下午两点还在上课，三点半可以到梨园门口，就约三点半。','骑车喜欢慢慢来，沿湖看风景。'),
    ('spark','cool','约朋友明天中午十二点去食堂一起吃热干面，楼层听朋友的。','明天十二点可以，一楼太挤，约在二楼面档。','我不吃辣。'),
    ('cool','warm','周五想一起去图书馆复习，只能在下午四点到五点之间。','周五最早六点才下课，周末时间还不确定，先别敲定。','复习需要安静的位置。')
]
p=root/'__pycache__'/'new.json'
p.parent.mkdir(exist_ok=True)
samples=json.loads(p.read_text('utf8')) if p.exists() else []
for i,(mine,peer,topic,other,memory) in enumerate(cases):
    if i<len(samples):continue
    def show(x):
        if not x.get('wait'):print(x,flush=True)
    cache=root/'__pycache__'/f'{engine.MODEL}{i}.json'
    cache.parent.mkdir(exist_ok=True)
    answers=json.loads(cache.read_text('utf8')) if cache.exists() else {}
    def cached(system,payload,event):
        import hashlib
        key=hashlib.sha256((system+engine.encode(payload)).encode()).hexdigest()
        if key not in answers:
            answers[key]=engine.ask(system,payload,event)
            cache.write_text(engine.encode(answers),'utf8')
        return answers[key]
    r=engine.dialogue(dict(mine=mine,peer=peer,topic=topic,other=other,memory=memory),show,cached)
    print(r['title'],r['lines'],r['agreed'],flush=True)
    samples.append(r)
    p.write_text(json.dumps(samples,ensure_ascii=False,indent=2),'utf8')

