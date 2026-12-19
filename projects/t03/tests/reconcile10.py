"""Recompute the on-screen cash totals from individual rows. Inspect the print and social files."""

from browser import click, go, expect, sync_playwright, service, ROOT
from contextlib import nullcontext
from decimal import Decimal
from pathlib import Path
import argparse, pymupdf, zipfile
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("--url")
a = ap.parse_args()
out = Path("state/t03-build/check10")
out.mkdir(parents=True, exist_ok=True)
m = ROOT / "static/media"
with zipfile.ZipFile(m / "originals.zip") as z:
    assert z.testzip() is None
    assert len([n for n in z.namelist() if n.endswith(".svg")]) >= 3
    assert any(n.endswith("发布文案.txt") for n in z.namelist())
for index in [1, 2]:
    doc = pymupdf.open(m / f"poster0{index}.pdf")
    assert len(doc) == 1 and "AI 生成" in doc[0].get_text()
    assert [round(x * 25.4 / 72) for x in (doc[0].rect.width, doc[0].rect.height)] == [420, 594]
for image in m.glob("post*.png"):
    with Image.open(image) as im:
        assert im.size == (1080, 1440)
        im.verify()
print("A2 x2, text attribution, editable sources and copy OK")
with nullcontext(a.url) if a.url else service() as url, sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1380, height=955))
    with p.expect_response(lambda r: r.url.endswith("/owner/state")) as got:
        p.goto(url)
    data = got.value.json()
    go(p, "book")
    assert len(data["daily"]) == 30
    for n in [1, 7, 30]:
        click(p, "period", n)
        expect(p.locator(".stats strong")).to_have_count(4)
        start = data["daily"][n - 1]["day"]
        rows = [r for r in data["ledger"] if r["created"] >= start]
        assert not any(r["correction"] for r in rows)

        def total(kinds):
            return sum(r["amount"] for r in rows if r["kind"] in kinds)

        net = sum(r["amount"] for r in rows)
        spent = -total(["进货支出", "经营支出"])
        prepaid = total(["购券", "退券"])
        bill = [net + spent - prepaid, prepaid, spent, net]
        displayed = [
            int(Decimal(x.replace("¥", "").replace(",", "").strip()) * 100)
            for x in p.locator(".stats strong").all_inner_texts()
        ]
        print(n, "days", len(rows), "ledger cents", bill, "UI", displayed)
        assert bill == displayed
        if n == 7:
            expect(p.locator("main")).to_contain_text("同比")
            p.screenshot(path=out / "week.png")
    p = b.new_page(viewport=dict(width=900, height=801))
    p.goto((m.parent / "index.html").as_uri())
    p.set_content(
        '<body style="margin:0">'
        + "".join(
            f'<img width="300" height="400" src="{(m / f"post0{i}.png").as_uri()}">' for i in range(1, 7)
        )
    )
    p.locator("img").evaluate_all("els=>Promise.all(els.map(i=>i.decode()))")
    p.screenshot(path=out / "posts.png")
    b.close()
