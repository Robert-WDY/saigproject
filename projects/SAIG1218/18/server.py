"""Loopback-only offline transcription and static site. Never writes audio or account data."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os, json, threading, webbrowser, sys

ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
HOST='127.0.0.1:18218'
URL='http://'+HOST
LOCK=threading.Lock()
engine=None
def transcribe(pcm):
    global engine
    import numpy as np
    import sherpa_onnx
    with LOCK:
        if engine is None:
            engine=sherpa_onnx.OfflineRecognizer.from_sense_voice(
                model='model/model.int8.onnx', tokens='model/tokens.txt',
                num_threads=4, language='zh',use_itn=True)
        stream=engine.create_stream()
        x=np.frombuffer(pcm,dtype='<i2').astype(np.float32)/32768
        stream.accept_waveform(16000,np.pad(x,(3200,6400)))
        engine.decode_stream(stream)
        return stream.result.text.strip()

class Request(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send_data(self,body,mime='application/json',code=200):
        self.send_response(code)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Permissions-Policy','microphone=(self), camera=(), geolocation=()')
        self.send_header('Content-Security-Policy',"default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        f=self.path.split('?')[0].strip('/') or 'index.html'
        if self.headers.get('Host')!=HOST or f not in ('index.html','app.js','logic.js','style.css','bowl.svg','icons.svg'):
            return self.send_data(b'{}',code=404)
        mime={'html':'text/html','css':'text/css','js':'text/javascript','svg':'image/svg+xml'}[f.split('.')[-1]]
        self.send_data((ROOT/'web'/f).read_bytes(),mime+'; charset=utf-8')
    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=URL or self.path!='/listen' or self.headers.get('Content-Type')!='application/octet-stream':
            return self.send_data(b'{}',code=403)
        try: size=int(self.headers.get('Content-Length','0'))
        except ValueError: size=0
        if not 3200<=size<=1024000 or size%2: return self.send_data(b'{}',code=400)
        try:
            self.connection.settimeout(10)
            result=transcribe(self.rfile.read(size))
        except Exception:
            return self.send_data(b'{}',code=503)
        self.send_data(json.dumps({'text':result}).encode())

if __name__=='__main__':
    try:
        srv=ThreadingHTTPServer(('127.0.0.1',18218),Request)
    except OSError:
        if '--open' not in sys.argv:
            raise
        from http.client import HTTPConnection
        conn=HTTPConnection('127.0.0.1',18218,timeout=2)
        conn.request('GET','/index.html')
        if conn.getresponse().read(65536)!=(ROOT/'web/index.html').read_bytes():
            raise
        webbrowser.open(URL)
        sys.exit(0)
    print('Tao Xian Ju | '+URL+'  (Ctrl+C to stop)',flush=True)
    if '--open' in sys.argv:webbrowser.open(URL)
    try:srv.serve_forever()
    except KeyboardInterrupt:pass
    finally:srv.server_close()
