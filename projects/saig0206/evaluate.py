"""Repeatable image tests. Human reference boxes as percentages of source width and height."""
import json
from engine import Engine,ROOT,iou,np

# Manually marked in order: car, bicycle, then people on foot. Rider excluded.
street=[[4,33,37,54],[38,49,58,74],[67,30,74,57],[76,39,87,78],[90,30,97,57]]
refs={
 'roads01':[[1,41,35,68],[77,49,96,79],[36,36,51,84],[52,38,68,84]],
 'roads02':[[69,41,100,67],[2,49,28,81],[36,37,49,77],[51,35,64,77]],
 'roads03':[[74,35,96,49],[64,49,98,80],[25,30,40,75],[42,34,55,75]],
 'roads04':[[0,44,29,76],[72,49,96,78],[36,34,51,79],[51,37,66,80]],
 'street01':street,
 'street02':[street[0],[55,49,75,74],[68,30,74,51]]+street[3:]
}
def evaluate():
    e=Engine()
    classes=['机动车','非机动车','行人']
    counts={k:dict(tp=0,fp=0,fn=0) for k in classes}
    results={}
    groups={k:dict(positive=0,negative=0,hit=0,false_alarm=0,errors=[]) for k in ['dev','validation','blind']}
    timing={'02':[],'06':[]}
    for p in sorted((ROOT/'samples').glob('*.png')):
        k=p.stem
        mode='02' if k in refs else '06'
        r=e.detect(p.read_bytes(),mode)
        timing[mode].append(r['ms'])
        results[k]=r
        if mode=='02':
            truth=[(classes[min(2,j)],np.array(b)/100) for j,b in enumerate(refs[k])]
            for d in r['items']:
                c=d['kind']
                if c not in counts:continue
                overlap,idx=max([(iou(np.array(d['box']),b),j) for j,(tag,b) in enumerate(truth) if tag==c],default=(0,-1))
                if overlap>=.5:
                    counts[c]['tp']+=1
                    truth.pop(idx)
                else:counts[c]['fp']+=1
            for tag,_ in truth:counts[tag]['fn']+=1
        else:
            group='blind' if k.startswith('blind') else 'validation' if k.startswith('test') else 'dev'
            pos=k.startswith('props') or group=='validation' and int(k[-2:])<=6 or group=='blind' and int(k[-2:])<=5
            d=groups[group]
            d['positive' if pos else 'negative']+=1
            if r['items']:d['hit' if pos else 'false_alarm']+=1
            if bool(r['items'])!=pos:d['errors'].append(k)
    summary=dict(traffic=counts,knife=groups,timing_ms={m:dict(n=len(a),median=float(np.median(a)),p95=round(float(np.percentile(a,95)),1),max=max(a)) for m,a in timing.items()})
    print(json.dumps(summary,ensure_ascii=False,indent=2))
    (ROOT/'实测.json').write_text(json.dumps(dict(summary=summary,results=results),ensure_ascii=False,indent=2),encoding='utf8')

if __name__=='__main__':evaluate()
