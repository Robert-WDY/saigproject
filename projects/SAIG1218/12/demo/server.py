"""Local single-owner demo. Start with python server.py, stop with Ctrl+C."""
import argparse
import json
import secrets
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from intake import strict_json
from policy import Desk, PEERS

PUBLIC = Path(__file__).parent / 'public'
STATIC = {'/': ('index.html','text/html'), '/app.js':('app.js','text/javascript'),
          '/style.css':('style.css','text/css'),'/fin.svg':('fin.svg','image/svg+xml')}

class Server(ThreadingHTTPServer):
    def __init__(self, port):
        super().__init__(('127.0.0.1',port),Handler)
        self.desk = Desk()
        self.owner = secrets.token_urlsafe(32)
        self.keys = {secrets.token_urlsafe(24):k for k in PEERS}
        self.origin = 'http://127.0.0.1:'+str(self.server_port)

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self,*_):
        pass

    def answer(self,code,obj=None,mime='application/json'):
        body = obj if isinstance(obj,bytes) else json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        self.send_header('Referrer-Policy','no-referrer')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path not in STATIC:
            return self.answer(404)
        path,mime = STATIC[self.path]
        self.answer(200,(PUBLIC/path).read_bytes(),mime)

    def do_POST(self):
        s = self.server
        if (self.path!='/api' or 'http://'+self.headers.get('Host','')!=s.origin
            or self.headers.get('Origin',s.origin)!=s.origin
            or self.headers.get_content_type()!='application/json'
            or self.headers.get('Transfer-Encoding') or len(self.headers.get_all('Content-Length',[]))!=1):
            return self.answer(403)
        key = self.headers.get('Authorization','').removeprefix('Bearer ')
        owner = secrets.compare_digest(key.encode(),s.owner.encode())
        peer = s.keys.get(key)
        if not owner and not peer:
            return self.answer(401)
        try:
            n = int(self.headers['Content-Length'])
            if not 0<n<=1_450_000:
                return self.answer(413)
            payload = strict_json(self.rfile.read(n).decode())
            if type(payload)!=dict or type(payload.get('op'))!=str:
                raise ValueError
            op = payload.pop('op')
            with s.desk.lock:
                added=None
                if op=='send':
                    if owner:
                        peer=payload.pop('peer')
                    if peer not in s.desk.peers or set(payload)!={'text','files'}:
                        raise ValueError
                    s.desk.send(peer,payload['text'],payload['files'])
                elif op=='view' and not payload:
                    pass
                elif owner and op=='add' and set(payload)=={'name'}:
                    added=s.desk.add(payload['name'])
                    s.keys[secrets.token_urlsafe(24)]=added
                elif owner:
                    s.desk.command(op,payload)
                else:
                    return self.answer(403)
                result=s.desk.view(None if owner else peer)
                if owner:
                    result['links']={v:s.origin+'/#'+k for k,v in s.keys.items()}
                    result['added']=added
                # Serialize a coherent snapshot before releasing the decision lock.
                result=json.dumps(result,ensure_ascii=False).encode()
        except (ValueError,KeyError,TypeError,RecursionError,OverflowError):
            return self.answer(400)
        self.answer(200,result)

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=18112)
    parser.add_argument('--no-open',action='store_true')
    args = parser.parse_args()
    server = Server(args.port)
    url = server.origin+'/#'+server.owner
    print('豚豚 · 仅本机运行。请保管主人入口，访客请用页面内的访客链接。',flush=True)
    print(url,flush=True)
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
