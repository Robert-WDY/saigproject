"""Mock the upstream, keep the real loopback service and SQLite accounting."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import json, tempfile, threading, urllib.request, urllib.error, secrets, hashlib
from types import SimpleNamespace
import server as s

class Fixture:
    def open(self,req,timeout):
        self.payload=json.loads(req.data)
        return closing(SimpleNamespace(read=lambda n:json.dumps({'choices':[self.choice]}).encode(),close=lambda:None))

def run():
    checks=[]
    def check(label,result):
        assert result,label
        checks.append(label)
    with tempfile.TemporaryDirectory() as d:
        s.STATE=Path(d)
        s.init()
        fixture=Fixture()
        fixture.choice=dict(message={'content':json.dumps({'warm':'5点到。','plain':'2036年。','brief':'火车。','scene':'一辆火车驶向远方'})})
        gen=lambda:s.quick.generate('五点出发去赶火车'*75,'drafts','test','model','https://example.invalid',fixture)
        check('数字变体不会导致整包失败',len(gen()['drafts'])==3 and fixture.payload['max_tokens']>=3000)
        fixture.choice=dict(finish_reason='length',message={'content':'{"warm":"留住这句话。","plain":"还没'})
        check('截断只保留完整稿',gen()['drafts']=={'warm':'留住这句话。'})
        fixture.choice=dict(message={'content':'{"plain":"没问题。","warm":"https://invalid"}'})
        check('非法单稿隔离',gen()['drafts']=={'plain':'没问题。'})
        s.quick.generate=lambda *a:{'replies':['十年后呢？']}
        s.illustrate.generate=lambda *a:'image'
        with s.Server(('127.0.0.1',0),s.Handler) as srv:
            srv.key='test'
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            def ask(action,body,token=''):
                binary=isinstance(body,bytes)
                req=urllib.request.Request('http://127.0.0.1:'+str(srv.server_port)+s.PREFIX+action,body if binary else json.dumps(body).encode(),
                    {'Origin':s.ORIGIN,'Content-Type':'application/octet-stream' if binary else 'application/json','X-Mark-Session':token,'X-Mark-Consent':'store'})
                try:
                    with urllib.request.urlopen(req,timeout=10) as r:
                        return r.status,r.read() if action=='read' else json.load(r)
                except urllib.error.HTTPError as e:return e.code,None
            users=[ask('session',{'start':True})[1]['token'] for _ in range(200)]
            body={'consent':True,'style':'reply','source':'我想和外婆一起吃饭'}
            pic=dict(body,style='ink')
            check('无会话拒绝调用',ask('letter',body)[0]==401)
            check('旧分支关闭',ask('letter',dict(body,style='warm'),users[0])[0]==400)
            with ThreadPoolExecutor(max_workers=8) as pool:
                outcomes=list(pool.map(lambda u:ask('letter',body,u)[0],users*6))
                images=list(pool.map(lambda u:ask('picture',pic,u)[0],users))
            check('同一来源 200 会话共 1200 次文本',outcomes==[200]*1200 and ask('letter',body,users[0])[0]==429)
            check('同一来源 200 会话各一张图并限制下一张',images==[200]*200 and ask('picture',pic,users[0])[0]==429)
            with closing(s.db()) as db:db.execute('delete from usage')
            def fail(*args):raise ValueError()
            s.quick.generate=s.illustrate.generate=fail
            check('上游失败返回明确',ask('letter',body,users[0])[0]==502 and ask('picture',pic,users[1])[0]==502)
            with closing(s.db()) as db:check('失败释放额度',db.execute('select count(*) from usage').fetchone()[0]==0)
            blob=secrets.token_bytes(8192)
            x=ask('store',blob,users[0])[1]
            check('二进制存取一致',ask('read',{'id':x['id']})[1]==blob)
            check('无凭据不可删除',ask('remove',{'id':x['id']})[0]==403)
            check('删除后失效',ask('remove',x)[0]==200 and ask('read',x)[0]==404)
            srv.shutdown()
    root=Path(__file__).resolve().parent.parent
    files=[Path(__file__).with_name(name) for name in ['server.py','illustrate.py','quick.py']]
    (root/'服务复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256((root/'index.html').read_bytes()).hexdigest(),
        后端={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in files},通过=checks,范围='本机回环，模拟网关，8 路并发，非 200 人同时调用真实模型。'),ensure_ascii=False,indent=2),encoding='utf8')
    print(len(checks),'PASS')
if __name__=='__main__':run()
