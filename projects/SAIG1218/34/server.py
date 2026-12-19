from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from pathlib import Path
import threading,subprocess,webbrowser,json,sys
base=Path(__file__).parent.resolve()
mutex=threading.Lock()
def recognize(sample=None):
    cmd=['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(base/'speech.ps1')]
    if sample is not None:
        cmd+=['test',str(sample)]
    r=subprocess.run(cmd,capture_output=True,timeout=18,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    if r.returncode: return -2
    return int(r.stdout.strip().splitlines()[-1])
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def reply(self,value,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(value)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(value)
    def do_GET(self):
        name=self.path[1:] or 'index.html'
        mime={'index.html':'text/html','app.js':'text/javascript','style.css':'text/css'}.get(name)
        if not mime:return self.send_error(404)
        self.reply((base/name).read_bytes(),mime)
    def do_POST(self):
        address='127.0.0.1:'+str(self.server.server_port)
        if self.path!='/listen' or self.headers.get('Host')!=address or self.headers.get('Origin')!='http://'+address or self.headers.get('X-Speech')!='once':
            return self.send_error(403)
        if not mutex.acquire(False):return self.send_error(409)
        try:
            try: i=recognize()
            except Exception: i=-2
            self.reply(json.dumps(i).encode(),'application/json')
        finally:mutex.release()
def serve(port=18234):
    return ThreadingHTTPServer(('127.0.0.1',port),Handler)
if __name__=='__main__':
    server=serve()
    url='http://127.0.0.1:18234/'
    print(url,flush=True)
    if '--open' in sys.argv:webbrowser.open(url)
    server.serve_forever()