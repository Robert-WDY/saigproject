"""Build a portable Windows package using a positive list. Never enumerate state/ or any client folder."""
import io, hashlib, os, sys, re, zipfile, json, platform, tempfile
import shutil
from pathlib import Path, PurePosixPath
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/"tools"),str(ROOT),str(ROOT/".deps")]
from build_examples import example_files,proposal_files
TOP="场记 T05"
DEST=ROOT.parent/"SAIG-T05-场记-活动执行工作台.zip"
BASE=Path(sys.base_prefix)
DEPS=ROOT/".deps"
NATIVE=("python.exe","python3.dll","python314.dll","vcruntime140.dll","vcruntime140_1.dll","LICENSE.txt")
STDLIB_SKIP={"site-packages","__pycache__","test","tests","idlelib","turtledemo","tkinter","ensurepip",
              "venv","turtle.py","sitecustomize.py","usercustomize.py","__phello__"}
FOLDERS=("PIL","pypdf","pypdfium2","pypdfium2_raw","pypdfium2_cfg","qrcode","charset_normalizer","colorama","reportlab")
VERSIONED=("pillow-13.0.0","pypdf-7.4.1","pypdfium2-5.14.0","qrcode-8.2","charset_normalizer-3.5.3",
           "colorama-0.4.6","reportlab-5.1.3")
APP=("启动场记.cmd","打开前请读.txt","README.md","素材与依赖.md","requirements.txt","server.py","records.py","studio.py",
     "schedule_art.py","tender.py","documents.py","perspective.py","press.py","vision.py","tools/ocr.ps1","tools/restore.py","恢复备份.cmd")
WEB=("index.html","base.css","desk.css","crew.css","crew.html","crew.js","common.js","desk.js","layout.js","cost.js",
     "field.js","print.js","order.js","order.css","site.js","tender.js","tender.css","audit-worker.js","ledger.js","help.html","logo.svg","vendor/SheetJS-LICENSE.txt","vendor/xlsx.full.min.js")
DEMO=("a.png","b.png","hall.jpg","seating.jpg","sc470.ttf","sc760.ttf","OFL.txt","演练文件.zip")
PROOF=("01-活动总览.png","02-加摊位的改动.png","03-点位平面图.png","04-逐项核对回签单.png","05-印刷画面.png",
       "06-师傅打卡页.png","07-师傅参考图.png","08-复核反向导视.png","09-现场进度.png","browser.json",
       "10-一行联查.png","11-批量物料.png","12-实收差额.png","13-独立印单.png","order.json","可靠性.json","刷新稳定性.json",
       "core.json","产出记录.json","实测说明.md","界面检查.json","成品核验.json","标牌签样.json","14-已有点位表.png","施工清单.json",
       "集中打卡-优化前.json","集中打卡-首轮.json","集中打卡.json","集中打卡-复跑.json")
SOURCE=("tests/public_orders.py","tests/flow.py","tests/core_test.py","tests/inspect_ui.py","tests/verify_examples.py",
        "tests/reload.py","tests/order_flow.py","tests/reliability.py","tests/site_flow.py","tests/signage.py","tests/portable.py","tools/package.py",
        "tests/crew_peak.py","tools/build_examples.py","tools/build_guide.py")
DOCS=("T05-产品规划与需求分析.md","市场调研-产品工作流.md","实施与验证记录.md","阅读页.css",*[f"题面/{i}.md" for i in range(26,30)])
KEYSHOTS=tuple(PROOF[k] for k in (0,10,3,4,7))
def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()

def program_files():
    review=[f.relative_to(ROOT).as_posix() for f in sorted((ROOT/"web/review").rglob("*")) if f.is_file() and f.suffix in (".js",".mjs",".txt",".html",".css",".onnx",".wasm")]
    return [*APP,*review,"产品规划与市场调研.html","tools/build_plan.py","tests/plan_view.py",*["docs/"+s for s in DOCS],*["web/"+s for s in WEB],*["demo/"+s for s in DEMO],
            *["evidence/"+f for f in PROOF],*["output/pdf/"+f for f in proposal_files],
            *["output/examples/"+f for f in example_files],
            "output/pdf/场记-一页说明.pdf",*["output/关键截图/"+name for name in KEYSHOTS],*SOURCE]

def runtime():
    if not (sys.version_info[:2]==(3,14) and sys.platform=="win32" and platform.machine().lower() in ("amd64","x86_64")):
        raise RuntimeError("需要 CPython 3.14 Windows x64")
    for name in NATIVE:
        yield name,(BASE/name).read_bytes()
    for path in sorted((BASE/"DLLs").iterdir()):
        if path.suffix.lower() not in (".pyd",".dll") or path.name.startswith(("_tkinter","tcl","tk","_test","_ctypes_test","_remote_debugging")):
            continue
        yield "DLLs/"+path.name,path.read_bytes()
    lib=BASE/"Lib"
    blobs=io.BytesIO()
    with zipfile.ZipFile(blobs,"w",zipfile.ZIP_DEFLATED,compresslevel=5) as standard:
        for path in sorted(lib.rglob("*.py")):
            relative=path.relative_to(lib)
            if STDLIB_SKIP.intersection(relative.parts) or path.is_symlink():
                continue
            standard.writestr(relative.as_posix(),path.read_bytes())
    yield "python314.zip",blobs.getvalue()
    yield "python314._pth",b"python314.zip\r\n.\r\nDLLs\r\nLib\\site-packages\r\n..\r\n"
    for directory in (*FOLDERS,*[n+".dist-info" for n in VERSIONED]):
        folder=DEPS/directory
        assert folder.is_dir(),folder
        for path in sorted(folder.rglob("*")):
            if not path.is_file() or path.is_symlink():
                continue
            r=path.relative_to(DEPS)
            if {"__pycache__","tests","test"}.intersection(r.parts) or path.suffix in (".pyc",".pyi"):
                continue
            if directory.endswith(".dist-info") and path.name not in ("METADATA","WHEEL","LICENSE","LICENSE.txt","LICENSE.md") and "licenses" not in r.parts:
                continue
            yield "Lib/site-packages/"+r.as_posix(),path.read_bytes()

def build(dest=DEST,only_runtime=False):
    seen=set()
    def add(z,name,raw):
        parts=PurePosixPath(name).parts
        assert name not in seen and not name.startswith("/") and "\\" not in name and ".." not in parts
        assert not set(v.lower() for v in parts).intersection({"state","tmp","local-eval","backups",".git","__pycache__",".env","secrets"})
        assert not name.lower().endswith((".sqlite",".sqlite3",".db",".pem",".key",".env",".log",".bak"))
        assert not re.search(r"[A-Za-z]:\\Users\\asus\\",name)
        seen.add(name)
        z.writestr(TOP+"/"+name,raw)
    dest.parent.mkdir(exist_ok=True,parents=True)
    if not only_runtime:
        shotdir=ROOT/"output/关键截图"
        shotdir.mkdir(exist_ok=True,parents=True)
        for name in KEYSHOTS:
            shutil.copyfile(ROOT/"evidence"/name,shotdir/name)
    with tempfile.TemporaryDirectory(dir=ROOT/"tmp") as holder:
        part=Path(holder)/"staged.zip"
        with zipfile.ZipFile(part,"w",zipfile.ZIP_DEFLATED,compresslevel=5) as out:
            for name,content in runtime():
                add(out,"runtime/"+name,content)
            if not only_runtime:
                for name in program_files():
                    p=ROOT/name
                    assert p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT),p
                    add(out,name,p.read_bytes())
        with zipfile.ZipFile(part) as pack:
            assert len(seen)==len(pack.namelist()) and pack.testzip() is None
        if dest.exists() and not only_runtime and not dest.with_suffix(".zip.sha256").exists():
            raise RuntimeError("目标已存在且没有本工具的校验文件，拒绝覆盖")
        if dest.exists() and not only_runtime:
            prior=dest.with_suffix(".zip.sha256").read_text('utf-8').split()[0]
            assert prior==digest(dest),"压缩包已被另行修改，请另存"
        os.replace(part,dest)
    hashcode=digest(dest)
    dest.with_suffix(".zip.sha256").write_text(hashcode+"  "+dest.name+"\n","utf-8")
    print(json.dumps(dict(name=dest.name,files=len(seen),size=dest.stat().st_size,sha256=hashcode),ensure_ascii=False))

if __name__=="__main__":
    if "--runtime" in sys.argv:
        build(ROOT/"tmp/runtime-check.zip",True)
    else:
        build()
