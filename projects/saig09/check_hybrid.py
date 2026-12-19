"""Regression: use fixture labels only in the scorer. Disallow outbound Python connections."""
import sys,json,time,statistics,socket,threading,http.client,re
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

blocked=[]
def offline(event,args):
    if event in ('socket.connect','socket.getaddrinfo','socket.sendto'):
        addr=args[0] if event=='socket.getaddrinfo' else args[-1][0]
        if addr not in ('127.0.0.1','::1','localhost'):
            blocked.append(event)
            raise PermissionError(event)
sys.addaudithook(offline)
t=time.perf_counter()
import server as app
startup=time.perf_counter()-t
assert len(app.embedding._vectors)==200
srv=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
def call(path,data=None):
    con=http.client.HTTPConnection('127.0.0.1',srv.server_port,timeout=10)
    with_headers={'X-Session':app.nonce,'Content-Type':'application/json'}
    con.request('POST' if data else 'GET',path,json.dumps(data) if data else None,headers=with_headers)
    res=con.getresponse()
    raw=res.read()
    assert res.status==200,(path,res.status,raw[:120])
    con.close()
    return json.loads(raw) if data else raw
assert '描述你想找的画面' in call('/clues').decode()
def q(*ts,**opts):
    return call('/clues',dict(clues=True,query=dict(turns=ts,**opts)))
def ids(*ts,**opts):
    return [x['id'] for x in q(*ts,**opts)['hits']]
truth={f'{i:02}' for i in [*range(1,13),15,16,22,24]}
seq=json.loads((Path(__file__).parent/'frames.json').read_bytes())
truth.update(r['sha256'][:12] for r in seq if r['path'].startswith('sequence/'))
assert len(truth)==44
a=ids('人')
assert set(a)==truth and len(a)==len(truth),set(a)^truth
assert a==ids('茶壶','人')==ids('人物')==ids('帮我找一个人')
assert not ids('茶壶','在结果中找人')
assert ids('人','茶壶')==ids('茶壶') and ids('茶壶')[0]=='17'
walk=ids('行人')
assert set(walk)<truth and len(walk)==21
assert set(ids('人','骑电动车'))<truth and len(ids('人','骑电动车'))==16
assert set(ids('人','排除外卖员'))<truth
assert set(ids('人',camera='A'))=={r['id'] for r in app.demo+app.extra if r['camera']=='A' and r['id'] in truth}
assert not ids('人',category='商品')
assert ids('人行道') and ids('戴耳机的人')==['22']
assert not set(ids('没有人'))&truth
for sem in (True,False):
    assert set(call('/search',dict(query=dict(q='人',semantic=sem)))['ids'])<=truth
def fail(*args):raise RuntimeError('simulate unavailable encoder')
assert app.clues.shortlist(app.demo,['茶壶'],semantic_scores=fail)['hits'][0]['id']=='17'
expect={'烧水的电器':('17','21'),'正在往杯子里倒水':('21',),'用胶带打包发货':('29',),'蓝色耳机的商品图':('18',),'茶壶':('17',),'戴耳机的人':('22',)}
seen={k:ids(k)[:4] for k in expect}
for k,v in expect.items():assert seen[k] and seen[k][0] in v,(k,seen[k])
assert q('能烧开水的电器')['mode']=='关键词 + 语义'
assert call('/thumb/'+a[0]).startswith(b'RIFF')
bench=['人','行人','茶壶','蓝色耳机','雨夜街道','黄色校车','黑猫趴在电脑上','正在往杯子里倒水','骑电动车','白色小狗']
def run(k):
    begin=time.perf_counter()
    res=q(k)
    return [x['id'] for x in res['hits']],round((time.perf_counter()-begin)*1000,2)
first={k:run(k) for k in bench}
elapsed=[]
for k in bench*10:
    found,ms=run(k)
    assert found==first[k][0] and found,k
    elapsed.append(ms)
with ThreadPoolExecutor(4) as pool:
    for k,(found,ms) in zip(bench*4,pool.map(run,bench*4)):
        assert found==first[k][0]
srv.shutdown()
assert not blocked
summary=dict(images=200,person=len(a),pedestrians=len(walk),first_ten=a[:10],
             examples=seen,startup_seconds=round(startup,3),outbound_attempts=blocked,stable_runs=100,concurrent_runs=40,
             local_http_ms=dict(median=round(statistics.median(elapsed),2),p95=sorted(elapsed)[94],max=max(elapsed)))
print(json.dumps(summary,ensure_ascii=False,indent=2))
if '--save' in sys.argv:
    (Path(__file__).parent/'proof'/'hybrid.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),'utf8')
