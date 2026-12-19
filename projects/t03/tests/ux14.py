from browser import ROOT, closed, service, click, go, sync_playwright, expect
import argparse
from contextlib import nullcontext
from pathlib import Path
import pymupdf as fitz

parser = argparse.ArgumentParser()
parser.add_argument("--url")
parser.add_argument("--folder", type=Path, default=Path("state/t03-build/ux14"))
parser.add_argument("--live", action="store_true")
parser.add_argument("--boards", action="store_true")
parser.add_argument("--engine", default="chromium")
a = parser.parse_args()
out = a.folder
out.mkdir(exist_ok=True, parents=True)
with nullcontext(a.url) if a.url else service() as base, sync_playwright() as pw:
    with getattr(pw, a.engine).launch() as b:
        p = b.new_page(viewport={"width": 1350, "height": 900})
        p.set_default_timeout(12500)
        errors = []
        p.on("pageerror", lambda exc: errors.append(str(exc)))
        p.goto(base)
        go(p, "media")

        room = p.url.split("/")[-2]

        def tab(k):
            if p.locator("[data-do=media-tab]").count():
                click(p, "media-tab", k)

        if a.boards:
            tab("menu")
            click(p, "print-menu")
            p.locator("#boards canvas").first.wait_for()
            data = p.evaluate("""async()=>{const {boardPages}=await import('./static/media.js');
        
        window.checkBoard=async (n,span,long)=>{
          const target=document.querySelector('#boards');let rows=Array.from({length:n},(_,i)=>({name:(long?'陶仙居手作招牌超长菜名测试鲜鱼高钙糊汤粉配豆奶':'特色热干面')+String(i+1).padStart(3,'0'),category:'第'+(Math.floor(i/span)+1)+'类'+(span<10?'武汉特色过早':'主食'),price:long?9999900:1000+i*100,art:'02',id:i+1,stock:-1,variant:true,sold:i%11===0}));
          await boardPages(rows,target,true);
          const pages=[...target.querySelectorAll('canvas')];
          return pages.map(c=>({rows:+c.dataset.rows,labels:c.getAttribute('aria-label'),columns:c.dataset.columns}))
        };return true}""")
            import sys

            sys.path.insert(0, str(ROOT))
            import operations

            actual = [
                dict(
                    art=a,
                    name=n,
                    category=c,
                    details=d,
                    price=pr * 100,
                    variant=a in operations.VARIANTS,
                    stock=-1,
                    featured=a == "02",
                )
                for a, n, c, d, pr in operations.CATALOG
            ]
            extra = [
                dict(art="02", name=n, category="搭配试排", details=d, price=pr * 100, stock=-1)
                for n, d, pr in [
                    ("热干面配蛋酒", "一碗面 · 一碗蛋酒", 9),
                    ("鱼籽炸酱面配绿豆汤", "一碗面 · 一杯绿豆汤", 21),
                    ("鲜鱼高钙糊汤粉配豆奶", "一碗粉 · 一瓶豆奶", 11),
                    ("香菇烧梅配清酒", "四个烧梅 · 一碗清酒", 10),
                    ("虾仁烧梅配绿豆汤", "四个烧梅 · 一杯绿豆汤", 18),
                    ("牛肉炸酱面配豆奶", "一碗面 · 一瓶豆奶", 21),
                    ("特色酸辣面配蛋酒", "一碗面 · 一碗蛋酒", 11),
                    ("蟹黄鱼籽炸酱面配绿豆汤", "一碗面 · 一杯绿豆汤", 31),
                ]
            ]
            import io, zxingcpp
            from PIL import Image

            assert not a.url, "Only create stress-test dishes in an isolated local store"
            click(p, "close")
            closed(p)
            go(p, "menu")
            for i, x in enumerate(extra):
                p.locator('[data-do="dish-edit"]').filter(has_text="加一道菜").click()
                p.locator("#dishName").fill(x["name"])
                p.locator("#dishPrice").fill(str(x["price"] // 100))
                p.locator("#ingredients").fill(x["details"])
                p.locator("#dishCategory").select_option(label="搭配试排" if i else "＋ 新建分类")
                if not i:
                    p.locator("#sectionName").fill("搭配试排")
                click(p, "save-dish")
                closed(p)
            go(p, "media")
            tab("menu")
            click(p, "print-menu")
            expect(p.locator("#boards canvas")).to_have_count(2)
            expect(p.locator("#boardCount")).to_contain_text("29 项")
            click(p, "board-jump", "2")
            with p.expect_download() as dl:
                click(p, "save-board")
            assert dl.value.suggested_filename.endswith("-2.png")
            path = out / "live-29.pdf"
            p.pdf(path=path, format="A4", print_background=True)
            with fitz.open(path) as doc:
                assert len(doc) == 2
                for pg in doc:
                    qr = zxingcpp.read_barcode(
                        Image.open(io.BytesIO(pg.get_pixmap(matrix=fitz.Matrix(2, 2)).tobytes("png")))
                    )
                    assert qr and qr.text.startswith(base + "#guest/" + room + "/web/menu")
            print("real edit + download + two live printed QR codes OK")
            counts = p.evaluate(
                """async rows=>{const {boardPages}=await import('./static/media.js');await boardPages(rows,document.querySelector('#boards'),true);return [...document.querySelectorAll('#boards canvas')].map(c=>+c.dataset.rows)}""",
                actual + extra,
            )
            print("real + preview", counts)
            assert len(counts) == 2 and sum(counts) == 29
            p.pdf(path=out / "two-page.pdf", format="A4", print_background=True)
            with fitz.open(out / "two-page.pdf") as doc:
                assert len(doc) == 2
                for i, page in enumerate(doc):
                    page.get_pixmap(matrix=fitz.Matrix(0.75, 0.75)).save(out / f"sample{i}.png")
            for n, span, long in [
                (29, 29, False),
                (28, 28, False),
                (30, 10, False),
                (57, 57, False),
                (49, 6, True),
                (120, 6, True),
                (120, 120, False),
                (1, 1, False),
                (120, 1, True),
            ]:
                pages = p.evaluate("args=>checkBoard(...args)", [n, span, long])
                counts = [x["rows"] for x in pages]
                print(n, span, counts, flush=True)
                assert sum(counts) == n
                labels = "，".join(x["labels"] for x in pages).split("，")
                assert len(labels) == n and all(
                    name.split(" ")[0].endswith(f"{i + 1:03}") for i, name in enumerate(labels)
                )
                assert min(counts) >= max(counts) * 0.55, (n, counts)
                if n == 28:
                    assert counts == [28]
                if n == 29:
                    assert len(counts) == 2
                if n > 1:
                    assert all(int(x["columns"]) == 2 for x in pages)
                path = out / f"menu-{n}-{span}.pdf"
                p.pdf(path=path, format="A4", print_background=True)
                with fitz.open(path) as doc:
                    assert len(doc) == len(counts), (n, "print", len(doc), counts)
                    for i, page in enumerate(doc):
                        pix = page.get_pixmap(matrix=fitz.Matrix(0.58, 0.58))
                        pix.save(out / f"{n}-{span}-{i}.png")
                        assert sum(x < 190 for x in pix.samples) > 9000
        else:
            tab("poster")
            expect(p.locator(".folio-item img").first).to_have_css("object-fit", "contain")
            click(p, "view-plan", "e3")
            expect(p.locator("#painting")).to_have_css("object-fit", "contain")
            click(p, "close")
            closed(p)
            for width in (320, 375, 768, 1350):
                p.set_viewport_size({"width": width, "height": 850})
                for section in ("report", "menu", "posts", "poster"):
                    tab(section)
                    expect(p.locator(f".media-tabs [data-id={section}]")).to_have_attribute(
                        "aria-current", "page"
                    )
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (width, section)
                if width in (375, 1350):
                    p.screenshot(path=out / f"studio{width}.png", animations="disabled")
            print(
                "poster fit",
                p.locator(".folio-item img").first.evaluate("el=>getComputedStyle(el).objectFit"),
            )
            tab("posts")
            click(p, "geo-word", root=".kw-board")
            assert not p.locator(".lookbook,#finalPrompt,[data-do=brief-art]").count(), (
                "GEO topic opened poster studio"
            )
            expect(p.locator("#copy-brief")).to_be_visible()
            assert p.locator("#copy-brief").input_value()
            endpoints = []
            p.on("request", lambda r: endpoints.append(r.url.split("/")[-1]) if r.method == "POST" else None)
            p.route("**/owner/model", lambda rt: rt.fulfill(status=422, json={"error": "测试重试"}), times=1)
            click(p, "generate-copy")
            expect(p.locator("#copy-brief")).to_be_visible()
            assert p.locator("#copy-brief").input_value()
            if a.live:

                def copy_ready():
                    p.wait_for_selector("#body-0,#formError:not([hidden])", timeout=85000)
                    assert p.locator("#body-0").count(), p.locator("dialog").inner_text()[-100:]
                    assert not p.locator("#finalPrompt,.lookbook,[data-do=brief-art]").count()
                    assert p.locator("#body-1").input_value()

                click(p, "generate-copy")
                copy_ready()
                print("GEO", p.locator("#title-0").input_value(), flush=True)
                click(p, "post-focus")
                click(p, "rewrite-copy")
                expect(p.locator("#copy-brief")).to_be_visible()
                click(p, "generate-copy")
                copy_ready()
                p.set_viewport_size({"width": 375, "height": 810})
                p.screenshot(path=out / "post.png")
                p.locator("#title-0").fill("过早从一碗面开始")
                click(p, "save-copy")
                closed(p)
                p.reload()
                click(p, "view-plan")
                expect(p.locator("#title-0")).to_have_value("过早从一碗面开始")
                click(p, "publish-copy")
                closed(p)
                tab("report")
                expect(p.locator("body")).to_contain_text("过早从一碗面开始")
                assert not {"direction", "poster"} & set(endpoints)
                print("saved, re-opened and published", endpoints, flush=True)
            else:
                click(p, "close")
            tab("menu")
            click(p, "print-menu")
            expect(p.locator("#cover-current")).to_contain_text("当前封面")
            name = "牛肉炸酱面"
            p.locator("#boardCover").select_option(label=name)
            click(p, "cover-save")
            expect(p.locator("#cover-current")).to_contain_text(name)
            click(p, "dish-edit", root="#cover-edit")
            p.locator("#dishPic").set_input_files(ROOT / "static/dishes/07.webp")
            expect(p.locator("#photoState")).to_contain_text("已压缩")
            click(p, "save-dish")
            closed(p)
            p.reload()
            click(p, "print-menu")
            expect(p.locator("#cover-current")).to_contain_text(name)
            click(p, "dish-edit", root="#cover-edit")
            assert "api/photo/" in p.locator("#dishPreview").get_attribute("src")
            print("cover + owner upload passed", flush=True)
            if a.live:
                g = b.new_page(viewport={"width": 375, "height": 800})
                g.goto(base + "#guest/" + room + "/web/home")
                click(g, "ask")
                expect(g.locator("#speech")).to_be_enabled()

                def ask(q, selector):
                    g.locator("#speech").fill(q)
                    click(g, "ask-go")
                    g.wait_for_selector(selector, timeout=37000)
                    print("answer", g.locator("#answer").inner_text()[:85], flush=True)
                    assert "牛肉炸酱面" not in g.locator("#answer").inner_text()
                    assert g.evaluate(
                        "document.querySelector('#chat-stream').scrollWidth<=document.querySelector('#chat-stream').clientWidth+1"
                    )

                ask("不要炸酱面，列出其他全部主食和价格", "#answer .answer-list li")
                g.screenshot(path=out / "list.png")
                ask("有便宜一点的搭配吗，给一套", "#answer .meal-option")
                click(g, "close")
                closed(g)
                click(g, "ask")
                expect(g.locator("article.earlier-meals .answer-list li").first).to_be_visible()
                assert not g.locator("details.earlier-meals").count()
                g.locator("#chat-stream").evaluate("el=>el.scrollTop=0")
                g.screenshot(path=out / "history.png", animations="disabled")
                print("expanded history OK")
        assert not errors, errors
