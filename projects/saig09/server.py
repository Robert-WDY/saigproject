"""Loopback only, no filesystem uploads or outbound services."""
import base64, io, json, hashlib, webbrowser, zipfile, secrets, sys, threading, time
from itertools import zip_longest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from search import BASE, sample, search, minutes
from vision import KINDS
import clues
import embedding

demo=sample()
extra=clues.initial_data()
try:
    embedding.prepare(demo+extra)
except Exception as e:
    print('离线语义索引不可用，保留关键词与属性匹配',type(e).__name__,flush=True)
live=[]
guard=threading.Lock()
nonce=secrets.token_hex(16)
def public(r):
    return dict(id=r['id'],camera=r['camera'],time=r['time'],category=r['fields']['category'])

def add(data):
    from vision import parse, decode
    from ride_vision import observe
    if data.get('camera') not in list('ABCD'):raise ValueError('请选择机位')
    minutes(data['time'])
    raw=base64.b64decode(data['image'],validate=True)
    sha=hashlib.sha256(raw).hexdigest()
    img=decode(raw)
    buf=io.BytesIO()
    img.info.clear()
    img.save(buf,format='PNG')
    with guard:
        if len(live)>=100 or sum(len(r['raw']) for r in live)+buf.tell()>512*1024**2:
            raise ValueError('现场库已满，请清空后再试')
        if any((r['sha256'],r['camera'],r['time'])==(sha,data['camera'],data['time']) for r in live):
            raise ValueError('该机位和时间已导入相同图片')
        row=dict(id=secrets.token_hex(5),time=data['time'],camera=data['camera'],raw=buf.getvalue(),
                 sha256=sha,fields=parse(img))
        caption=row['fields']['semantic_caption']
        if clues.re.search(clues.BIKE+'|摩托|踏板车',caption):
            row['tags']=clues.unpack(observe(img),caption)
        try:embedding.prepare([row])
        except Exception:pass
        live.append(row)
    return public(row)

def archive(items):
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        for r in items:
            ext='jpg' if r['raw'].startswith(b'\xff\xd8') else 'png'
            z.writestr(f"{r['camera']}_{r['time'].replace(':','')}_{r['id']}.{ext}",r['raw'])
        if any(r.get('subset')=='carla' for r in items):
            z.write(BASE/'carla/LICENSE','IPL-CARLA-Apache-2.0.txt')
        z.writestr('复核清单.json',json.dumps({'说明':'仅供人工复核，不作身份或行为认定。演示库时间与机位为模拟值。COCO 图片保留原图，署名及 CC BY 2.0 链接见各项 credit。IPL-CARLA 来源 https://huggingface.co/datasets/isp-uv-es/IPL-CARLA-dataset',
          '候选':[dict(public(r),source=r.get('source','本地图库'),credit=r.get('credit')) for r in items]},ensure_ascii=False,indent=2))
    return buf.getvalue()

class Handler(BaseHTTPRequestHandler):
    semantic_scores=staticmethod(embedding.semantic_scores)
    def log_message(self,*args):pass

    def reply(self,body,mime='application/json',status=200):
        if not isinstance(body,bytes):body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        if self.command!='HEAD':
            self.wfile.write(body)

    def allowed(self):
        return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'

    def do_GET(self):
        if not self.allowed():return self.reply({},status=403)
        if self.path=='/inventory':
            from collections import Counter
            rows=demo+extra
            return self.reply(dict(total=len(rows),vectors=len(embedding._vectors),
                ready=embedding._ready,counts=Counter(r.get('subset','sample') for r in rows),
                cameras=Counter(r['camera'] for r in rows)))
        if self.path=='/':
            return self.reply((BASE/'index.html').read_bytes().replace(b'__TOKEN__',nonce.encode()),'text/html; charset=utf-8')
        if self.path.split('?')[0]=='/clues':
            return self.reply((BASE/'clues.html').read_bytes().replace(b'__TOKEN__',nonce.encode()),'text/html; charset=utf-8')
        if self.path=='/guide':
            return self.reply((BASE/'guide.html').read_bytes(),'text/html; charset=utf-8')
        if self.path=='/license':
            return self.reply((BASE/'carla/LICENSE').read_bytes(),'text/plain; charset=utf-8')
        for r in demo+extra+live:
            if self.path=='/thumb/'+r['id']:
                preview=BASE/'thumb'/(r['id']+'.webp')
                if preview.is_file():return self.reply(preview.read_bytes(),'image/webp')
                return self.reply(r['raw'],'image/jpeg' if r['raw'].startswith(b'\xff\xd8') else 'image/png')
            if self.path=='/img/'+r['id'] and self.headers.get('Sec-Fetch-Site','same-origin') in ('same-origin','none'):
                return self.reply(r['raw'],'image/jpeg' if r['raw'].startswith(b'\xff\xd8') else 'image/png')
        self.reply({},status=404)

    def do_POST(self):
        if not self.allowed() or self.headers.get('X-Session')!=nonce:return self.reply({},status=403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if size>17*1024**2:raise ValueError('单图请小于 12 MB')
            data=json.loads(self.rfile.read(size))
            if self.path=='/add':return self.reply(add(data))
            if self.path=='/clear':
                with guard:
                    embedding.discard(live)
                    live.clear()
                return self.reply({})
            rows=list(live if data.get('live') else (demo+extra if data.get('clues') else demo))
            if not data.get('live') and data.get('clues'):
                if data.get('source')=='general':rows=list(demo)
                if data.get('source')=='coco':rows=[r for r in extra if r.get('subset')=='coco']
                if data.get('source')=='road':rows=[r for r in extra if r['source'].startswith('IPL-CARLA')]
                if data.get('source')=='sequence':rows=[r for r in extra if r['source'].startswith('AI')]
            by_id={r['id']:r for r in rows}
            if self.path=='/clues':
                return self.reply(clues.shortlist(rows,semantic_scores=self.semantic_scores,**data['query']))
            if self.path=='/trajectory':
                if data['anchor'] not in by_id:raise ValueError('所选画面不在当前库中')
                return self.reply(clues.trajectory(rows,data['anchor']))
            if self.path=='/browse':
                groups=[[r for r in rows if r['fields']['category']==k] for k in KINDS]
                cards=[public(r) for group in zip_longest(*groups) for r in group if r is not None]
                return self.reply(dict(cards=cards,liveCount=len(live),total=len(rows)))
            if self.path=='/search':
                if len(data['query'].get('q',''))>180:raise ValueError('描述限 180 字')
                result=search(rows,fast_encoder=True,**data['query'])
                return self.reply(dict(hits=[public(by_id[k]) for k in result['ids']],
                    total=len(rows),liveCount=len(live),**result))
            if self.path=='/export':
                ids=list(dict.fromkeys(data['ids']))
                if not 1<=len(ids)<=10:raise ValueError('请先检索')
                return self.reply(archive([by_id[k] for k in ids]),'application/zip')
            self.reply({},status=404)
        except (ValueError,KeyError,OSError,TypeError) as e:
            self.reply({'error':str(e) if isinstance(e,ValueError) else '图片或选项无效，请检查格式后重试'},status=400)
        except Exception as e:
            print(type(e).__name__,flush=True)
            self.reply({'error':'本地识别失败，请检查模型文件和可用显存'},status=500)

if __name__=='__main__':
    show_clues='--clues' in sys.argv
    server=ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 and not show_clues else 0),Handler)
    url=f'http://127.0.0.1:{server.server_port}/'
    if show_clues:url+='clues'
    print('本地检索已启动',url,'关闭此窗口将清空现场库。',flush=True)
    if len(sys.argv)==1 or show_clues:webbrowser.open(url)
    server.serve_forever()
