"""将 Windows x64 官方 CPython 3.14 的标准库和必需动态库复制到当前项目。
仅在打包机执行，离线演示不需要执行。未拷贝 site-packages 或用户配置。
"""

import os
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = Path(sys.base_prefix)
DEST = ROOT / "runtime"


def build():
    if os.name != "nt" or sys.version_info[:2] != (3, 14) or sys.maxsize <= 2**32:
        raise RuntimeError("请使用标准安装的 Windows CPython 3.14 x64")
    if DEST.is_symlink():
        raise RuntimeError("请将运行环境输出到项目的独立目录")
    DEST.mkdir(exist_ok=True)
    for name in (
        "python.exe",
        "python314.dll",
        "python3.dll",
        "LICENSE.txt",
        "vcruntime140.dll",
        "vcruntime140_1.dll",
    ):
        shutil.copyfile(BASE / name, DEST / name)
    # The packaged program uses no embedded GUI and relies on its user's default browser.
    dlls = (
        "_decimal.pyd",
        "_bz2.pyd",
        "_hashlib.pyd",
        "_lzma.pyd",
        "_queue.pyd",
        "_socket.pyd",
        "_sqlite3.pyd",
        "_ssl.pyd",
        "_uuid.pyd",
        "_zstd.pyd",
        "_elementtree.pyd",
        "libcrypto-3.dll",
        "libssl-3.dll",
        "pyexpat.pyd",
        "select.pyd",
        "sqlite3.dll",
        "unicodedata.pyd",
        "zlib1.dll",
        "_overlapped.pyd",
        "_wmi.pyd",
        "_multiprocessing.pyd",
        "_ctypes.pyd",
        "libffi-8.dll",
    )
    for name in dlls:
        shutil.copyfile(BASE / "DLLs" / name, DEST / name)
    lib = BASE / "Lib"
    exclude = {
        "idlelib",
        "tkinter",
        "ensurepip",
        "site-packages",
        "venv",
        "turtledemo",
        "test",
        "tests",
        "__pycache__",
    }
    with zipfile.ZipFile(
        DEST / "python314.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=7
    ) as z:
        for path in lib.iterdir():
            if path.name in exclude:
                continue
            if path.is_file():
                if path.suffix == ".py" and path.stem not in (
                    "sitecustomize",
                    "usercustomize",
                ):
                    z.write(path, path.name)
            elif not path.is_symlink():
                for source in path.rglob("*.py"):
                    relative = source.relative_to(lib)
                    if not exclude.intersection(relative.parts):
                        z.write(source, relative.as_posix())
    (DEST / "python314._pth").write_text("python314.zip\n.\n..\n", encoding="ascii")
    print("CPython", sys.version.split()[0], len(list(DEST.iterdir())), "files")


if __name__ == "__main__":
    build()
