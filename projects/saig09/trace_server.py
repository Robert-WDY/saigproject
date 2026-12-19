"""寻帧 07 | 单日离线外观候选复核。"""
import io, json, hashlib, sys, zipfile, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
from clues import BASE, visual, trajectory, summary, NAMES, PLACES

def read_rows():
    for d in json.loads((BASE/'frames.json').read_text('utf8')):
        if not d['path'].startswith('sequence/'):
            continue
        raw=(BASE/d['path']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=d['sha256']:
            raise ValueError('图片校验失败')
        yield dict(id=d['sha256'][:12],camera=d['camera'],time=d['time'],raw=raw,
                   fields=dict(category='街区',semantic_caption=d['caption']),
                   tags=d.get('tags',{}),source='AI 合成')

rows=sorted(read_rows(),key=lambda r:r['time'])
images={r['id']:r['raw'] for r in rows}

def find(anchor):
    if anchor not in images:
        raise ValueError('请从图库选择图片')
    result=trajectory(rows,anchor)
    features=visual(next(r for r in rows if r['id']==anchor))
    result['features']={name:features[k] for k,name in NAMES.items() if k in features}
    return result

def pack(request):
    anchor=request['anchor']
    ids=request['ids']
    note=request['note']
    items=[r for r in find(anchor)['items'] if r['id'] in ids]
    if not isinstance(ids,list) or len(items)!=len(ids) or anchor not in ids or not isinstance(note,str) or len(note)>200:
        raise ValueError('复核选择有误')
    output=io.BytesIO()
    lines=['寻帧 | 合成街景，仅供人工复核。连线仅表时间顺序，不确认身份与实际路径。','复核说明　'+note,'']
    with zipfile.ZipFile(output,'w') as z:
        for i,r in enumerate(items,1):
            name=f"{i:02}-{r['camera']}.png"
            z.writestr(name,images[r['id']])
            lines.append('　'.join([name,r['time'],PLACES[r['camera']],'、'.join(r['why']),r['caption']]))
        z.writestr('复核清单.txt','\r\n'.join(lines).encode('utf-8-sig'))
    return output.getvalue()

class Handler(BaseHTTPRequestHandler):
    def send(self,data,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header('Cache-Control','no-store' if mime=='application/zip' else 'private, max-age=120')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url=urlsplit(self.path)
        key=url.path
        if key.startswith('/img/') and key[5:] in images:
            return self.send(images[key[5:]],'image/png')
        if key in ('/','/trace.js'):
            return self.send((BASE/(key[1:] or 'trace.html')).read_bytes(),
                             ('text/html' if key=='/' else 'text/javascript')+'; charset=utf-8')
        if key=='/catalog':
            data=dict(places=PLACES,rows=[summary(r) for r in rows])
        elif key=='/find':
            try:
                data=find(parse_qs(url.query).get('id',[''])[0])
            except ValueError:
                return self.send_error(400)
        else:
            return self.send_error(404)
        self.send(json.dumps(data,ensure_ascii=False).encode(),'application/json')

    def do_POST(self):
        if self.path!='/export' or self.headers.get_content_type()!='application/json':
            return self.send_error(400)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<=4096:
                raise ValueError
            data=pack(json.loads(self.rfile.read(n)))
        except (ValueError,KeyError,TypeError):
            return self.send_error(400)
        self.send(data,'application/zip')

if __name__=='__main__':
    port=int(sys.argv[1]) if len(sys.argv)>1 else 19837
    http=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    address=f'http://127.0.0.1:{port}/'
    print(address,flush=True)
    if len(sys.argv)==1:
        webbrowser.open(address)
    http.serve_forever()
