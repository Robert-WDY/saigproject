"""Print the bundled menu with the same page layout used by live shops."""

from browser import service, sync_playwright, go, click, ROOT
from pathlib import Path
import base64, sys

sys.path.insert(0, str(ROOT))
import operations

out = Path("state/t03-build/boards9")
out.mkdir(exist_ok=True, parents=True)
target = out if "--check" in sys.argv else ROOT / "static"
menu = [
    dict(
        art=a,
        name=n,
        category=c,
        details=d,
        price=p * 100,
        variant=a in operations.VARIANTS,
        stock=-1,
        featured=a == "02",
    )
    for a, n, c, d, p in operations.CATALOG
]
with service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page()
    p.on("pageerror", lambda e: print("error", e))
    p.set_default_timeout(7500)
    p.goto(base)
    go(p, "media")
    click(p, "media-tab", "menu")
    click(p, "print-menu")
    p.locator("#boards canvas").first.wait_for()
    print("live", p.locator("#boards canvas").count())
    p.pdf(path=out / "live.pdf", format="A4", print_background=True)
    p.evaluate(
        """async data=>{ const {boardPages}=await import('./static/media.js');const target=document.querySelector('#boards');
 window.tryMenu=async (n)=>{const rows=n===0?data:Array.from({length:n},(_,i)=>({...data[0],category:'长'.repeat(10)+Math.floor(i/6),name:'面'.repeat(23)+i,price:9999900,sold:i%4===0}));
 await boardPages(rows,target,true);return [...target.querySelectorAll("canvas")].map(c=>+c.dataset.rows)};
 }""",
        menu,
    )
    for count in [1, 28, 120, 0]:
        result = p.evaluate("n=>tryMenu(n)", count)
        print(count, result)
        assert sum(result) == (count or len(menu))
        if count == 120:
            p.pdf(path=out / "long.pdf", format="A4", print_background=True)
    assert len(result) == 1
    raw = base64.b64decode(p.locator("#boards canvas").evaluate("c=>c.toDataURL().split(',')[1]"))
    (target / "menu.png").write_bytes(raw)
    p.set_content(
        """<style>@page{size:A3;margin:0}body{margin:0}img{display:block;width:297mm;height:419.9mm}</style><img src="data:image/png;base64,"""
        + base64.b64encode(raw).decode()
        + '">'
    )
    p.pdf(path=target / "menu.pdf", prefer_css_page_size=True, print_background=True)
    b.close()
