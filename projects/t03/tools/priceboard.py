"""Typeset the source price board with selectable text, preserving every price/unit."""

from pathlib import Path
import sys, html

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from operations import CATALOG, VARIANTS
from playwright.sync_api import sync_playwright


def render():
    folder = ROOT / "static"
    items = {sku: (name, unit, price) for sku, name, cat, unit, price in CATALOG}
    groups = [
        ("一", "粉 面", "每碗 / 元", "05 02 07 11 09 06 12 08 13 14 15"),
        ("二", "现蒸烧梅", "4 个 / 份", "03 01 04"),
        ("三", "饮 品", "单份 / 元", "16 17 18 19"),
        ("四", "速冻带走", "40 个 / 斤", "20 21 22"),
    ]

    def block(t, note, unit, ids):
        lines = ""
        for k in ids.split():
            name, u, p = items[k]
            if k in VARIANTS:
                name += " / 粉"
            if note == "饮 品":
                name += "<small>" + u + "</small>"
            lines += f'<div class="line"><span>{name}</span><i></i><b>{p}</b></div>'
        return f"<article><h2><em>{t}</em>{note}<small>{unit}</small></h2>{lines}</article>"

    assert sorted(k for *_, ids in groups for k in ids.split()) == sorted(items)
    a, b, c, d = [block(*g) for g in groups]
    body = """<!doctype html><html lang="zh"><meta charset="utf-8"><style>
    @page{margin:0;size:1080px 1620px}*{box-sizing:border-box}body{width:1080px;height:1620px;margin:0;background:#fff0cd;color:#391d15;padding:24px;font-family:'Microsoft YaHei',sans-serif}
    main{border:4px double #972812;outline:2px solid #972812;outline-offset:6px;height:100%;position:relative}
    header{display:flex;align-items:center;justify-content:space-between;color:#fff1cc;background:#9f2312;padding:28px 46px;letter-spacing:5px;font-weight:bold;font-size:27px}
    h1{margin:0;font:bold 99px 'KaiTi','STKaiti',serif;letter-spacing:16px}
    .cover{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:15px;padding:28px 36px 18px}
    figure{padding:0;margin:0;background:#f9dfaa;position:relative;border:1px solid #be9a65}
    img{display:block;width:100%;height:265px;object-fit:cover}figcaption{font-weight:bold;font-size:27px;padding:12px 13px;display:flex;justify-content:space-between;align-items:center}figcaption strong{color:#9a2411}
    .zone{display:grid;gap:46px;grid-template-columns:1.28fr 1fr;margin:0 36px}
    h2{font:bold 42px 'KaiTi','STKaiti',serif;color:#982312;margin:14px 0 5px;display:flex;gap:18px;align-items:center;border-bottom:3px solid #932518;padding:5px 0 9px}
    em{font:normal 26px 'KaiTi',serif;display:inline-flex;border-radius:50%;background:#95200f;color:#ffe5b5;width:41px;height:41px;align-items:center;justify-content:center}small{font:normal 22px 'Microsoft YaHei';color:#805435;margin-left:auto;letter-spacing:1px}
    .line{display:flex;align-items:center;height:74px;font-weight:600;line-height:1;gap:13px;font-size:32px;white-space:nowrap}
    .line b{font: bold 39px 'Georgia',serif;color:#942815;min-width:44px;text-align:right}.line i{flex:1;border-bottom:3px dotted #c99f6e;transform:translateY(7px)}.line small{margin-left:18px}
    aside .line{height:66px;font-size:29px}aside h2{font-size:35px}.line span{letter-spacing:1px}
    footer{position:absolute;left:0;right:0;bottom:0;background:#962513;color:#ffedbd;display:flex;align-items:center;justify-content:space-between;padding:25px 37px;font-size:29px;letter-spacing:1px}footer small{color:#ffedbd;font-size:20px;margin:0}
    </style><main><header><span>武 汉 · 过 早</span><h1>陶仙居</h1><span>门 店 价 目</span></header><div class="cover">"""
    for k in ("02", "03", "14"):
        name, unit, p = items[k]
        uri = html.escape((folder / "dishes" / f"{k}.webp").as_uri())
        body += f'<figure><img src="{uri}"><figcaption>{name}<strong>¥{p}</strong></figcaption></figure>'
    body += f'</div><div class="zone">{a}<aside>{b}{c}{d}</aside></div><footer><b>营业时间　06:00 — 13:00</b><small>堂食 · 打包　｜　图片为 AI 示意，价格单位为元</small></footer></main></html>'
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1080, "height": 1620})
        page.goto((folder / "index.html").as_uri())
        page.set_content(body)
        assert page.locator("img").evaluate_all("images=>images.every(i=>i.naturalWidth>0)")
        assert (
            page.locator(".zone").bounding_box()["height"] + page.locator(".zone").bounding_box()["y"]
            < page.locator("footer").bounding_box()["y"]
        )
        page.screenshot(path=str(folder / "menu.png"))
        page.pdf(path=str(folder / "menu.pdf"), print_background=True, prefer_css_page_size=True)
        browser.close()


if __name__ == "__main__":
    render()
