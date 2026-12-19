"""Read final output files, independently of the generating PDF library."""
from pathlib import Path
import io,csv,zipfile,sys,json,datetime,hashlib
from decimal import Decimal
import pymupdf as pdf
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/"tools"),str(ROOT),str(ROOT/".deps")]
from build_examples import samples,pdfs,example_files,proposal_files,source_files,exercise_files,sizing,titles
from core_test import pdf_details,table

def proposal(path,pages,patterns,excludes=()):
    with pdf.open(path) as f:
        assert len(f)==pages,(path,len(f))
        text="".join(p.get_text() for p in f)
        compact="".join(text.split())
        for pattern in patterns:
            assert "".join(pattern.split()) in compact,(path,pattern)
        for pattern in excludes:
            assert pattern not in compact,(path,pattern)
        for pg in f:
            assert not any("�" in s for s in pg.get_text().split())
            assert max(box[3] for box in pg.get_text("blocks"))<=pg.rect.height+.2
            assert min(box[0] for box in pg.get_text("blocks"))>=-.2
            pg.get_pixmap(matrix=pdf.Matrix(.85,.85))
    return pages

def verify(save=False):
    checks=[]
    pages=0
    for name in example_files:
        assert (samples/name).stat().st_size>10,name
    dest={"沿江手作市集":(15,32,"6497.38",15,4),"江城创意发布日":(52,57,"7359.80",3,6)}
    for case,(spots,lines,gross,num,expected_pages) in dest.items():
        folder=samples/case
        rows=table((folder/"物料报价.csv").read_bytes())[1:]
        assert len(rows)==lines+2 and rows[-2][0]=="合计"
        assert {r[0] for r in rows}.__len__()==len(rows)
        assert all(Decimal(r[13])+Decimal(r[14])==Decimal(r[15]) for r in rows[:-2])
        for k in (13,14,15):
            assert sum(Decimal(r[k]) for r in rows[:-2])==Decimal(rows[-2][k])
        assert rows[-2][15]==gross
        sites=table((folder/"施工点位.csv").read_bytes())[1:]
        assert len(sites)==spots and all(r[12]=="未打卡" for r in sites)
        assert {r[1] for r in sites}=={r[1] for r in rows[:-2] if r[1]!="全场"}
        pages+=proposal(pdfs/(case+"-客户提案.pdf"),4,(case,"效果示意","平面布置","物料与报价",format(Decimal(gross),",.2f"),rows[-1][1]),("装卸口","现场统筹","物料包原件"))
        pages+=proposal(folder/"进场与验收.pdf",expected_pages,("北侧装卸口","现场统筹","未打卡",f"0 / {spots}"),("含税金额",rows[-1][1]))
        checks.append(dict(name=case,points=spots,lines=lines,total=gross))
    extra=samples/"市集改版"
    assert table((extra/"十四摊报价.csv").read_bytes())[-2][-1]=="6978.62"
    pages+=proposal(pdfs/"沿江手作市集-十四摊调整稿.pdf",4,("B13","B14","6,978.62","14 个摊位","效果示意"))
    pages+=proposal(pdfs/"场记-一页说明.pdf",1,("12 摊","16 摊","14 摊","启动场记","D01"))
    records=[]
    for key,path,count in [("市集",samples/"沿江手作市集/印刷全套.zip",15),
                            ("发布会",samples/"江城创意发布日/印刷全套.zip",3),
                            ("十款换稿",samples/"批量换稿/十款出稿.zip",10),
                            ("增印",extra/"两款增改.zip",2)]:
        with zipfile.ZipFile(path) as z:
            assert z.testzip() is None
            prod=table(z.read("生产清单.csv"))[1:]
            assert len(prod)==count
            assert {r[1] for r in prod}=={p for p in z.namelist() if p.endswith(".pdf")}
            assert all(p in ("生产清单.csv","给印厂.txt","改版通知.csv") or p.endswith(".pdf") for p in z.namelist())
            if key=="增印":
                assert {r[0] for r in prod}=={"B13-P","B14-P"}
                assert all(r[2]=="新增" and r[3:6]==["0","1","1"] for r in table(z.read("改版通知.csv"))[1:])
            else:
                sizes=table((path.parent/("尺寸表.csv" if key=="十款换稿" else "画面尺寸表.csv")).read_bytes())
                assert sizes[1:]==[r[:8] for r in prod]
            for n,row in enumerate(prod):
                code,name,w,h,b,material,point,qty,quality,stamp=row
                assert name==code+".pdf" and point+"-P"==code and qty=="1"
                sizes=dict(w=int(w),h=int(h),b=int(b))
                marker=None
                if key=="十款换稿":
                    assert tuple(sizes.values())==sizing[n]
                    marker=titles[n]
                    src=samples/"批量换稿/设计稿"/name
                    with pdf.open(src) as ref:
                        assert len(ref)==1 and marker in ref[0].get_text()
                        assert abs(ref[0].rect.width*25.4/72-int(w)-2*int(b))<.01
                        assert abs(ref[0].rect.height*25.4/72-int(h)-2*int(b))<.01
                err=pdf_details(z.read(name),code,sizes,material,marker)
                records.append(dict(project=key,file=name,mm=[int(w),int(h)],bleedEach=int(b),cropMarks=8,material=material,maxErrorMm=err))
    with zipfile.ZipFile(ROOT/"demo/演练文件.zip") as z:
        for name in ["演练步骤.txt",*exercise_files]:
            assert z.read("场记演练/"+name)==(samples/name).read_bytes()
        assert len(z.namelist())==1+len(exercise_files)
    result=dict(time=datetime.datetime.now().astimezone().isoformat(),projects=checks,proposal_and_guide_pages=pages,
                inspected_print_pdfs=len(records),crop_marks=len(records)*8,max_box_error_mm=max(r["maxErrorMm"] for r in records),
                scope="使用 PyMuPDF 独立读回最终交付物。尺寸、裁线和文字为电子文件核对，未做印厂打样。",files=records)
    if save:(ROOT/"evidence/成品核验.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),"utf-8")
    print({k:v for k,v in result.items() if k!="files"})
if __name__=="__main__":
    verify("--save" in sys.argv)
