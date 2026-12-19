"""Run without a key or internet, exercising the actual API via FastAPI TestClient."""
import json
from pathlib import Path
from fastapi.testclient import TestClient
import app
from extra_check import extra
from verify import cases, points

def reject(*args,**kwargs):
    raise AssertionError('No network calls expected')

if __name__=='__main__':
    app.SESSION.post=reject
    client=TestClient(app.app)
    app.KEY='privacy-test'
    for q in ('passport TEST00000000','证件 ０００００００００','000 000 000','AB-0000000','test@example.invalid'):
        r=client.post('/api/ask',json={'q':q})
        assert r.json()['engine']=='privacy' and q not in r.text
    app.KEY=None
    results=[]
    for i,(q,expect,*prev) in enumerate(cases+extra):
        data=client.post('/api/ask',json=dict(q=q,prev=prev)).json()
        lang='en' if q[0].isascii() or q.startswith('英文') else 'zh'
        assert data['lang']==lang,q
        assert set(p['id'] for p in data['parts'])==set(expect.split()),q
        assert all(p['refs'] for p in data['parts'])
        if i<len(points):
            assert all(s in ' '.join(p[lang] for p in data['parts']) for s in points[i])
        results.append(dict(q=q,expected=expect,ok=True,**data))
    for url in ('/','/guide.html','/call.png','/house.js','/chat.js','/style.css'):
        assert client.get(url).status_code==200
    for url in ('/app.py','/.env','/start.ps1','/delivery/results.json'):
        assert client.get(url).status_code==404
    assert client.post('/api/ask',json=dict(q='')).status_code==400
    assert client.post('/api/ask',json=dict(q='x'*5000)).status_code==413
    Path('delivery/offline.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
    print('Offline PASS',len(results),'questions, 5 privacy, 6 public assets, 4 private paths, 2 invalid inputs')
