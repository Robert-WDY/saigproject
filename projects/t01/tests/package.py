"""构建单题离线包。仅收录列出的源码、演练材料和固定运行文件，不打包已运行的数据库。"""

import hashlib
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
NAME = "SAIG-T01-10-江岸值守台-离线交付"
OUT = BASE.parent / (NAME + ".zip")
FILES = [
    "server.py",
    "schema.py",
    "store.py",
    "report_gen.py",
    "verify_t01_10.py",
    "启动看板.cmd",
    "新建演练.cmd",
    "手机联动.cmd",
    "运行自检.cmd",
    "start_local.sh",
    "README.md",
    "素材与许可.md",
    "T01-10_一页说明.pdf",
    "T01-10_一页说明.html",
    "T01-10_一页说明.md",
    "web/index.html",
    "web/app.js",
    "web/qr.js",
    "web/icons.js",
    "web/map.js",
    "web/style.css",
    "web/logo.svg",
    "tests/board.cjs",
    "tests/pairing.cjs",
    "tests/portable.py",
    "tests/package.py",
    "验收记录/演练台账样本.csv",
    "验收记录/演练日报样本.pdf",
    "验收记录/浏览器回归.json",
    "验收记录/复测说明.md",
    "验收记录/程序自检.txt",
    "验收记录/连接码回归.txt",
]
FILES.extend(
    "web/scenes/" + k + ".png"
    for k in ("street-scenes", "prop", "bike", "case", "parcel", "umbrella")
)
FILES.extend(
    "截图/" + k + ".png"
    for k in (
        "01_desktop_command_board",
        "02_map_pin_linkage_and_review",
        "03_daily_report_auto",
        "04_audit_trail_ledger",
        "05_mobile_responsive_view",
    )
)
RUNTIME = """LICENSE.txt _bz2.pyd _ctypes.pyd _decimal.pyd _elementtree.pyd _hashlib.pyd _lzma.pyd
_multiprocessing.pyd _overlapped.pyd _queue.pyd _socket.pyd _sqlite3.pyd _ssl.pyd _uuid.pyd _wmi.pyd
_zstd.pyd libcrypto-3.dll libffi-8.dll libssl-3.dll pyexpat.pyd python.exe python3.dll python314._pth
python314.dll python314.zip select.pyd sqlite3.dll unicodedata.pyd vcruntime140.dll vcruntime140_1.dll zlib1.dll"""
FILES.extend("runtime/" + k for k in RUNTIME.split())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def build():
    for name in FILES:
        f = BASE / name
        assert (
            f.is_file() and f.resolve().is_relative_to(BASE) and not f.is_symlink()
        ), name
    assert len(FILES) == len(set(FILES))
    manifest = "".join(
        f"{sha((BASE / name).read_bytes())}  {name}\n" for name in sorted(FILES)
    )
    (BASE / "SHA256SUMS.txt").write_bytes(manifest.encode("utf8"))
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=7) as z:
        for name in sorted(FILES + ["SHA256SUMS.txt"]):
            z.write(BASE / name, name)
    with zipfile.ZipFile(OUT) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(FILES) + 1
        for line in z.read("SHA256SUMS.txt").decode().splitlines():
            digest, name = line.split("  ", 1)
            assert sha(z.read(name)) == digest, name
    checksum = sha(OUT.read_bytes())
    OUT.with_suffix(".zip.sha256").write_text(
        f"{checksum}  {OUT.name}\n", encoding="utf-8"
    )
    print(OUT.name, len(FILES) + 1, OUT.stat().st_size, checksum)


if __name__ == "__main__":
    build()
