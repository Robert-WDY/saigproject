"""面向公开样本库的只读站点，由站点反代移除 /t01-09/ 前缀。"""
import re
import os
from http.server import ThreadingHTTPServer
from server import Handler, BASE, nonce

def cloud(s):
    s=s.replace("'/img/","'/t01-09/img/").replace("'/thumb/","'/t01-09/thumb/").replace("fetch('/'+path","fetch('/t01-09/'+path")
    s=s.replace('href="/"','href="/t01-09/gallery"').replace('href="/license"','href="/t01-09/license"')
    s=s.replace('综合图库与导入','综合图库').replace('本机离线','公开样图库').replace('离线运行','公开样图库')
    s=s.replace('<option value="live">现场库</option>','').replace("params.get('live')==='1'",'false')
    s=re.sub('<p>现场图片.*?</p>','<p>云端只提供演示样图。请勿输入真实案情或个人信息。图片导入请使用本机版。</p>',s)
    s=s.replace('href="/guide" target="_blank">使用说明 ↗','href="/t01-09/">返回全库 ↗').replace("location.assign('/clues","location.assign('/t01-09/clues")
    s=s.replace('本地语义检索','语义检索').replace('正在本机理解描述并比对图片，首次检索需加载模型…','正在匹配样图…')
    s=s.replace('<button id="live">现场库</button>','').replace('<button id="upload">＋ 导入图片</button>','')
    s=re.sub(r'<dialog id="importer">.*?</dialog>','',s,flags=re.S)
    s=re.sub(r"\$\('importer'\).oncancel=.*?async function download","async function download",s,flags=re.S)
    s=re.sub(r"function changeLibrary.*?\$\('form'\).onsubmit","$('form').onsubmit",s,flags=re.S)
    s=re.sub(r"^.*\$\('live'\).*$","",s,flags=re.M)
    s=s.replace('<button id="demo" class="chosen">合成样图库</button>','<span id="demo">合成样图库</span>')
    return s.replace("fetch('/inventory')","fetch('/t01-09/inventory')").replace('<script>',"<script>\nif(location.hash)history.replaceState(null,'',location.pathname+location.search)\n")


class Gallery(Handler):
    def end_headers(self):
        self.send_header("X-Robots-Tag","noindex, noarchive")
        super().end_headers()

    def do_GET(self):
        if not self.allowed():
            return self.reply({},status=403)
        path=self.path.split('?')[0]
        if path in ('/','/gallery','/clues'):
            template='index.html' if path=='/gallery' else 'clues.html'
            body=cloud((BASE/template).read_text('utf8')).replace('__TOKEN__',nonce)
            return self.reply(body.replace('/t01-09/',os.environ.get('SITE_PREFIX','')+'/t01-09/').encode(),'text/html; charset=utf-8')
        if path not in ('/inventory','/license') and not path.startswith(('/thumb/','/img/')):
            return self.reply({},status=404)
        return super().do_GET()
    do_HEAD=do_GET

    def do_POST(self):
        if self.path not in ('/search','/clues','/export','/browse','/trajectory'):
            return self.reply({},status=403)
        size=self.headers.get('Content-Length','')
        if not size.isdigit() or len(size)>6 or not 1<=int(size)<=32768:
            return self.reply({},status=413)
        super().do_POST()

ThreadingHTTPServer(('127.0.0.1',19839),Gallery).serve_forever()
