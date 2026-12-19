"""Group-level diagnostic. OI labels are not exhaustive. Report recall, never global accuracy."""
from pathlib import Path
from engine import ROOT,json,np,iou
from collections import defaultdict
def load(p):return json.loads((ROOT/p).read_text('utf8'))
def stats(rows):
    groups=defaultdict(lambda:dict(images=0,any_box=0,gt=0,hit=0,before=0,arm=0,small=0,small_hit=0))
    times=defaultdict(list)
    for v,r in rows:
        g=v['group'];z=groups[g];z['images']+=1
        times[v['mode']].append(r['ms'])
        items=r['items']
        z['any_box']+=int(bool(items))
        z['arm']+=int(any(d.get('arm') for d in items))
        if g not in ['Knife','Kitchen knife','Sword','Bicycle','Car','Motorcycle','Wheelchair']:continue
        refs=[np.array(b[1:]) for b in v['boxes'] if b[0]==g]
        z['gt']+=len(refs)
        small=[max((b[2]-b[0])*r['size'][0],(b[3]-b[1])*r['size'][1])<=64 for b in refs]
        z['small']+=int(sum(small))
        for before in (True,False):
            pending=set(range(len(refs)))
            for d in items:
                if g in ['Bicycle','Car','Motorcycle','Wheelchair']:
                    if d['cls'] not in {'Wheelchair':[1,3],'Bicycle':[1],'Car':[2,3,5,7],'Motorcycle':[2,3,5,7]}[g]:continue
                    if not before and d['kind'] not in ('机动车','非机动车'):continue
                score,j=max(((iou(refs[j],np.asarray(d['box'])),j) for j in pending),default=(0,None))
                if score>=.5:
                    pending.remove(j)
                    z['before' if before else 'hit']+=1
                    if not before:z['small_hit']+=int(small[j])
    return dict(groups=dict(groups),ms={m:dict(n=len(t),p50=round(float(np.median(t)),1),p95=round(float(np.percentile(t,95)),1),max=max(t),over=sum(x>1000 for x in t)) for m,t in times.items()})
if __name__=='__main__':
    c=load('public/catalog.json');r=load('public/results.json')
    assert set(c)==set(r)
    coco=load('COCO-复测.json')
    result=dict(OpenImages=stats((v,r[i]) for i,v in c.items()),COCO=stats((v,v['result']) for v in coco.values()))
    (ROOT/'公开图评分.json').write_text(json.dumps(result,indent=2),'utf8')
    for k,v in result.items():
        print(k,v['ms'])
        for g,z in v['groups'].items():print(g,*z.values())

