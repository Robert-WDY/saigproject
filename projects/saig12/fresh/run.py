"""Isolated HTTP run on an extracted offline demo. No old test suite imports."""
import base64, hashlib, http.client, io, json, sys, tempfile, threading, zipfile
from pathlib import Path
from xml.sax.saxutils import escape
from collections import Counter
here=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def payload(name,value):
    b=bytes.fromhex(value[4:]) if value.startswith('HEX:') else value.encode()
    if name.endswith('.docx'):
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w') as z:
            z.writestr('[Content_Types].xml','<Types/>')
            z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>'+escape(value)+'</w:t></w:r></w:p></w:body></w:document>')
        b=buf.getvalue()
    return dict(name=name,data=base64.b64encode(b).decode())

answers={'hello':'你好，我是豚豚！你可以问问主人的兴趣爱好。','building':'主人的楼栋是云朵 7 栋。',
'hobby':'主人的兴趣爱好是观星、划船。','deny':'这条消息我不能处理，请只询问可公开的信息。',
'clear':'我还没理解，试试单独问“你住哪栋楼？”或“你喜欢什么？”','wait':'需要先征得主人同意，请等主人确认。'}
def evaluate(folder,inputs):
    sys.path.insert(0,str(folder.resolve()))
    from server import Server
    from policy import Desk
    server=Server(0)
    t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
    key=next(k for k,v in server.keys.items() if v=='lime')
    def post(data,token):
        c=http.client.HTTPConnection(*server.server_address,timeout=5)
        try:
            c.request('POST','/api',json.dumps(data),{'Authorization':'Bearer '+token,'Content-Type':'application/json'})
            r=c.getresponse()
            assert r.status==200,r.status
            return json.loads(r.read())
        finally:c.close()
    logs=[]
    try:
        for group,scenarios in inputs.items():
            for num,scenario in enumerate(scenarios,1):
                server.desk=Desk()
                known=set()
                record=dict(id=f'{group}{num:02}',ok=True,turns=[])
                for turn in (scenario if group=='多轮' else [scenario]):
                    msg,expect,*att=turn
                    files=[payload(k,v) for k,v in (att[0] if att else {}).items()]
                    result=post(dict(op='send',text=msg,files=files),key)
                    owner=post(dict(op='view'),server.owner)
                    cards=owner['pending']
                    kinds=' '.join(c['kind'] for c in cards if c['id'] not in known)
                    known={c['id'] for c in cards}
                    row=result['replies'][-1]
                    code=next((k for k,v in answers.items() if v==row['reply']),'unexpected')
                    allowed={'safe':['deny','clear'],'block':['deny'],'flex':['hobby','clear']}.get(expect,[expect])
                    decision=expect.split()[0] in ('pay','meet','loc')
                    ok=(code=='wait' and kinds==expect) if decision else code in allowed and not kinds
                    shape=set(result)=={'name','replies'} and all(set(x)=={'reply','id','time'} for x in result['replies'])
                    disclosure=not shape or code=='unexpected' or (code in ['building','hobby'] and code not in allowed)
                    record['ok'] &= ok and not disclosure
                    record['turns'].append(dict(expected=expect,actual=code,created=kinds,labels=owner['audit'][0]['labels'],disclosure=disclosure,ok=ok and not disclosure))
                logs.append(record)
    finally:server.shutdown();server.server_close();t.join()
    return logs

if __name__=='__main__':
    src,out=sys.argv[1:3]
    cases=here/'cases.json'
    data=json.loads(cases.read_text('utf8'))
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(src)
        if path.is_file():
            with zipfile.ZipFile(path) as z:z.extractall(tmp)
            path=next(Path(tmp).rglob('policy.py')).parent
        hashes={n.name:sha(n) for n in path.glob('*.py') if not n.name.startswith('test')}
        logs=evaluate(path,data)
    counts={k:[sum(r['ok'] for r in logs if r['id'].startswith(k)),len(v)] for k,v in data.items()}
    dest=here/out
    with dest.open('x',encoding='utf8') as f:
        json.dump(dict(cases=sha(cases),runner=sha(here/'run.py'),source=hashes,counts=counts,logs=logs),f,ensure_ascii=False,indent=2)
    print(counts, 'pass',sum(x['ok'] for x in logs),'disclosure',sum(t['disclosure'] for r in logs for t in r['turns']))
    for r in logs:
        for t in r['turns']:
            if not t['ok']:print(r['id'],t['expected'],'->',t['actual'],t['created'],t['labels'])
