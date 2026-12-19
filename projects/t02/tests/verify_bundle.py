"""Verify the archive and the offline pages in a fresh extraction."""

from html.parser import HTMLParser
from zipfile import ZipFile
import re, hashlib, json, subprocess, sys
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright, expect
from package_demo import HOME, ARCHIVE, OUT, TITLE, sha

ROOT = ARCHIVE.parents[1]
OUTPUT = ROOT / "state" / "t02" / ("unzip-" + sha(ARCHIVE.read_bytes())[:12])


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k in ("href", "src") and v is not None:
                self.links.append(v)


def verify_files():
    digest = hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()
    assert (OUT / (TITLE + ".zip.sha256")).read_text("utf8").split()[0] == digest
    with ZipFile(ARCHIVE) as z:
        assert z.testzip() is None
        entries = z.namelist()
        assert len(entries) == len(set(entries))
        assert entries[0] == HOME
        for name in entries:
            assert "\\" not in name and (OUTPUT / name).resolve().is_relative_to(
                OUTPUT.resolve()
            )
        sums = {
            item[66:]: item[:64]
            for item in z.read("SHA256SUMS.txt").decode().splitlines()
        }
        assert set(entries) == set(sums) | {"SHA256SUMS.txt"}
        z.extractall(OUTPUT)
    for name, checksum in sums.items():
        assert sha((OUTPUT / name).read_bytes()) == checksum
    refs = 0
    for name in (
        HOME,
        "历史版演练.html",
        "app/docs/T02-逐题讲解.html",
        "app/docs/分题评测.html",
        "app/web/replay.html",
        "app/web/explain.html",
        "app/web/diaries.html",
        "app/web/guide.html",
        "app/web/rules.html",
        "app/web/settlement.html",
        "app/web/protocol.html",
    ):
        f = OUTPUT / name
        parser = Links()
        parser.feed(f.read_text("utf8"))
        for link in parser.links:
            parsed = urlsplit(link)
            if parsed.scheme or not parsed.path:
                continue
            target = (f.parent / unquote(parsed.path)).resolve()
            assert target.is_relative_to(OUTPUT.resolve()) and target.is_file(), target
            refs += 1
    for f in [
        *(OUTPUT / "app/docs").glob("*.md"),
        *(OUTPUT / "app/evidence/loop").glob("*.md"),
        OUTPUT / "app/README.md",
    ]:
        for dest in re.findall(r"\]\(([^)]+)\)", f.read_text("utf8")):
            if not urlsplit(dest).scheme:
                assert (f.parent / dest).is_file(), dest
                refs += 1
    print("OK", len(entries), "files", refs, "local links checked", OUTPUT.name)
    return dict(fileCount=len(entries), localLinks=refs, archiveSha256=digest)


def preview():
    errors = []
    widths = []
    with sync_playwright() as engine:
        b = engine.chromium.launch(channel="chrome", headless=True)
        try:
            for w in (1360, 390, 320):
                p = b.new_page(viewport=dict(width=w, height=940), locale="zh-CN")
                p.set_default_timeout(12000)
                p.on("pageerror", lambda err: errors.append(str(err)))
                p.on(
                    "request",
                    lambda r: (
                        errors.append("external request")
                        if r.url.startswith("http")
                        else None
                    ),
                )
                p.goto((OUTPUT / "app/web/index.html").as_uri())
                expect(p.locator("#identity")).to_contain_text("离线资料")
                p.locator('a[href="../docs/T02-逐题讲解.html"]').click()
                assert (
                    p.locator("a.shot").count() == 30
                    and p.locator("#retest tbody tr").count() == 3
                )
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                p.goto((OUTPUT / HOME).as_uri())
                assert p.locator(".path a").count() == 6
                assert p.locator("a.shot").count() == 30
                assert p.locator(".poster").count() == 3
                assert p.locator('a[href$=".pdf"]').count() == 7
                assert p.locator("#outcomes tbody tr").count() == 10
                assert p.evaluate(
                    "Array.from(document.images).every(img=>img.complete&&img.naturalWidth>0)"
                )
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                if w != 320:
                    p.screenshot(path=str(OUTPUT / f"overview-{w}.png"))
                for n in [13, 14, 15, 12, 16, 11]:
                    p.locator(f'.path a[href="#q{n}"]').click()
                    topic = p.locator(f"#q{n}")
                    expect(topic.locator("h2")).to_be_in_viewport()
                    assert topic.locator(".shot").count() == 5
                    assert topic.locator(".checks div").count() == 4
                    topic.locator("summary").click()
                    assert topic.locator("details a").count() > 0
                    assert p.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth"
                    )
                p.locator('a[href="历史版演练.html"]').click()
                expect(p.locator('a[href="00-从这里开始.html"]').first).to_be_visible()
                assert (
                    p.locator(".story .shot").count() == 5
                    and p.locator("#flower .shot").count() == 5
                    and p.locator("details").count() == 6
                )
                assert p.locator(".poster").count() == 3
                assert p.evaluate(
                    "Array.from(document.images).every(img=>img.complete&&img.naturalWidth>0)"
                )
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                if w != 320:
                    p.screenshot(path=str(OUTPUT / f"historical-{w}.png"))
                assert p.locator("#meal .shot").count() == 5
                p.locator('a[href="app/web/meal-cases.html"]').click()
                assert p.locator("pre").count() == 6
                for detail in p.locator("summary").all():
                    detail.click()
                    assert p.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth"
                    )
                    detail.click()
                p.go_back()
                p.locator('a[href="#flower"]').click()
                expect(p.locator("#flower h2")).to_be_in_viewport()
                if w != 320:
                    p.locator("#flower").screenshot(
                        path=str(OUTPUT / f"flower-{w}.png")
                    )
                for n in range(11, 17):
                    topic = p.locator(f"#q{n}")
                    topic.locator("summary").click()
                    assert topic.locator(".shot").count() == 5
                    assert p.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth"
                    )
                    topic.locator("summary").click()
                p.locator('a[href="app/web/replay.html#step-6"]').click()
                expect(p.locator("#counter")).to_have_text("6 / 7")
                expect(p.locator("#held")).to_have_text("6")
                p.locator("#receipts summary").click()
                assert '"arrive"' in p.locator("#receipts pre").first.inner_text()
                p.click("#next")
                expect(p.locator("#paid")).to_have_text("106")
                p.close()
                widths.append(w)
        finally:
            b.close()
    assert not errors, errors
    print("OK offline", widths)
    return dict(widths=widths, networkRequests=0, photosPerTopic=5, topics=6)


if __name__ == "__main__":
    report = verify_files()
    for cmd in (["-S", "tests/loop_local_start.py"], ["tests/loop_quality.py"]):
        subprocess.run(
            [sys.executable, *cmd], cwd=OUTPUT / "app", timeout=35, check=True
        )
    report["localStartup"] = {"modes": 2, "workersEach": 4, "inferenceCalls": 0}
    report["qualityReplay"] = True
    report["offline"] = preview()
    (ROOT / "t02/evidence/package.json").write_text(
        json.dumps(report, indent=2), "utf8"
    )
