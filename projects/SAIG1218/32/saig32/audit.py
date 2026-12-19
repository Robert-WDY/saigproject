"""Frozen bilingual set. Scored on exact topics and answer anchors, with local API only."""
from fastapi.testclient import TestClient
from pathlib import Path
import json
import app
app.KEY=None
def reject(*a,**kw): raise AssertionError('outbound request')
app.SESSION.post=reject
client=TestClient(app.app)
cases=[
('请问下午两点能进客房吗','checkin','3 点'),
('When do I have to be out of my room?','checkout','noon'),
('我能把拉杆箱搁这里一会儿吗？','bags','免费'),
('Where and when is breakfast served on Sundays?','weekend breakfast_location','10:30|front desk'),
('早饭哪儿吃？','breakfast_location','前台'),
('Do you have step-free access?','accessible','step-free'),
('有没有地方给我的衬衫熨一下？','laundry','收费'),
('Will I need to pay for parking?','parking','rates'),
('小狗能跟我一起住吗？','pets','不可携带'),
('Which tube station should I use?','metro','Dazhi'),
('飞机落地后怎么坐地铁过来','airport_hankou','2 号线'),
('What do I put into my satnav?','address','73 Dongting'),
('推荐附近一条能边走边喝咖啡的街','nearby','黎黄陂路'),
('Any good street food?','food','Lanling'),
('这座公寓是什么时候竣工的？','history','1910'),
('How did Bagong House get its name?','history','Panoff'),
('这墙有多少块红砖','restoration','56 万'),
('My key card stopped working.','request','reception'),
('转接前台，我想跟真人说','desk','59325588'),
('Can you book a suite for tomorrow night?','unknown','confirm')]
def run(rows,filename):
    results=[]
    for q,expect,anchors in rows:
        lang='en' if q[0].isascii() else 'zh'
        data=client.post('/api/ask',json={'q':q}).json()
        ids=[p['id'] for p in data['parts']]
        text=' '.join(p[lang] for p in data['parts'])
        ok=(data['lang']==lang and sorted(expect.split())==sorted(ids) and all(a in text for a in anchors.split('|')) and all(p['refs'] for p in data['parts']))
        results.append(dict(q=q,expected=expect,required=anchors,ok=ok,**data))
        if not ok:print('MISS',q,expect,ids)
    print(filename,sum(x['ok'] for x in results),'/',len(rows))
    Path('delivery',filename).write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
    return all(x['ok'] for x in results)
if __name__=='__main__':run(cases,'audit.json')
