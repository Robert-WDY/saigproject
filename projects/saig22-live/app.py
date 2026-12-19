"""Loopback only. Geometry and PDF rendering run in the browser."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import os,sys,json,uuid,threading,datetime,re,webbrowser,shutil
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import engine

PUBLIC=Path(__file__).resolve().parent/'public'
DATA=Path(os.getenv('LOCALAPPDATA',Path.home()))/'SAIG22Studio'/'runs'
DATA.mkdir(exist_ok=True,parents=True)
states={}
lock=threading.RLock()
styles=['Layered gouache travel poster, tactile brushwork','Elegant contemporary woodblock print, bold silhouettes','Luminous watercolor with fine urban sketch lines']
def stamp():return datetime.datetime.now().astimezone().isoformat(timespec='seconds')

def save(job):
    folder=DATA/job['id']
    folder.mkdir(exist_ok=True)
    tmp=folder/'data.tmp'
    tmp.write_text(json.dumps(job,ensure_ascii=False,indent=2),encoding='utf8')
    tmp.replace(folder/'data.json')

def update(job,**values):
    with lock:
        job.update(values)
        save(job)
def failure(e):
    if isinstance(e,FileNotFoundError):return '未找到 Codex CLI。请安装并登录后重试。'
    if isinstance(e,json.JSONDecodeError):return '资料格式异常，请重新查询'
    if isinstance(e,ValueError):return str(e)[:160]
    print('任务错误',type(e).__name__,flush=True)
    return '本次请求失败，请查看服务窗口并重试'

def render(job,k):
    card=job['cards'][k]
    with lock:
        card.update(status='drawing')
        save(job)
    try:
        data,metadata=engine.paint(job['place'],card,job['style'])
        (DATA/job['id']/f'{k}.png').write_bytes(data)
        with lock:
            card.update(status='done',image=f"/runs/{job['id']}/{k}.png",generated=stamp(),**metadata)
            save(job)
    except Exception as e:
        with lock:
            card.update(status='failed',error=failure(e))
            save(job)
def work(job,indices):
    try:
        if indices is None:
            info=engine.query(job['input'])
            cards=[dict(x,status='queued') for x in info.pop('ideas')]
            update(job,**info,cards=cards,stage='drawing',searched=stamp())
            indices=range(3)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(lambda k:render(job,k),indices))
        update(job,stage='done' if all(x['status']=='done' for x in job['cards']) else 'partial',end=stamp())
    except Exception as e:
        update(job,stage='error',error=failure(e),end=stamp())

def launch(data):
    with lock:
        if any(x['stage'] in ['search','drawing'] for x in states.values()):raise ValueError('已有任务进行中，请等待完成')
        if 'retry' in data:
            job=states.get(data['retry'])
            if not job or job['stage']!='partial':raise ValueError('没有可重试的图片')
            indices=[k for k,c in enumerate(job['cards']) if c['status']=='failed']
            for k in indices:job['cards'][k].update(status='queued',error='')
            job['stage']='drawing'
        else:
            place=data.get('place','').strip()
            if not re.fullmatch(r'[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 ·（）()\-]{0,39}',place):
                raise ValueError('请输入 1 至 40 字的城市和具体地点')
            style=int(data.get('style',0))
            if style not in range(len(styles)):raise ValueError('请选择画风')
            job=dict(id=uuid.uuid4().hex,input=place,style=styles[style],stage='search',start=stamp(),cards=[])
            indices=None
        states[job['id']]=job
        save(job)
        threading.Thread(target=work,args=(job,indices),daemon=True).start()
        return job['id']

class Handler(BaseHTTPRequestHandler):
    def reply(self,value,status=200,mime='application/json; charset=utf-8'):
        if not isinstance(value,bytes):value=json.dumps(value,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(value)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(value)
    def valid(self):
        return self.headers.get('Host')==self.server.addr
    def do_GET(self):
        if not self.valid():return self.reply({},403)
        path=self.path.split('?')[0]
        if path=='/':path='/index.html'
        if path in ['/index.html','/app.js','/print.js','/style.css']:
            mime={'.js':'text/javascript','.html':'text/html','.css':'text/css'}[Path(path).suffix]
            return self.reply((PUBLIC/path[1:]).read_bytes(),mime=mime+'; charset=utf-8')
        m=re.fullmatch('/runs/([0-9a-f]{32})/(data.json|[012][.]png)',path)
        if m:
            file=DATA/m[1]/m[2]
            if file.is_file():
                if file.suffix=='.png':return self.reply(file.read_bytes(),mime='image/png')
                with lock:
                    job=json.loads(file.read_bytes())
                    if m[1] not in states and job['stage'] in ['search','drawing']:
                        job.update(stage='error',error='服务曾中断，请重新查询')
                    return self.reply(job)
        return self.reply({},404)
    def do_POST(self):
        if not self.valid() or self.headers.get('Origin')!='http://'+self.server.addr or self.path!='/generate' or self.headers.get_content_type()!='application/json':return self.reply({},403)
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=1500:raise ValueError('输入内容过长')
            token=launch(json.loads(self.rfile.read(length)))
            return self.reply({'id':token},202)
        except (TypeError,ValueError,KeyError,AttributeError) as e:return self.reply({'error':str(e)},400)
    def log_message(self,*a):pass
if __name__=='__main__':
    port=int(os.getenv('SAIG22_PORT','18222'))
    try:server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    except OSError:server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.addr='127.0.0.1:'+str(server.server_port)
    print('http://'+server.addr,flush=True)
    if '--no-browser' not in sys.argv:webbrowser.open('http://'+server.addr)
    server.serve_forever()
