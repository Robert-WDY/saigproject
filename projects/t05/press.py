"""Local artwork preflight, press PDFs and privacy-preserving image decoding."""
from __future__ import annotations
import io
import math
import re
import threading
import zipfile
import csv
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError
import pypdfium2 as pdfium
import pypdfium2.raw as pdfraw
from pypdf import PdfReader, PdfWriter, Transformation
from pypdf.generic import RectangleObject
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from studio import Reject,print_count,artwork_key,item_rate,print_code,required_ppi

ROOT = Path(__file__).resolve().parent
# Both PDFium and ReportLab's font cache must be serialized in the HTTP process.
PDF_LOCK = threading.RLock()
REG, BOLD = "Studio", "StudioBold"
INK, GRAY, ORANGE = "#202821", "#5b675f", "#cf542d"
PAPER = "#f7f4ec"


@lru_cache(maxsize=1)
def load_fonts():
    for font, weight in ((REG,470),(BOLD,760)):
        pdfmetrics.registerFont(TTFont(font,str(ROOT/"demo"/f"sc{weight}.ttf")))


def page_bytes(buf, dims, **kw):
    load_fonts()
    c = canvas.Canvas(buf, pagesize=dims, pageCompression=1, initialFontName=REG,
                      pdfVersion=(1,6), invariant=1, lang="zh-CN", **kw)
    c.setAuthor("场记 | 活动执行工作台")
    return c


def text(c, s, x, y, size=10, color=INK, font=REG, width=None, align="left"):
    s = str(s)
    if width and s:
        size = min(size, width / max(.01, pdfmetrics.stringWidth(s,font,1)))
    c.setFont(font,size)
    c.setFillColor(HexColor(color))
    getattr(c,{"left":"drawString","right":"drawRightString","center":"drawCentredString"}[align])(x,y,s)


def rect(c, x,y,w,h,fill):
    c.setFillColor(HexColor(fill))
    c.rect(x,y,w,h,fill=1,stroke=0)


def background(c, raw, x,y,w,h):
    c.drawImage(ImageReader(io.BytesIO(raw)), x,y,w,h, preserveAspectRatio=True,
                anchor="c", mask="auto")


def get_image(raw, pixel_limit=48_000_000):
    if len(raw) > 24576000:
        raise Reject("图片不能超过 24 MB")
    try:
        im = Image.open(io.BytesIO(raw),formats=["JPEG","PNG","WEBP"])
        if im.width*im.height > pixel_limit or min(im.size) < 24 or getattr(im,"n_frames",1)>1:
            raise Reject("图片尺寸不支持，请选用 24 像素以上、4800 万像素以内的静态图")
        im.load()
        return ImageOps.exif_transpose(im)
    except (UnidentifiedImageError,OSError,Image.DecompressionBombError,OverflowError, SyntaxError) as exc:
        raise Reject("图片无法读取，请选用完整的 JPG、PNG 或 WebP 图片") from exc


def flat(im):
    if "A" in im.getbands() or "transparency" in im.info:
        rgba=im.convert("RGBA")
        back=Image.new("RGB", im.size, "white")
        back.paste(rgba,mask=rgba.getchannel("A"))
        return back
    return im.convert("RGB")


def image_bytes(im, fmt="JPEG", quality=91):
    b=io.BytesIO()
    im.save(b,format=fmt,quality=quality,optimize=False)
    return b.getvalue()


def clean_image(raw, longest=2000, fmt="JPEG"):
    im=flat(get_image(raw))
    im.thumbnail((longest,longest),Image.Resampling.LANCZOS)
    return image_bytes(im,fmt), im.size


def press_assets(job):
    for p in job["points"]+job.get("batches",[]):
        if print_count(job,p):
            yield print_code(p), p


def shade(hex_color):
    r,g,b=bytes.fromhex(hex_color[1:])
    return "#15271f" if r*.299+g*.587+b*.114>155 else "#fff8e5"


def design(c, job, point, x,y,w,h,bleed):
    a, i = point["art"],job["info"]
    c.saveState()
    c.translate(x,y)
    color = i["color"]
    fg = shade(color)
    accent = "#f6ba70" if fg.startswith("#ff") else "#b34124"
    rect(c,-bleed,-bleed,w+2*bleed,h+2*bleed,color)
    # Continuous linework goes through the bleed on each edge.
    c.setLineWidth(max(0.5, min(w,h)*.0021))
    for n in range(12):
        c.setStrokeColor(HexColor(accent if n%3 else fg))
        t=n*.009
        path=c.beginPath()
        path.moveTo(-bleed,h*(.10+t))
        path.curveTo(.22*w,h*(.28+t),.34*w,h*(.02+t*1.3),.54*w,h*(.13+t))
        path.curveTo(.81*w,h*(.30+t*.7),.75*w,h*(.09+t),w+bleed,h*(.23+t))
        c.drawPath(path)
    c.setFillColor(HexColor(accent))
    circle=min(w*.09,h*.095)
    c.circle(w*.82,h*.785,circle,stroke=0,fill=1)
    if point["kind"]=="wall":
        text(c, a["text"], .072*w,.55*h, h*.166,fg,BOLD,.615*w)
        text(c, "沿 江  ·  W U H A N" if i["title"] in ("沿江手作市集","江城创意发布日") else "E V E N T   /   "+point["id"],.078*w,.445*h,h*.035,fg,REG,.6*w)
    else:
        text(c, i["title"],w*.08,h*.78,min(w*.055,h*.069),fg,BOLD,w*.604)
        text(c, a["text"],w*.075,h*(.57 if a["arrow"] else .45),min(h*.185,w*.145),fg,BOLD,w*.85)
        if a["arrow"]:
            c.saveState()
            c.translate(.5*w,.418*h)
            c.rotate({"up":0,"right":-90,"left":90,"down":180}[a["arrow"]])
            r=min(w*.22,h*.087)
            c.setStrokeColor(HexColor(fg))
            c.setLineWidth(r*.155)
            c.setLineJoin(1)
            c.setLineCap(1)
            c.line(0,-r,0,r)
            c.line(0,r,-r*.88,0)
            c.line(0,r,r*.88,0)
            c.restoreState()
        else:
            text(c,"Nº  "+point["id"],.08*w,.341*h,min(w*.052,h*.049),fg,BOLD,.74*w)
    c.restoreState()


def _fit(sw, sh, a):
    if not (0<sw<1e7 and 0<sh<1e7):
        raise Reject("稿件页面尺寸无效")
    aspect = sw/sh
    bleed_ratio = (a["w"]+2*a["b"])/(a["h"]+2*a["b"])
    trim_ratio = a["w"]/a["h"]
    if abs(aspect/bleed_ratio-1) <= .0015:
        return False
    if abs(aspect/trim_ratio-1) <= .0015:
        return True
    if not a["b"]:raise Reject(f"长宽比例不符，净面需要 {a['w']} × {a['h']} mm")
    raise Reject(f"长宽比例不符，需要 {a['w']} × {a['h']} mm 或每边带 {a['b']} mm 出血")


def pdf_check(raw,a):
    if len(raw)>24576000:
        raise Reject("单份稿件不能超过 24 MB")
    if b"%%EOF" not in raw[-4096:]:
        raise Reject("请上传内容完整的单页稿件")
    reader=PdfReader(io.BytesIO(raw))
    if reader.is_encrypted or len(reader.pages)!=1:
        raise Reject("请提供未加密的单页矢量稿")
    page=reader.pages[0]
    if page.get("/Annots") or page.get("/AA") or reader.root_object.get("/OpenAction") or reader.root_object.get("/AcroForm"):
        raise Reject("请去掉交互、表单或注释后再导出")
    if int(page.get("/Rotate",0))%360 or page.user_unit != 1:
        raise Reject("请展平旋转并使用常规 PDF 页面单位")
    crop=_fit(float(page.cropbox.width),float(page.cropbox.height),a)
    scale=max((a["w"]+2*a["b"])*mm/float(page.cropbox.width),(a["h"]+2*a["b"])*mm/float(page.cropbox.height))
    image_resources=[]
    def resources(res,level):
        if level>12:
            raise Reject("PDF 嵌套过深，请简化文件")
        res=res.get_object()
        if "/Pattern" in res:
            raise Reject("稿件含图案填充，无法逐一核实分辨率，请将图案展开后再导出")
        for item in res.get("/Font",{}).get_object().values() if "/Font" in res else []:
            font=item.get_object()
            if font.get("/Subtype")=="/Type3":
                continue
            if "/DescendantFonts" in font:
                font=font["/DescendantFonts"][0].get_object()
            desc=font.get("/FontDescriptor")
            if not desc or not any(k in desc.get_object() for k in ("/FontFile","/FontFile2","/FontFile3")):
                # Some generators advertise an unused Helvetica resource. Reject only if it is selected.
                if str(font.get("/BaseFont","")) not in ("/Helvetica","/Times-Roman","/Courier"):
                    raise Reject("请将字体嵌入或转曲后再提交")
        if "/XObject" in res:
            for v in res["/XObject"].values():
                obj=v.get_object()
                if obj.get("/Subtype")=="/Image":
                    dims=(int(obj["/Width"]),int(obj["/Height"]))
                    if min(dims)<1 or dims[0]*dims[1]>48_000_000:
                        raise Reject("PDF 中单张位图请控制在 4800 万像素以内")
                    if obj.get("/SMask") or obj.get("/Mask") or obj.get("/ImageMask"):
                        raise Reject("PDF 含透明蒙版，请合并透明图层后再提交")
                    image_resources.append(dims)
                if "/Resources" in obj:
                    resources(obj["/Resources"],level+1)
    if "/Resources" in page:
        resources(page["/Resources"],0)
    quality=[]
    with pdfium.PdfDocument(raw) as doc:
        if len(doc)!=1:
            raise Reject("请上传未加密的单页 PDF")
        pg=doc[0]
        if pg.get_rotation():
            raise Reject("请将 PDF 旋转应用到页面后再导出")
        # Measure live text after the exact centring and enlargement used in get_press.
        # PDFium character boxes are in the original page coordinate system.
        bounds=page.cropbox
        cx,cy=float(bounds.left+bounds.right)/2,float(bounds.bottom+bounds.top)/2
        mx,my=a["w"]/2,a["h"]/2
        from contextlib import closing
        edge=""
        with closing(pg.get_textpage()) as chars:
            count=chars.count_chars()
            if count>50000:
                raise Reject("单页文字过多，请分稿后逐页核对")
            for n in range(count):
                if not chars.get_text_range(n,1).strip():continue
                x0,y0,x1,y1=chars.get_charbox(n)
                if x1<=x0 or y1<=y0:continue
                gap=min(mx+(x0-cx)*scale/mm,mx-(x1-cx)*scale/mm,my+(y0-cy)*scale/mm,my-(y1-cy)*scale/mm)
                if gap<2.999:
                    edge=f"可读取文字距裁切线仅 {gap:.1f} mm（负数表示越界）。请至少内移到 3 mm 安全区，打扣另核白边"
                    break
        for obj in pg.get_objects(filter=[pdfraw.FPDF_PAGEOBJ_IMAGE,pdfraw.FPDF_PAGEOBJ_TEXT]):
            if obj.type==pdfraw.FPDF_PAGEOBJ_TEXT:
                font=pdfraw.FPDFTextObj_GetFont(obj)
                if not font or pdfraw.FPDFFont_GetIsEmbedded(font)!=1:
                    raise Reject("画面使用了未嵌入的字体，请嵌入字体或转曲后导出。"+edge)
                continue
            w,h=obj.get_px_size()
            if min(w,h)<1 or w*h>48_000_000:
                raise Reject("PDF 中单张位图请控制在 4800 万像素以内")
            # Include every enclosing form matrix and the final fit-to-bleed
            # scale. The longest stretch of a pixel accounts for shear as well.
            m=obj.get_matrix()
            parent=obj.container
            while parent is not None:
                m=m.multiply(parent.get_matrix())
                parent=parent.container
            x1,y1,x2,y2=m.a/w,m.b/w,m.c/h,m.d/h
            s1=x1*x1+y1*y1
            s2=x2*x2+y2*y2
            s12=x1*x2+y1*y2
            extent=math.sqrt((s1+s2+math.hypot(s1-s2,2*s12))/2)
            if not math.isfinite(extent) or extent<=0:
                raise Reject("无法读取 PDF 中位图的实际尺寸")
            quality.append(72/(extent*scale))
        if image_resources and not quality:
            raise Reject("无法核实 PDF 内位图分辨率，请简化源稿")
        minimum=required_ppi(a)
        if quality and min(quality)<minimum-.001:
            raise Reject(f"PDF 中位图有效分辨率最低 {min(quality):.1f} ppi，低于 {minimum} ppi，请更换高分辨率原图")
        if edge:raise Reject(edge)
        pix=pg.render(scale=320/max(pg.get_size())).to_pil().convert("RGB")
        if max(hi-lo for lo,hi in pix.getextrema())<3:
            raise Reject("PDF 未检测到有效画面，请核对源稿")
    return ("矢量 PDF" if not quality else f"PDF 最低 {min(quality):.1f} ppi"),crop


def validate_source(a, raw):
    minimum=required_ppi(a)
    if not a.get("source"):
        return "矢量 · 联动排版",False
    if not raw:
        raise Reject("缺少设计源文件，请重新上传")
    if raw.startswith(b"%PDF-"):
        with PDF_LOCK:
            try:
                label,crop=pdf_check(raw,a)
            except Reject:
                raise
            except Exception as exc:
                raise Reject("PDF 无法解析，请提供未加密的单页稿件") from exc
    else:
        im=get_image(raw)
        errors=[]
        if im.mode not in ("RGB","L") or "transparency" in im.info:
            errors.append("请先合并透明图层，并转为 RGB 或灰度图")
        try:crop=_fit(im.width,im.height,a)
        except Reject as err:errors.append(str(err))
        ppi=min(im.width/(a["w"]+2*a["b"]),im.height/(a["h"]+2*a["b"]))*25.4
        if ppi<minimum:
            px=[math.ceil((a[key]+2*a["b"])*minimum/25.4) for key in ("w","h")]
            prompt=f"含出血稿请至少提供 {px[0]} × {px[1]} 像素或改用矢量稿" if a["b"] else "这是净面预检。请优先提供矢量稿，大幅分片与输出精度按印厂书面要求复核"
            errors.append(f"有效分辨率 {ppi:.1f} ppi，低于当前 {minimum} ppi 门槛。"+prompt)
        if errors:raise Reject("。".join(errors))
        if max(hi-lo for lo,hi in im.convert("RGB").getextrema())<3:
            raise Reject("源图未检测到有效画面，请核对文件")
        label=f"{ppi:.1f} ppi"
    return label+(" · 居中扩边" if crop else " · 含出血")+(" · 约定 150 ppi" if minimum==150 else ""),crop


def get_press(job, p, raw=None, stamp="校样"):
    with PDF_LOCK:
        a = p["art"]
        quality,crop = validate_source(a,raw)
        code = print_code(p)
        w,h,b,margin = a["w"]*mm,a["h"]*mm,a["b"]*mm,14*mm
        origin=margin+b
        W,H=w+2*origin,h+2*origin
        trim=(origin,origin,W-origin,H-origin)
        bleed=(margin,margin,W-margin,H-margin)
        bw,bh=w+2*b,h+2*b
        dest=io.BytesIO()
        c=page_bytes(dest,(W,H),trimBox=trim,bleedBox=bleed)
        c.setTitle(f"{code}  |  {job['info']['title']}  |  {stamp}")
        source_page=None
        if not a.get("source"):
            design(c, job,p,origin,origin,w,h,b)
        elif raw.startswith(b"%PDF-"):
            source_page=PdfReader(io.BytesIO(raw)).pages[0]
        else:
            im=get_image(raw)
            sc=max(bw/im.width,bh/im.height)
            c.saveState()
            clip=c.beginPath()
            clip.rect(margin,margin,bw,bh)
            c.clipPath(clip,stroke=0)
            c.drawImage(ImageReader(im),(W-im.width*sc)/2,(H-im.height*sc)/2,im.width*sc,im.height*sc)
            c.restoreState()
        c.setStrokeColorRGB(0,0,0)
        c.setLineWidth(.32)
        for x,sx in ((origin,-1),(W-origin,1)):
            for y,sy in ((origin,-1),(H-origin,1)):
                c.line(x+sx*(b+mm),y,x+sx*(b+5*mm),y)
                c.line(x,y+sy*(b+mm),x,y+sy*(b+5*mm))
        label=f"{code}    {a['w']} × {a['h']} mm    出血 +{a['b']} mm    {stamp}"
        text(c,label,6*mm,H-6*mm,10,INK,BOLD,W-12*mm)
        material=item_rate(job,p,True)["material"]
        text(c,f"材质  {material}    /    {quality}    /    1:1",6*mm,4*mm,9,INK,REG,W-12*mm)
        c.showPage()
        c.save()
        result=dest.getvalue()
        if source_page is not None:
            writer=PdfWriter()
            pg=writer.add_page(PdfReader(io.BytesIO(result)).pages[0])
            box=source_page.cropbox
            cx,cy=float(box.left+box.right)/2,float(box.bottom+box.top)/2
            scale=max(bw/float(box.width),bh/float(box.height))
            source_page.cropbox=RectangleObject([cx-bw/(2*scale),cy-bh/(2*scale),cx+bw/(2*scale),cy+bh/(2*scale)])
            tf=Transformation().translate(-cx,-cy).scale(scale).translate(W/2,H/2)
            pg.merge_transformed_page(source_page,tf)
            out=io.BytesIO()
            writer.write(out)
            result=out.getvalue()
        with pdfium.PdfDocument(result) as proof:
            if len(proof)!=1:
                raise Reject("出稿页数异常")
            page=proof[0]
            for actual,expected in ((page.get_trimbox(),trim),(page.get_bleedbox(),bleed)):
                if not actual or max(abs(x-y) for x,y in zip(actual,expected))>.1:
                    raise Reject(code+" 输出尺寸校验失败")
        return result,quality


def render_pdf(raw,side=760,trim=False):
    with PDF_LOCK, pdfium.PdfDocument(raw) as doc:
        pg=doc[0]
        w,h=pg.get_size()
        scale=side/max(w,h)
        im=pg.render(scale=scale).to_pil().convert("RGB")
        if trim:
            x,y,r,t=pg.get_trimbox()
            im=im.crop((round(x*scale),round((h-t)*scale),round(r*scale),round((h-y)*scale)))
        return im


def safe_cell(v):
    if isinstance(v,str) and (v.lstrip().startswith(("=","+","-","@","＝","＋","－","＠")) or v.startswith(("\n","\r","\t"))):
        return "'"+v
    return v


def csvfile(head, rows):
    f=io.StringIO(newline="")
    writer=csv.writer(f)
    writer.writerow(head)
    writer.writerows([safe_cell(v) for v in row] for row in rows)
    return f.getvalue().encode("utf-8-sig")


def size_table(job):
    return csvfile(["编号","设计稿","宽mm","高mm","出血mm","材质","点位","份数"],
            ([code,p["art"]["file"] or code+".pdf",p["art"]["w"],p["art"]["h"],p["art"]["b"],
              item_rate(job,p,True)["material"],p.get("target",p["id"]),print_count(job,p)]
             for code,p in press_assets(job)))


def print_changes(old,job,stamp):
    """Reconcile an earlier order. Always distinguish total run from new copies."""
    prior=dict(press_assets(old)) if old else {}
    current=dict(press_assets(job))
    rows=[]
    for code in dict.fromkeys([*prior,*current]):
        a=prior.get(code)
        b=current.get(code)
        p=b or a
        prev=print_count(old,a) if a else 0
        total=print_count(job,b) if b else 0
        if not b:
            label,qty="停用旧稿，停止未印部分",0
        elif not a:
            label,qty="新增",total
        elif artwork_key(old,a)!=artwork_key(job,b):
            label,qty="换稿，停用旧版并核实已印数",total
        elif prev<total:
            label,qty="画面不变，仅增份数",total-prev
        elif prev>total:
            label,qty="画面不变，调减份数",0
        else:
            continue
        item=p["art"]
        rows.append([stamp,code,label,prev,total,qty,code+".pdf" if qty else "",
                     f"{item['w']} × {item['h']}",item_rate(job if b else old,p,True)["material"]])
    return rows


def print_changes_csv(old,job,stamp):
    return csvfile(["新版本","编号","变更动作","上一版总份数","本版总份数","上版已全部制作时待印份数",
                    "对应文件","成品mm","材质"],print_changes(old,job,stamp))


def factory_pack(job, fetch, stamp, only=None, old=None):
    out=io.BytesIO()
    data=[]
    delta=only is not None and old is not None
    extra={r[1]:r[5] for r in print_changes(old,job,stamp)} if delta else {}
    with zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        for code,p in press_assets(job):
            if only is not None and code not in only:
                continue
            a=p["art"]
            result,quality=get_press(job,p,fetch(a["source"]) if a["source"] else None,stamp)
            z.writestr(code+".pdf",result)
            data.append([code,code+".pdf",a["w"],a["h"],a["b"],item_rate(job,p,True)["material"],
                         p.get("target",p["id"]),extra[code] if delta else print_count(job,p),quality,stamp])
            if len(out.getbuffer())>300_000_000:
                raise Reject("整包超过 300 MB，请逐件下载")
        if not data and not (delta and extra):
            raise Reject("本次没有可下载的印刷稿")
        if old:
            z.writestr("改版通知.csv",print_changes_csv(old,job,stamp))
        instruction=("增改包，份数假定上一版已全数完工。先核实已印数、停印及减量，再安排补印。"
                     if delta else "全套，清单为当前版全部需求。若已下单，请先查已印数，勿重复制作。")
        z.writestr("生产清单.csv",csvfile(["编号","文件","宽mm","高mm","出血mm","材质","位置","待印份数" if delta else "份数","画质","版本"],data))
        z.writestr("给印厂.txt",(f"{job['info']['title']}  /  {stamp}\r\n{instruction}\r\n请按生产清单核对 {len(data)} 款及份数。"
                         "\r\n成品看 TrimBox，按 1:1 输出。BleedBox 外是工单和 8 条裁线，请勿按整页缩放。"
                         "\r\nRGB 样稿，开印前请确认工艺、颜色、拼接和四边文字。扩边稿需特别复核边缘。"
                         "\r\n文件仅供项目内部核对，未经授权请勿转发或送印。").encode("utf-8-sig"))
    return out.getvalue()
