"""Offline integration check, temporary SQLite only. Does not call a model."""
import os,threading,tempfile,json,secrets
from pathlib import Path
from urllib.request import Request,build_opener,ProxyHandler
from urllib.error import HTTPError
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        os.environ['STATE_DIRECTORY']=tmp
        from start import server,LocalHandler
        server.init_db()
        with server.BoundedServer(('127.0.0.1',0),LocalHandler) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            base='http://127.0.0.1:'+str(srv.server_port)+'/saig33/'
            opener=build_opener(ProxyHandler({}))
            def call(route,data=None,token=''):
                binary=isinstance(data,bytes)
                body=data if binary or data is None else json.dumps(data).encode()
                headers={'Origin':'http://127.0.0.1:19333','Content-Type':'application/octet-stream' if binary else 'application/json','X-Mark-Session':token}
                with opener.open(Request(base+route,body,headers),timeout=6) as r:return r.read()
            for f in ('index.html','style.css','app.js'):
                assert call(f)==(Path(__file__).parent/'frontend'/f).read_bytes()
            assert json.loads(call('api/health'))['ok']
            token=json.loads(call('api/session',{'start':True}))['token']
            sample=secrets.token_bytes(2400)
            receipt=json.loads(call('api/store',sample,token))
            assert call('api/read',{'id':receipt['id']})==sample
            assert json.loads(call('api/remove',receipt))['removed']
            try:call('api/read',{'id':receipt['id']})
            except HTTPError as exc:assert exc.code==404
            else:raise AssertionError('revoked sample still accessible')
            srv.shutdown()
            print('PASS: static, health, session, store, read, remove, 404')
