from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf,subprocess
root=Path(__file__).resolve().parent
out=root/'交付'
temp=root/'tmp/pdfs'
temp.mkdir(parents=True,exist_ok=True)
def render(p,src,name,count):
    p.goto(src.resolve().as_uri())
    p.evaluate("""()=>document.querySelectorAll('a').forEach(a=>{if(a.protocol==='file:')a.href='https://projects.wuduoyi.cn/saig31/'+a.getAttribute('href')})""")
    p.emulate_media(media='print')
    print(src,p.evaluate("Array.from(document.querySelectorAll('.sheet')).map(el=>[el.clientHeight,el.scrollHeight,el.lastElementChild.getBoundingClientRect().bottom-el.getBoundingClientRect().top])"))
    file=out/(name+'.pdf')
    p.pdf(path=file,prefer_css_page_size=True,print_background=True)
    with pymupdf.open(file) as doc:
        print(name,len(doc),[len(page.get_links()) for page in doc])
        assert len(doc)==count
        assert all(link.get('uri','').startswith('https://') for page in doc for link in page.get_links())
        assert all(len(page.get_text())>120 for page in doc)
    subprocess.run(['pdftoppm','-scale-to','850','-png',str(file),str(temp/src.stem)],check=True)
    p.emulate_media(media='screen')
if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        p=browser.new_page()
        render(p,root/'www/help.html','问策使用说明',2)
        render(p,root/'www/guide.html','五分钟现场演示',1)
        for width in (320,375,390,768,1440):
            p.set_viewport_size({'width':width,'height':844})
            for url in ['index.html','help.html','guide.html','index.html?sample=2']:
                p.goto((root/'www').as_uri()+'/'+url)
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,url)
        browser.close()
