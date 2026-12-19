"""LAN demo. Serve only the public API on an explicitly private IPv4 interface."""
import argparse, ipaddress, json, re, socket, threading, subprocess, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import lru_cache
from urllib.parse import urlsplit, parse_qs
import qrcode
import logic

ROOT = Path(__file__).resolve().parent
lock = threading.RLock()

def lan_ip():
    try:
        return subprocess.check_output(['powershell.exe','-NoProfile','-Command',
            '(Get-NetIPConfiguration | Where-Object IPv4DefaultGateway | Select-Object -First 1).IPv4Address.IPAddress | Select-Object -First 1'],
            timeout=10, text=True, creationflags=0x08000000).strip()
    except (OSError,subprocess.SubprocessError,AttributeError):
        return next((v for v in socket.gethostbyname_ex(socket.gethostname())[2] if private(v)),'')

def private(ip):
    return any(ipaddress.ip_address(ip) in ipaddress.ip_network(net) for net in
               ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'))

@lru_cache(maxsize=40)
def qr(url):
    code=qrcode.QRCode(border=4)
    code.add_data(url)
    rows=code.get_matrix()
    n=len(rows)
    dots=''.join(f'M{x},{y}h1v1h-1Z' for y,row in enumerate(rows) for x,on in enumerate(row) if on)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="{dots}"/></svg>'.encode()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass

    def answer(self,code,data,mime='application/json'):
        body=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host')!=self.server.host:
            return self.answer(403,{})
        parts=urlsplit(self.path)
        if parts.path=='/':
            return self.answer(200,(ROOT/'index.html').read_bytes(),'text/html')
        if parts.path in ['/app.js','/style.css','/mark.svg']:
            return self.answer(200,(ROOT/parts.path[1:]).read_bytes(),
                {'js':'text/javascript','css':'text/css','svg':'image/svg+xml'}[parts.path.split('.')[-1]])
        if parts.path=='/qr':
            key=parse_qs(parts.query).get('id',[''])[0]
            if re.fullmatch('[0-9]{0,5}',key):
                return self.answer(200,qr(self.server.link+('?id='+key if key else '')),'image/svg+xml')
        return self.answer(404,{})

    def do_POST(self):
        if (self.path!='/api' or self.headers.get('Host')!=self.server.host or
            self.headers.get('Origin','http://'+self.server.host)!='http://'+self.server.host or
            self.headers.get_content_type()!='application/json'):
            return self.answer(403,{'error':'入口无效'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 1<=n<=8192: raise ValueError()
            payload=json.loads(self.rfile.read(n).decode())
            if not isinstance(payload,dict): raise ValueError()
            with lock:
                obj=logic.handle(payload,self.server.local)
                if self.server.local: obj['link']=self.server.link
                data=json.dumps(obj,ensure_ascii=False,allow_nan=False).encode()
            self.answer(200,data)
        except PermissionError:
            self.answer(403,{'error':'仅限店主电脑操作'})
        except (KeyError,ValueError,TypeError,RecursionError,OverflowError) as exc:
            self.answer(400,{'error':str(exc) if type(exc) is ValueError and str(exc).startswith('请') else '请检查输入并重试'})

def start(ip,port):
    if not ip or not private(ip): raise SystemExit('未找到局域网地址，请连接 Wi-Fi 并传入 --ip 指定本机地址')
    local=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    port=local.server_port
    public=ThreadingHTTPServer((ip,port),Handler)
    for s in [local,public]:
        s.local=s is local
        s.host=s.server_address[0]+':'+str(port)
        s.link='http://'+ip+':'+str(port)+'/'
    threading.Thread(target=public.serve_forever,daemon=True).start()
    return local,public

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--ip')
    parser.add_argument('--port',type=int,default=18117)
    parser.add_argument('--no-open',action='store_true')
    opts=parser.parse_args()
    local,public=start(opts.ip or lan_ip(),opts.port)
    url='http://'+local.host+'/?owner=1'
    print(url,public.link,flush=True)
    if not opts.no_open: webbrowser.open(url)
    try: local.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        public.shutdown()
        public.server_close()
        local.server_close()

