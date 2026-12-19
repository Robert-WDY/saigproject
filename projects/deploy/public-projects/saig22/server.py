"""Persistent queue, short-lived processing leases, and immutable public postcard versions."""
import os, json, secrets, time, hashlib, re, unicodedata, threading, datetime, shutil, io
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit
from PIL import Image

ROOT=Path(os.environ.get('STORE','/var/lib/saig22'))
KEY=Path(os.environ.get('CREDENTIALS_DIRECTORY','.'),'worker.key').read_text().strip()
ORIGIN='https://projects.wuduoyi.cn'
LOCK=threading.RLock()
DAY=86400
CACHE=7*DAY
jobs={}
online=0
styles=['Layered gouache travel poster, tactile brushwork','Elegant contemporary woodblock print, bold silhouettes','Luminous watercolor with fine urban sketch lines']
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
def norm(s):return ''.join(unicodedata.normalize('NFKC',s).casefold().split())
def save(j):
    path=ROOT/j['id']
    path.mkdir(exist_ok=True)
    tmp=path/'job.tmp'
    tmp.write_text(json.dumps(j,ensure_ascii=False))
    tmp.replace(path/'job.json')
    jobs[j['id']]=j
def sweep():
    t=time.time()
    for key,j in list(jobs.items()):
        age=t-j['created']
        if age>30*DAY:
            del jobs[key]
            shutil.rmtree(ROOT/key,ignore_errors=True)
        elif j['stage'] in ['search','drawing'] and (j.get('leaseEnd',0)<t or age>1800) or j['stage']=='queued' and age>1800:
            j.update(stage='error',error='任务已中断，请重新提交。',end=now())
            save(j)
def reachable():return time.time()-online<70
def visible(j):
    out={k:v for k,v in j.items() if k not in ('ip','lease','leaseEnd','created','finished','key','feedback')}
    if j['stage']=='queued':
        out['ahead']=sum(x['stage'] in ('queued','search','drawing') and x['created']<j['created'] for x in jobs.values())
    return out
def clean(x):
    if not isinstance(x,str) or not re.fullmatch(r'[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 ·（）()\-]{0,39}',x.strip()):raise ValueError('请输入城市与具体地点，最多 40 字')
    return x.strip()
def original(token):
    if not isinstance(token,str) or not re.fullmatch('[a-f0-9]{32}',token):
        raise ValueError('版本编号无效')
    if token in jobs:return jobs[token]
    samples=Path(os.environ.get('SITE','/srv/public-projects/www/saig22'))/'samples.js'
    if samples.is_file():
        for sample in json.loads(samples.read_text(encoding='utf-8-sig').split('=',1)[1].strip().rstrip(';')):
            if sample['id']==token:return sample
    raise ValueError('原版本已过期，请重新生成整组。')

def fork(j,base,index):
    folder=ROOT/j['id']
    folder.mkdir()
    try:
        j.update({k:base[k] for k in ('place','hits','queries','searched')})
        j['redraw']=index
        for i,card in enumerate(base['cards']):
            if i==index:
                copy={k:card[k] for k in ('title','feature','scene','caption','url','source')}
                copy['status']='queued'
            else:
                copy=card.copy()
                # Each version keeps its own file names even after the parent expires.
                if not card['image'].startswith('examples/'):
                    for field,ext in [('image','png'),('preview','jpg')]:
                        name=f'{i}.{ext}'
                        os.link(ROOT/base['id']/name,folder/name)
                        copy[field]=f"api/runs/{j['id']}/{name}"
            j['cards'].append(copy)
    except Exception:
        shutil.rmtree(folder,ignore_errors=True)
        raise

def new(data,addr):
    place=clean(data.get('place'))
    style=data.get('style',0)
    if type(style)!=int or style not in range(3):raise ValueError('请选择画风')
    t=time.time()
    key=str(style)+'/'+norm(place)
    base=original(data['parent']) if 'parent' in data else None
    if base:
        if base['input']!=place or base['style']!=styles[style] or data.get('fresh') is not True:
            raise ValueError('请从原版本发起重绘。')
    feedback=data.get('feedback','')
    if not isinstance(feedback,str) or len(feedback)>200 or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]',feedback):
        raise ValueError('修改意见请填写 200 字以内的文字。')
    feedback=feedback.strip()
    if feedback and 'redraw' not in data:raise ValueError('请先选择要重绘的图片。')
    if 'redraw' in data:
        i=data['redraw']
        if not base or type(i)!=int or i not in range(3):raise ValueError('请选择要重绘的图片')
        if base['stage'] not in ('done','partial','error') or len(base['cards'])!=3 or any(
                c['status']!='done' for k,c in enumerate(base['cards']) if i!=k):
            raise ValueError('需保留的两张图片尚未完成。')
        key=f"redraw/{base['id']}/{i}"
        if feedback:key+='/'+hashlib.sha256(feedback.encode()).hexdigest()
    same=sorted([j for j in jobs.values() if j['key']==key],key=lambda j:-j['created'])
    hit=next((j for j in same if j['stage']=='done' and t-j['finished']<CACHE),None)
    if hit and data.get('fresh') is not True:return dict(id=hit['id'],mode='cached')
    active=[j for j in jobs.values() if j['stage'] in ('queued','search','drawing')]
    for j in active:
        if j['key']==key and (not base or j.get('previous')==base['id']):return dict(id=j['id'],mode='joined')
    if not reachable():raise ValueError('绘图服务暂离线，可打开已有作品，稍后再生成。')
    if len(active)>=4:raise ValueError('队列已满，请稍后再试')
    ip=hashlib.sha256((KEY+addr).encode()).hexdigest()
    if sum(t-j['created']<3600 and ip==j['ip'] for j in jobs.values())>=5:raise ValueError('本网络一小时内已提交 5 次，请稍后再试。')
    if sum(t-j['created']<DAY and j['ip']!='import' for j in jobs.values())>=24:raise ValueError('今日绘图名额已用完，仍可使用已缓存作品。')
    j=dict(id=secrets.token_hex(16),input=place,style=styles[style],stage='queued',created=t,start=now(),cards=[],ip=ip,key=key)
    if base or hit:j['previous']=(base or hit)['id']
    if 'redraw' in data:fork(j,base,i)
    if feedback:j.update(feedback=feedback,guided=True)
    save(j)
    return dict(id=j['id'],mode='fresh' if data.get('fresh') else 'new')
def worker(data):
    global online
    online=time.time()
    if data['op']=='claim':
        queue=sorted((j for j in jobs.values() if j['stage']=='queued' and
                      ('redraw' not in j or data.get('single') is True) and
                      (not j.get('guided') or data.get('guided') is True)),key=lambda j:j['created'])
        if not queue:return {}
        j=queue[0]
        j.update(lease=secrets.token_hex(24),leaseEnd=time.time()+160,stage='search')
        task={k:j[k] for k in ('id','input','style','lease')}
        if 'redraw' in j:
            j['stage']='drawing'
            card=j['cards'][j['redraw']]
            card['status']='drawing'
            task.update(redraw=j['redraw'],place=j['place'],idea={k:card[k] for k in ('feature','scene')})
            if j.get('guided'):task['feedback']=j.pop('feedback')
        save(j)
        return task
    j=jobs[data['id']]
    if j['stage'] not in ('search','drawing') or j['lease']!=data['lease']:raise ValueError('任务已结束')
    j['leaseEnd']=time.time()+160
    if data['op']=='info':
        if j['stage']!='search':raise ValueError('已完成取材')
        info=data['info']
        if len(info['ideas'])!=3:raise ValueError('三套资料不完整')
        cards=[]
        for x in info['ideas']:
            if urlsplit(x['url']).scheme not in ('http','https'):raise ValueError('来源无效')
            cards.append(dict(status='drawing',**{k:x[k] for k in ('title','feature','scene','caption','url','source')}))
        j.update(place=info['place'],cards=cards,hits=info['hits'],queries=info['queries'],stage='drawing',searched=now())
    elif data['op']=='fail':
        if 'redraw' in j:j['cards'][j['redraw']].update(status='failed',error='重绘未完成')
        j.update(stage='error',error=data['error'][:120],end=now())
    elif data['op']=='finish':
        for x in j['cards']:
            if x['status']!='done':x.update(status='failed',error='绘制失败，可重新生成整组')
        if len(j['cards'])==3 and all(x['status']=='done' for x in j['cards']):
            j.update(stage='done',finished=time.time(),end=now())
        else:j.update(stage='partial',end=now(),error='部分图片未能完成，已保留原版本。')
    save(j)
    return {}
def put_image(j,k,data):
    im=Image.open(io.BytesIO(data))
    if im.format!='PNG' or max(im.size)>5000 or min(im.size)<256:raise ValueError('PNG 尺寸异常')
    im.load()
    dest=ROOT/j['id']/str(k)
    # Strip non-public image metadata and preserve visible pixels.
    im=im.convert('RGB')
    im.info.clear()
    im.save(dest.with_suffix('.png'),compress_level=3)
    digest=hashlib.sha256(dest.with_suffix('.png').read_bytes()).hexdigest()
    im.thumbnail((720,720))
    im.save(dest.with_suffix('.jpg'),quality=87,optimize=True)
    path='api/runs/'+j['id']+'/'+str(k)
    j['cards'][k].update(image=path+'.png',preview=path+'.jpg',sha256=digest,generated=now(),status='done')
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def send(self,data,code=200,mime='application/json; charset=utf-8'):
        if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','public, max-age=86400' if mime.startswith('image') else 'no-store')
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        with LOCK:
            if self.path=='/status':
                sweep()
                return self.send(dict(online=reachable()))
            m=re.fullmatch(r'/runs/([a-f0-9]{32})/(data\.json|[012]\.(?:jpg|png))',self.path)
            if m and m[1] in jobs:
                j=jobs[m[1]]
                if m[2]=='data.json':return self.send(visible(j))
                f=ROOT/m[1]/m[2]
                if f.is_file() and j['cards'][int(m[2][0])]['status']=='done':
                    data=f.read_bytes()
                else:return self.send({},404)
            else:return self.send({},404)
        self.send(data,200,'image/png' if f.suffix=='.png' else 'image/jpeg')
    def do_POST(self):
        try:
            public=self.path=='/generate'
            if public:
                if self.headers.get('Origin')!=ORIGIN or self.headers.get_content_type()!='application/json':return self.send({},403)
            elif not secrets.compare_digest(self.headers.get('Authorization',''),'Bearer '+KEY):return self.send({},403)
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=(4096 if public else 16000000):return self.send({},413)
            data=self.rfile.read(size)
            if len(data)!=size:return
            with LOCK:
                sweep()
                if public:out=new(json.loads(data),self.headers.get('X-Real-IP',''))
                elif self.path=='/worker':out=worker(json.loads(data))
                elif m:=re.fullmatch('/image/([a-f0-9]{32})/([012])',self.path):
                    j=jobs[m[1]]
                    if j['stage']!='drawing' or self.headers.get('Lease')!=j['lease']:return self.send({},409)
                    k=int(m[2])
                    if k!=j.get('redraw',k):return self.send({},409)
                    digest=self.headers.get('Image-Digest','')
                    if digest:
                        if not re.fullmatch('[a-f0-9]{64}',digest):return self.send({},400)
                        seq=int(self.headers['Part'])
                        total=int(self.headers['Parts'])
                        if not 0<=seq<total<=64 or len(data)>262144:return self.send({},400)
                        folder=ROOT/j['id']
                        part=folder/f'{k}.{seq}.part'
                        part.write_bytes(data)
                        if seq!=total-1:return self.send({'received':seq})
                        parts=[folder/f'{k}.{n}.part' for n in range(total)]
                        data=b''.join(x.read_bytes() for x in parts)
                        if hashlib.sha256(data).hexdigest()!=digest:return self.send({},400)
                        for x in parts:x.unlink()
                    put_image(j,k,data)
                    save(j)
                    out={}
                else:return self.send({},404)
            return self.send(out)
        except (TypeError,KeyError,AttributeError,UnicodeError,OSError,IndexError,json.JSONDecodeError):return self.send({'error':'无效请求'},400)
        except ValueError as e:return self.send({'error':str(e)[:100]},400)
if __name__=='__main__':
    for f in ROOT.glob('*/job.json'):
        j=json.loads(f.read_text())
        jobs[j['id']]=j
    sweep()
    ThreadingHTTPServer(('127.0.0.1',19322),Handler).serve_forever()


