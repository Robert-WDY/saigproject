from build import *
from check import verify
from html import escape
from base64 import b64encode
import webbrowser
PRODS=[('明信片','PC',148,100,3,'300g 白卡正面'),('帆布袋','BG',240,260,5,'本色棉帆布热转印区域'),('冰箱贴','MG',65,65,3,'方形软磁覆膜')]
PALETTES=[
('拱窗留光','F9E9CC','983628','123E46','EF9F3A'),
('梧桐信笺','163D34','D7DF99','F7E6D2','EF8052'),
('江上晚风','122F4A','87C6C2','FDE6B8','F16947')]
def rgb(s):return tuple(v/255 for v in bytes.fromhex(s))
def page(theme,k,width,height,bleed,filename):
    title,*colors=PALETTES[k];bg,fg,ink,gold=map(rgb,colors)
    W,H=(width+2*bleed)*MM,(height+2*bleed)*MM
    S=min(width,height)*MM
    doc=pdf.open();p=doc.new_page(width=W,height=H)
    p.insert_font(fontname='caption',fontbuffer=pdf.Font('cjk').buffer)
    p.insert_font(fontname='latin',fontbuffer=pdf.Font('hebo').buffer)
    seed=int(hashlib.sha256(theme.encode()).hexdigest()[:8],16)
    if re.search(r'巴公|红砖|砖墙|老宅|公寓',theme):
        bg,fg,ink,gold=map(rgb,[('FCEACF','A93222','492B28','E7A12D'),('733526','F2B686','F7E6D2','84C4A6'),('352D37','FFC09F','FFF1C8','DC5737')][k])
    elif re.search(r'江滩|港|码头|轮渡|渡口',theme):
        bg,fg,ink,gold=map(rgb,[('E3F0F0','1E7D90','173154','E3553C'),('12344D','83C8CB','FFEBC4','E38554'),('173A5D','85D7D0','FDFAED','F39551')][k])
    p.draw_rect(p.rect,color=None,fill=bg)
    # Exactly one motif scale for each application preserves proportions.
    X=W/2;Y=H/2-S*.028;R=S*.349
    def at(x,y):return (X+R*x,Y+R*y)
    def rect(x,y,w,h,c):p.draw_rect(pdf.Rect(at(x,y),at(x+w,y+h)),color=None,fill=c)
    def dot(x,y,r,c):p.draw_circle(at(x,y),r*R,color=None,fill=c)
    def line(pts,c,w=.015):p.draw_polyline([at(x,y) for x,y in pts],color=c,width=R*w,lineJoin=1,lineCap=1)
    def shape(pts,c):p.draw_polyline([at(x,y) for x,y in pts],color=None,closePath=True,fill=c)
    def arc(x,y,r,a=math.pi,b=2*math.pi):return [(x+r*math.cos(a+(b-a)*j/60),y+r*math.sin(a+(b-a)*j/60)) for j in range(61)]
    def label(x,y,text,size,c,f='caption',align=0):
        face=pdf.Font('cjk' if f=='caption' else 'hebo')
        span=face.text_length(text,fontsize=size)
        p.insert_text((x-align*span,y),text,fontname=f,fontsize=size,color=c)
    if k==0:
        for j in range(3):
            x=(j-1)*.72;r=.305;cy=-.225 if j!=1 else -.51;y=.78
            shape(arc(x,cy,r)+[(x+r,y),(x-r,y)],ink)
            for a in range(11):
                ang=math.pi+a*math.pi/11
                shape(arc(x,cy,r+.04,ang+.02,ang+.261)+arc(x,cy,r+.135,ang+.261,ang+.02),fg)
            for a in range(9):
                for dx in [-1,1]:
                    yy=cy+(y-cy)*a/9
                    rect(x+dx*(r+.065)-.037,yy,.074,(y-cy)/9-.018,fg)
            dot(x,cy+.042,.135 if j==1 else .085,gold)
            for a in range(7):
                yy=.365+a*.055
                line([(x-.29,yy),(x+.29,yy)],bg,.011)
            for a in [-1,0,1]:line([(x,cy+.17),(x+.20*a,cy-.205)],bg,.015)
            line([(x-.305,cy+.17),(x+.305,cy+.17)],bg,.024)
            line([(x,cy+.18),(x,y)],bg,.015)
        rect(-1.14,.805,2.28,.05,fg)
        for a in range(4+seed%4):
            x=(a-(3+seed%4)/2)*.09
            dot(x,.94,.013,gold)
    if k==1:
        for j in range(12):
            theta=j*math.pi/6+seed%8*.04
            scale=.83+.17*math.cos(j*math.pi/2)
            def leaf(x,y):return ((x*math.cos(theta)-y*math.sin(theta))*scale,(x*math.sin(theta)+y*math.cos(theta))*scale)
            line([leaf(.10,0),leaf(.64,0)],ink,.012)
            shape([leaf(x,y) for x,y in [(.37,0),(.49,.10),(.52,.19),(.65,.115),(.70,.163),(.8,.066),(.98,0),(.8,-.066),(.70,-.163),(.65,-.115),(.52,-.19),(.49,-.10)]],fg if j%3 else gold)
            line([leaf(.38,0),leaf(.82,0)],bg,.012)
            for sign in (-1,1):
                line([leaf(.53,0),leaf(.56,.11*sign)],bg,.011)
            dot(*leaf(.91,.221),.025,ink)
        dot(0,0,.157,ink);dot(0,0,.113,gold)
        line(arc(0,0,1.057,0,math.tau),fg,.009)
    if k==2:
        sunx=.36-(seed%5)*.13
        dot(sunx,-.42,.475,gold)
        for j in range(14):
            yy=.16+j*.058
            line([(x/50,yy+.02*math.sin(x*.19+j*.8)) for x in range(-55,56)],fg if j%3 else ink,.014 if j%3 else .021)
            xx=sunx+.076*math.sin(j)
            line([(xx-.19+j*.011,yy),(xx+.19-j*.011,yy)],gold,.018)
        shape([(-.95,-.05),(.68,-.05),(.45,.115),(-.74,.115)],ink)
        rect(-.44,-.248,.69,.20,fg)
        for n in range(5):rect(-.384+n*.12,-.21,.073,.104,bg)
        line([(-.48,-.26),(.29,-.26)],ink,.04)
        for n in range(3):
            x=.516+n*.17;y=-.72+n*.08
            line([(x-.097,y-.035),(x,y),(x+.065,y-.07)],ink,.022)
    side=(width/2-.43*min(width,height))*MM+bleed*MM
    top=bleed*MM+.105*S
    label(side,top,'HANKOU   /   0'+str(k+1),.032*S,ink,'latin')
    label(W-side,top,'AI 生成',.038*S,ink,align=1)
    label(W/2,H-bleed*MM-.082*S,theme+'  ·  '+title,min(.055*S,.84*S/(len(theme)+8)),ink,align=.5)
    doc.subset_fonts();doc.save(filename,garbage=4,deflate=True);doc.close()
def make(theme,root=ROOT):
    theme=theme.strip()
    if not re.fullmatch(r'[一-鿿A-Za-z0-9 ·]{1,12}',theme):raise ValueError('请输入 1 至 12 个中文、英文字母或数字')
    (root/'稿件').mkdir(exist_ok=True);(root/'图案').mkdir(exist_ok=True)
    with (root/'尺寸表.csv').open('w',encoding='utf-8-sig',newline='') as stream,(root/'素材来源.csv').open('w',encoding='utf-8-sig',newline='') as ledger:
        tab=csv.writer(stream);tab.writerow(HEADER)
        src=csv.writer(ledger);src.writerow(['主题','方案','项目','文件','作者及方法','来源','标识','使用说明'])
        for k,(title,*_) in enumerate(PALETTES):
            original='图案/'+title+'.pdf';page(theme,k,160,160,0,root/original)
            for name,code,w,h,b,mat in [('图案','ART',0,0,0,'')]+PRODS:
                num=f'HK-{k+1}-{code}';path='稿件/'+num+'.pdf' if w else original
                if w:
                    page(theme,k,w,h,b,root/path)
                    tab.writerow([num,num+'.pdf',w,h,b,mat])
                src.writerow([theme,title,name,path,'Codex 按本单编程绘制','main.py / page() 原创矢量图形，无外部图像','图内 AI 生成','抽象意象，不作史实复原。排字采用 PyMuPDF 内置字体子集。'])
    rows=build(root);checks=verify(root,True)
    make_site(root,theme,rows,checks)
def datauri(p):
    with pdf.open(p) as f:
        pg=f[0];scale=750/max(pg.rect.width,pg.rect.height)
        return 'data:image/png;base64,'+b64encode(pg.get_pixmap(matrix=pdf.Matrix(scale,scale),clip=pg.trimbox).tobytes('png')).decode()
def make_site(root,theme,rows,checks):
    index='';pages='';report=''
    for k,(title,*_) in enumerate(PALETTES):
        img=datauri(root/'图案'/(title+'.pdf'))
        index+=f'<button class="card"><img src="{img}"><h2>0{k+1}　{title}</h2></button>'
        items=''
        for j,(product,code,w,h,b,mat) in enumerate(PRODS):
            name=rows[k*3+j][0];img=datauri(root/'成品'/(name+'.pdf'))
            items+=f'<a href="成品/{name}.pdf"><div class="scene"><div class="mock p{j}"><img src="{img}"></div></div><h3>{product}　↗</h3>{w} × {h} mm　·　出血 {b} mm</a>'
            report+=f'<tr><td>{name}</td><td>{title}</td><td>{product}</td><td>{w} × {h}</td><td>{b}</td><td>{mat}</td><td><a href="成品/{name}.pdf">查看印刷稿 ↗</a></td></tr>'
        pages+=f'<section><h1>0{k+1}　{title}　<a href="图案/{title}.pdf">查看图案 ↗</a></h1><p>AI 生成 · 套用效果示意，点击产品查看带出血、裁切线与材质的文件。帆布袋尺寸指印花区。</p><div class="grid">{items}</div></section>'
    html="""<!doctype html><html lang="zh"><meta charset="utf-8"><title>沿街散步 · 汉口</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#fbf7ee;color:#263e36;font:16px/1.6 'Microsoft YaHei'}header,main{padding:20px 5%}header{display:flex;align-items:center;border-bottom:1px solid #b0b8ad}header b{font-size:25px;margin-right:auto}
button{background:none;border:0;font:inherit;color:inherit;cursor:pointer}nav button{padding:9px 20px}.on{background:#173c31;color:white;border-radius:30px}h1,h2{font-family:SimSun;font-size:42px;margin:28px 0 8px}h2{font-size:25px}p{color:#566858;margin:0 0 34px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:28px}.card{padding:0;text-align:left}.card img{width:100%;box-shadow:0 9px 16px #302b1a16}a{text-decoration:none;color:#99432a}h1 a{font:16px 'Microsoft YaHei'}section{display:none}.show{display:block}.scene{display:grid;place-items:center;background:#e4dfd4;height:450px;overflow:hidden}.mock{box-shadow:5px 10px 14px #3a301a35}.mock img{width:100%;display:block}.p0{width:85%;transform:rotate(-7deg)}.p1{position:relative;width:67%;margin-top:66px;background:#f4ead0;padding:9% 7% 11%;border:5px double #cabea53d;box-shadow:inset -18px 0 32px #af9a7b48,6px 10px 17px #58452333}.p1:before{content:'';position:absolute;width:48%;height:31%;left:20%;top:-35%;border:15px solid #eaddbf;border-radius:70px 70px 0 0;border-bottom:0;box-shadow:3px -4px 6px #58452320}.p2{width:55%;transform:rotate(9deg);border-radius:4%;overflow:hidden;box-shadow:1px 5px #473f38,8px 12px 18px #3a301a45}h3{margin:21px 0 4px;font-size:21px}table{border-collapse:collapse;width:100%;text-align:left}td,th{padding:14px 10px;border-bottom:1px solid #d9d5c8}th{background:#eadfcb}footer{padding:36px 5%;font-size:14px}
@media(max-width:750px){header{display:block}nav{display:flex;flex-wrap:wrap;margin-top:10px}nav button{font-size:14px;padding:6px 9px}.grid{grid-template-columns:1fr}h1{font-size:28px}.scene{height:390px}.p1{max-width:240px}section{overflow-x:auto}table{min-width:720px}}
</style><header><b>沿街散步　/　HANKOU</b><nav><button>图案</button><button>拱窗</button><button>梧桐</button><button>江风</button><button>印刷清单</button></nav></header><main>"""
    html+=f'<section><h1>{escape(theme)}　·　老街三帖</h1><p>AI 生成　/　从窗格、树影和江上的渡船里，挑一份可以带走的汉口记忆。点选图案查看产品。</p><div class="grid">{index}</div></section>'+pages
    html+=f'<section><h1>九份印刷稿</h1><p>AI 生成 · 单位为毫米，四边等量出血。<a href="素材来源.csv">素材来源 ↗</a>　<a href="预检.json">实测记录 ↗</a></p><table><tr><th>编号</th><th>系列</th><th>产品</th><th>成品区</th><th>每边出血</th><th>材质</th><th>文件</th></tr>{report}</table></section>'
    html+="""</main><footer>AI 生成　/　原创图形为街区意象，不作历史建筑复原。　<a href="说明.html">使用说明 ↗</a></footer><script>
function go(i){document.querySelectorAll("section").forEach((s,j)=>s.classList.toggle("show",j===i));document.querySelectorAll("nav button").forEach((s,j)=>s.classList.toggle("on",j===i))}
document.querySelectorAll(".card").forEach((s,j)=>s.onclick=()=>go(j+1));document.querySelectorAll("nav button").forEach((s,j)=>s.onclick=()=>go(j));go(0)</script></html>"""
    (root/'index.html').write_text(html,'utf8')
if __name__=='__main__':
    theme=sys.argv[1] if len(sys.argv)>1 else input('输入主题，回车使用黎黄陂路：') or '黎黄陂路'
    make(theme)
    if '--no-browser' not in sys.argv:webbrowser.open((ROOT/'index.html').as_uri())
