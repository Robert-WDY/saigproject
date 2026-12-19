"""Build an offline Windows app from the approved application tree and redistributable runtimes."""

import argparse
import hashlib
from pathlib import Path
import re
import zipfile
import secrets
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT.parent / "state/t03-build"
APP = "陶仙居"
DEFAULT = ROOT.parent / "SAIG-T03-陶仙居-门店一体版.zip"
BASE = (
    "book.py",
    "operations.py",
    "care.py",
    "commerce.py",
    "table_service.py",
    "dining.py",
    "db.py",
    "launch.py",
    "seed.py",
    "server.py",
    "shop.py",
    "voice_worker.py",
    "intelligence.py",
    "history.json",
    "启动门店.cmd",
    "手机同网启动.cmd",
    "停止门店.cmd",
    "requirements.txt",
    "THIRD_PARTY.md",
    "README.md",
    "GLOSSARY.md",
)
CAPTURES = ("今日值班", "美团购券", "记账中收到差评", "后厨接补单", "已补送及原单回复")
SIGNATURE = b"T03 Taoxianju offline demo, Windows x64"
RESTRICTED = re.compile(
    rb"(?:sk-[A-Za-z0-9_-]{24,}|github_pat_|gh[pousr]_[A-Za-z0-9]{24,}|BEGIN [A-Z ]*PRIVATE KEY)"
)


def items():
    for name in ("__init__.py", "engine.py", "memory.py", "grounding.py", "local.py", "scenes.py"):
        yield ROOT.parent / "saig_core" / name, "saig_core/" + name
    for name in BASE:
        yield ROOT / name, name
    for f in sorted((ROOT / "static").rglob("*")):
        if f.is_file():
            if f.suffix not in (
                ".js",
                ".css",
                ".html",
                ".jpg",
                ".png",
                ".pdf",
                ".svg",
                ".webp",
                ".wav",
                ".txt",
                ".zip",
            ):
                raise ValueError("Inspect extra static asset " + str(f))
            yield f, f.relative_to(ROOT).as_posix()
    yield ROOT / "output/pdf/陶仙居-五分钟试营业.pdf", "一页说明.pdf"
    for n, title in enumerate(CAPTURES, 1):
        yield ROOT / f"static/how/shot{n}.png", f"关键截图/0{n}-{title}.png"
    original = ROOT.parent / "saig18"
    for name in ["model.int8.onnx", "tokens.txt", "LICENSE"]:
        yield original / "model" / name, "model/" + name
    for folder in [original / "runtime", BUILD / "win-deps"]:
        assert folder.is_dir()
        for file in sorted(folder.rglob("*")):
            rel = file.relative_to(folder)
            if (
                not file.is_file()
                or rel.parts[0] in ("Scripts", "bin")
                or set(rel.parts) & {"__pycache__", "tests", "testdata"}
            ):
                continue
            if file.suffix in (
                ".pyc",
                ".pyo",
                ".lib",
                ".whl",
                ".pdb",
                ".obj",
            ) or file.name in (
                "direct_url.json",
                "python311._pth",
            ):
                continue
            if file.suffix == ".exe" and file.name not in ("python.exe", "pythonw.exe"):
                continue
            yield file, "runtime/" + rel.as_posix()


def pack(dest, extract):
    BUILD.mkdir(parents=True, exist_ok=True)
    name = secrets.token_hex(4)
    temp = BUILD / ("t03-" + name + ".zip")
    if dest.exists():
        with zipfile.ZipFile(dest) as current:
            if current.comment != SIGNATURE:
                raise RuntimeError("Target is not a previous T03 export")
    seen = set()
    with zipfile.ZipFile(temp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as out:
        out.comment = SIGNATURE
        for file, entry in items():
            if not file.is_file() or file.is_symlink() or file.resolve() != file:
                raise RuntimeError(str(file))
            if ".." in Path(entry).parts or entry.casefold() in seen:
                raise RuntimeError(entry)
            if not entry.startswith(("runtime/", "model/")) and RESTRICTED.search(file.read_bytes()):
                raise ValueError("Review archive member " + entry)
            if entry == "model/model.int8.onnx":
                with file.open("rb") as source:
                    assert (
                        hashlib.file_digest(source, "sha256").hexdigest()
                        == "c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51"
                    )
            out.write(file, APP + "/" + entry)
            seen.add(entry.casefold())
        out.writestr(APP + "/runtime/python311._pth", b"python311.zip\r\n.\r\n..\r\n")
    required = {
        "runtime/python.exe",
        "runtime/python311.zip",
        "runtime/aiohttp/__init__.py",
        "runtime/typing_extensions.py",
        "runtime/pil/__init__.py",
        "runtime/sherpa_onnx/__init__.py",
        "model/license",
        "static/try.js",
    }
    assert required <= seen
    with zipfile.ZipFile(temp) as z:
        assert z.testzip() is None
        bad = [
            x
            for x in z.namelist()
            if re.search(
                r"\.(?:db|db-wal|db-shm|sqlite|key|env|pem|log|pyc)$|/instance\.json$|/\.git/",
                x,
                re.I,
            )
        ]
        assert not bad, bad
        if extract:
            folder = BUILD / ("离线包复测-" + name)
            folder.mkdir(exist_ok=False)
            z.extractall(folder)
            subprocess.run(
                [
                    str(folder / APP / "runtime/python.exe"),
                    "-X",
                    "utf8",
                    "-B",
                    "-c",
                    "import aiohttp, numpy, PIL.Image, sherpa_onnx, launch, server; "
                    "assert server.Voice().base == server.ROOT; print('isolated runtime OK')",
                ],
                cwd=folder / APP,
                check=True,
                timeout=45,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            print("extracted", folder / APP, flush=True)
    temp.replace(dest)
    with dest.open("rb") as f:
        print(
            "archive",
            dest,
            len(seen) + 1,
            "files",
            dest.stat().st_size,
            "bytes",
            "sha256",
            hashlib.file_digest(f, "sha256").hexdigest(),
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=DEFAULT)
    parser.add_argument("--extract", action="store_true")
    args = parser.parse_args()
    pack(args.out.resolve(), args.extract)
