"""Bring a trusted app backup into a *new*, empty installation without overwriting data."""
import contextlib, os, shutil, sqlite3, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def restore(source,target):
    src=Path(source).resolve(strict=True)
    dest=Path(target)
    if not src.is_file() or src.suffix.lower()!=".sqlite3":
        raise ValueError("请使用工作台生成的 .sqlite3 备份文件。")
    if any(Path(str(dest)+suffix).exists() for suffix in ("","-wal","-shm","-journal")):
        raise ValueError("这个文件夹已有工作数据。请把完整安装包解压到一个新文件夹，首次启动前恢复。现有文件未改动。")
    dest.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        stage=Path(tmp)/"verified.sqlite3"
        with contextlib.closing(sqlite3.connect(src.as_uri()+"?mode=ro",uri=True)) as db:
            db.execute("pragma trusted_schema=OFF")
            required={"projects","assets","samples","releases","events","handover"}
            actual={r[0] for r in db.execute("select name from sqlite_master where type='table'")}
            if not required.issubset(actual) or db.execute("pragma integrity_check").fetchone()[0]!="ok":
                raise ValueError("这份备份不完整，或与当前工作台版本不符。")
            count=db.execute("select count(*) from projects").fetchone()[0]
            with contextlib.closing(sqlite3.connect(stage)) as copy:
                db.backup(copy)
                if copy.execute("pragma integrity_check").fetchone()[0]!="ok":
                    raise ValueError("恢复副本未通过检查。")
        # Rename on Windows fails on a pre-existing destination. Never overwrite.
        if os.name=="nt":
            os.rename(stage,dest)
        else:
            os.link(stage,dest)
    return count

if __name__=="__main__":
    path=sys.argv[1] if len(sys.argv)>1 else input("请把备份文件拖到这里，按回车继续\n").strip().strip('"')
    try:
        n=restore(path,ROOT/"state/studio.sqlite3")
        print(f"已在当前目录恢复 {n} 个项目。请双击“启动场记”，核对最近版本。原备份未改动。")
    except (sqlite3.Error,OSError,ValueError) as e:
        print("恢复未完成。",e)
        sys.exit(1)
