"""App-level regression on simulated captures. Only the scorer knows expected sequences."""
import json,hashlib,time
from pathlib import Path
from clues import initial_data,shortlist,trajectory,visual
from search import sample,BASE
from multi.scoring_v2 import ranked_group_recall,group_candidates
def node(i):return {'node_id':i,'asset_id':i}
def one(ids,keys):
    return int(ranked_group_recall([node(k) for k in ids[:5]],group_candidates(
        dict(search_mode='representative',gold_candidates=list(map(node,keys)))),1))
def main():
    frames=json.loads((BASE/'frames.json').read_text('utf8'))
    keys={r['path']:r['sha256'][:12] for r in frames}
    groups=[[keys[f'sequence/{g*4+i:02}.png'] for i in range(1,5)] for g in range(7)]
    obs=json.loads((BASE/'proof/reimport-sequence.json').read_text('utf8'))
    assert len(obs)==28
    demo=sample()+initial_data()
    auto=[r for r in demo if r['id'] not in sum(groups,[])]
    for r in obs:
        auto.append(dict(id=keys[r['path']],fields=r['fields'],camera=r['camera'],time=r['time'],tags=r['tags']))
    cases=[
      (['半小时前一个穿深色衣服、骑蓝电动车、车筐放白袋子的人','排除外卖员'],0),
      (['穿黑衣服骑蓝色电瓶车，车篮里有灰色塑料袋','排除外卖员'],0),
      (['骑蓝色小电驴的，黑色头盔，前面有米白色购物袋'],0),
      (['深色冲锋衣，骑电动车','排除配送箱','只看带白袋子的','车身是蓝色'],0),
      (['骑电动车，黄色头盔和外卖箱'],1),
      (['车筐放着浅灰色袋子，骑蓝色电动车，有配送箱'],1),
      (['蓝色电瓶车，白头盔，车筐红袋子'],2),
      (['骑电动车，穿风衣，红色购物袋'],2),
      (['黑色上衣，骑红色电动车，白袋子'],3),
      (['骑蓝电动车','车身是红色','排除外卖员','只看带米白袋子的'],3),
      (['背黑色书包，拖黄色旅行箱'],4),
      (['红色上衣，拉杆箱，黑色背包'],4),
      (['骑黄色共享单车','背黑色双肩包'],5),
      (['白衣服骑自行车'],5),
      (['推着一辆浅灰色婴儿车'],6),
      (['绿色外套推宝宝车'],6)]
    reports={}
    for name,rows in [('reviewed',demo),('reimport',auto)]:
        rows=sorted(rows,key=lambda r:r['id'])
        assert len({r['id'] for r in rows})==200
        tests=[]
        for turns,g in cases:
            a=shortlist(rows,turns)
            ids=[r['id'] for r in a['hits']]
            tests.append(dict(turns=turns,top5=one(ids,groups[g]),ids=ids[:5],count=len(ids),ms=a['ms'],expected=groups[g]))
        steps=['先筛骑电动车','排除外卖员','只看带白袋子的','车身是蓝色']
        sizes=[len(shortlist(rows,steps[:i])['hits']) for i in range(1,5)]
        tracks=[]
        for group in groups:
            for k in group:
                a=trajectory(rows,k)['items']
                ids=[i['id'] for i in a if i['id']!=k]
                tracks.append(dict(anchor=k,found=ids,correct=len(set(group)&set(ids)),ordered=[i['time'] for i in a]==sorted(i['time'] for i in a)))
        assert all(t['ordered'] for t in tracks)
        neg=[len(shortlist(rows,[q])['hits']) for q in ('骑紫色电动车','骑蓝色电动车，前筐黄色袋子','凌晨三点骑车')]
        reports[name]=dict(top5=sum(t['top5'] for t in tests),steps=sizes,correct_other_views=sum(t['correct'] for t in tracks),
              total_other_views=84,false_matches=sum(len(t['found'])-t['correct'] for t in tracks),negative_counts=neg,
              max_ms=max(t['ms'] for t in tests),tests=tests,tracks=tracks)
        print(name,{k:v for k,v in reports[name].items() if k not in ('tests','tracks')})
    for q,expected in [('夜间路口斑马线','1540'),('雾天高速公路','19972'),('棕榈树旁的绿灯','4311')]:
        a=shortlist(demo,[q]); print(q,[r['id'] for r in a['hits'][:5]],keys[f'carla/rgb_{expected}.png'])
        assert keys[f'carla/rgb_{expected}.png'] in [r['id'] for r in a['hits'][:5]]
    assert reports['reviewed']['steps']==[16,12,8,4]
    assert shortlist(demo,['半个小时前骑电动车'],radius=5)['lo']=='14:25'
    assert len(shortlist(demo,['只看带白袋子的','骑蓝色电动车','排除外卖员'],camera='C')['hits'])==1
    assert len(shortlist(demo,['骑电动车'],start='14:31',end='14:31')['hits'])==1
    assert shortlist(demo,['骑电动车'],now='16:00')['total']==200
    assert not shortlist(demo,['半小时前骑电动车'],now='16:00')['hits']
    reports['hashes']={f:hashlib.sha256((BASE/f).read_bytes()).hexdigest() for f in ('clues.py','frames.json','public.json','check_recall.py','proof/reimport-sequence.json')}
    (BASE/'proof/recall-200.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2),'utf8')
if __name__=='__main__':main()
