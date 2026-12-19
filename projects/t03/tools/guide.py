"""Generate the shop-entry QR and verify a printable A4 guide using real UI captures."""

import argparse
from pathlib import Path
import shutil
import subprocess
import sys

import pdfplumber
import qrcode
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from browser import service, zxingcpp

LIVE = "https://projects.wuduoyi.cn/t03/"


def render(shots):
    folder = ROOT / "static/how"
    folder.mkdir(exist_ok=True)
    for i, prefix in enumerate(("01", "04", "12", "14b", "14c") if shots else (), 1):
        (src,) = list(shots.glob(prefix + "-*.png"))
        shutil.copyfile(src, folder / f"shot{i}.png")
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_Q, border=4)
    qr.add_data(LIVE)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    path = "".join(f"M{x} {y}h1v1h-1z" for y, r in enumerate(matrix) for x, dark in enumerate(r) if dark)
    (folder / "start.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(matrix)} {len(matrix)}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="{path}" fill="#142721"/></svg>',
        encoding="ascii",
    )
    directory = ROOT / "output/pdf"
    directory.mkdir(parents=True, exist_ok=True)
    temp = ROOT.parent / "state/t03-build/tmp/pdfs"
    temp.mkdir(exist_ok=True, parents=True)
    output = directory / "陶仙居-五分钟试营业.pdf"
    with service() as base, sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1320, "height": 900})
        errors = []
        page.on("pageerror", lambda x: errors.append(str(x)))
        page.goto(base + "guide.html")
        assert page.evaluate("Array.from(document.images).every(x=>x.complete && x.naturalWidth>0)")
        assert not errors
        # All printed hyperlinks use the public HTTPS origin, never a temporary port.
        page.evaluate(
            """url=>document.querySelectorAll('a').forEach(a=>{
            a.href = new URL(a.getAttribute('href'), url).href;
        })""",
            LIVE,
        )
        page.pdf(
            path=str(output),
            format="A4",
            print_background=True,
            prefer_css_page_size=True,
            tagged=True,
        )
        for w in (320, 375, 820, 1440):
            page.set_viewport_size(dict(width=w, height=830))
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if w == 375:
                page.screenshot(path=str(temp / "mobile.png"), full_page=True)
        browser.close()
    with pdfplumber.open(output) as pdf:
        print("A4 guide", len(pdf.pages), "pages", flush=True)
        for page in pdf.pages:
            text = page.extract_text() or ""
            print(page.page_number, len(text), text[-55:])
        assert len(pdf.pages) == 1 and "陶仙居" in text and "projects.wuduoyi.cn/t03/" in text
        assert {x["uri"] for x in pdf.pages[0].hyperlinks} == {LIVE, LIVE + "try.html"}
    subprocess.run(
        [
            "pdftoppm",
            "-png",
            "-r",
            "128",
            "-singlefile",
            str(output),
            str(temp / "printed"),
        ],
        check=True,
    )
    decoded = zxingcpp.read_barcode(Image.open(temp / "printed.png"))
    assert decoded and decoded.text == LIVE
    print("decoded", decoded.text)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("shots", type=Path)
    render(args.parse_args().shots)
