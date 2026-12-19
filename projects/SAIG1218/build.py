from pathlib import Path
import sys,json,shutil,subprocess,html,zipfile,hashlib
root=Path(__file__).parent
shell='''<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>@TITLE</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f5f0;color:#202e31;font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif;--brand:@COLOR}header{background:var(--brand);color:white;padding:25px 5% 44px;position:relative;overflow:hidden}header:after{content:"";position:absolute;right:5%;top:5%;width:280px;height:280px;border-radius:50%;border:35px double #ffffff20;box-shadow:0 0 0 32px #ffffff11,0 0 0 58px #ffffff11;pointer-events:none}h1{font-size:clamp(28px,4vw,45px);letter-spacing:.04em;margin:10px 0}header b{color:#ffe4a9;letter-spacing:.15em}main,nav,footer{max-width:1140px;margin:auto;padding:0 18px}nav{display:flex;position:relative;margin:-23px auto 22px;gap:6px;flex-wrap:wrap}button,select,input,textarea{font:inherit;color:inherit;background:white;padding:10px 15px;border:1px solid #ced7d3;border-radius:10px;max-width:100%;min-width:0}input,select,textarea{width:100%}textarea{min-height:92px}button{cursor:pointer;margin:3px 2px;font-weight:600}button:hover{border-color:var(--brand)}button.active,.primary{background:#ffda82;color:#272418;border-color:#ffda82}nav button{flex:1;min-width:fit-content;box-shadow:0 3px 9px #0001}button:focus-visible,input:focus-visible{outline:4px solid #459bf0}section{background:white;padding:24px;border-radius:18px;margin-bottom:17px;border:1px solid #e0e5e2;overflow-wrap:anywhere}h2,h3,p{margin:0 0 14px}small,footer{color:#55666a}footer{padding-bottom:35px}.cols,.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr));gap:15px}.stats strong{color:var(--brand);font-size:1.7em;display:block}.line{padding:13px 0;border-bottom:1px solid #e8edeb}.tag,mark{background:#ecf2eb;color:#244b33;padding:4px 9px;border-radius:7px;display:inline-block}label{display:block;margin-bottom:12px}#notice:not(:empty){background:#fff1ce;padding:14px;margin-bottom:15px;border-radius:10px}a{color:var(--brand)}@media(max-width:620px){section{padding:15px}header:after{display:none}nav button{font-size:14px;padding:10px}main,nav{padding:0 10px}}
</style><header><b>@LABEL</b><h1>@TITLE</h1>@SUB</header><nav id="menu"></nav><main><div id="notice" role="status" aria-live="polite"></div><div id="screen"></div></main><footer>@FOOT</footer>
<script>
const $=s=>document.getElementById(s),v=s=>$(s).value.trim(),e=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),say=x=>$('notice').textContent=x,btn=(label,act,c='')=>'<button class="'+c+'" onclick="'+act+'">'+label+'</button>',box=(title,s)=>'<section><h2>'+title+'</h2>'+s+'</section>',line=s=>'<div class="line">'+s+'</div>',field=(label,id,value='',type='text')=>'<label>'+label+'<input type="'+type+'" id="'+id+'" value="'+e(value)+'"></label>',stats=obj=>'<div class="stats">'+Object.entries(obj).map(([l,n])=>'<section><small>'+l+'</small><strong>'+e(n)+'</strong></section>').join('')+'</div>',tabs=@TABS;
let page=1;
function go(i,msg=''){page=i;$('menu').innerHTML=tabs.map((t,k)=>'<button data-view="'+(k+1)+'" class="'+(i===k+1?'active':'')+'" onclick="go('+(k+1)+')">'+t+'</button>').join('');say(msg);$('screen').innerHTML=view(i)}
function save(name,body,type='text/plain'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
@JS
go(1)
</script></html>'''
def build(n):
 d=root/n
 conf=(d/'产品.txt').read_text('utf8').splitlines()
 title,sub,label,color,tabs,foot,*guide=conf
 text=shell
 for k,val in dict(TITLE=title,SUB=sub,LABEL=label,COLOR=color,TABS=json.dumps(tabs.split()),FOOT=foot,JS=(d/'app.js').read_text('utf8')).items():text=text.replace('@'+k,val)
 (d/'index.html').write_text(text,encoding='utf8')
 (d/'一页说明.html').write_text('<!doctype html><meta charset=utf-8><style>body{max-width:720px;margin:40px auto;font:17px/1.8 system-ui;color:#213133}h1,h3{color:'+color+'}@page{size:A4;margin:18mm}</style><h1>'+title+'</h1><p>'+sub+'</p><h3>五分钟演示</h3><p>解压后用 Chrome 或 Edge 打开 index.html。按下列顺序，每步约一分钟。</p><ol>'+''.join('<li>'+x+'</li>' for x in guide)+'</ol><h3>使用边界</h3>'+foot+'<h3>核验</h3>查看实测.json、评测.js 和审计.md。现场换样与导师评分另行确认。',encoding='utf8')
 shutil.copy(root/'verify.py',d/'复测.py')
if __name__=='__main__':
 for n in sys.argv[1:]:build(n)
