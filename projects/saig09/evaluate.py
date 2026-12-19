"""Developer-visible, synthetic retrieval regression. Not a held-out benchmark."""
import json, hashlib, statistics
from multi.scoring_v2 import ranked_group_recall, group_candidates, percentile, SCORER_VERSION
from search import BASE,sample,search,parse_query

def node(key):
    return dict(asset_id=key,node_id=key)

def hit(ids, target, k):
    return int(ranked_group_recall([node(i) for i in ids[:k]], group_candidates(
        dict(search_mode='representative',gold_candidates=[node(target)])), 1))

def run():
    rows=sample()
    cases=json.loads((BASE/'gold.json').read_text('utf8'))
    cases+=json.loads((BASE/'extra.json').read_text('utf8'))
    assert {r['id'] for r in rows}>={c[1] for c in cases}
    results=[]
    for q,target in cases:
        ans=search(rows,q)
        assert target in {r['id'] for r in rows if ans['start']<=r['time']<=ans['end']}
        results.append(dict(q=q,target=target,top1=hit(ans['ids'],target,1),top5=hit(ans['ids'],target,5),
                            caption5=hit(ans['raw']['caption'],target,5),attr5=hit(ans['raw']['attribute'],target,5),**ans))
    checks=[
      search(rows,'A机位下午三点到四点')['ids']==['01','05'],
      search(rows,camera='A',start='15:17',end='15:17')['ids']==['01'],
      search(rows,'上午',camera='B',end='08:00')['ids']==[],
      search(rows,'下午3点后穿红外套背黑包')['start']=='15:00',
      search(rows,'火星上的潜水艇')['ids']==[],
      search(rows+[{**rows[0],'id':'dup'}],'斑马线')['ids']==['01'],
      parse_query('下午三点半到五点')[2:]==(930,1020),
      parse_query('十六点以后')[2]==960,
      hit(['01']*5+['03'],'03',5)==0,
    ]
    for options in [dict(camera='A',q='B机位'),dict(start='16:00',end='08:00'),dict(q='25:02')]:
        try:search(rows,**options)
        except ValueError:checks.append(True)
        else:checks.append(False)
    assert all(checks),checks
    elapsed=[r['ms'] for r in results]
    report=dict(scorer=SCORER_VERSION,scope='32张AI合成图，开发可见。仅快速匹配，不含语义排序、页面与建库。',checks=len(checks),
        sha256={f:hashlib.sha256((BASE/f).read_bytes()).hexdigest() for f in ('index.json','gold.json','extra.json','search.py','vision.py')},
        summary={label:{k:sum(r[k] for r in batch) for k in ('top1','top5','caption5','attr5')} for label,batch in
                 [('first10',results[:10]),('base',results[:16]),('extra',results[16:]),('all',results)]},
        p95_ms=round(percentile(elapsed,.95),3),max_ms=max(elapsed),build_s=round(sum(r['seconds'] for r in rows),3),
        results=results)
    (BASE/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
    print(report['summary'],report['max_ms'],report['build_s'])
    for r in results:print(r['target'],r['ids'])
if __name__=='__main__':run()
