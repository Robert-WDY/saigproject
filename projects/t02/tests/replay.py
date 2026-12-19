"""Check the read-only example, including its exact links to the original export."""

import argparse, json, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import LOCAL

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "web" / "recording.js"
SOURCE = ROOT / "evidence" / "cloud" / "delegated-wire.json"


def validate(record):
    assert record["scope"] == "fictional-campus-demo"
    assert not re.search(
        r"Bearer|Authorization|secret|token|#join=|<|password|key|https?://",
        json.dumps(record),
        re.I,
    )
    w = record["wire"]
    assert (
        [x["purpose"] for x in w]
        == "probe probe probe invite CancelTask invite offer CancelTask revise offer confirm ack arrive receive rate rate".split()
    )
    assert [x["dest"] for x in w] == [1, 2, 3, 3, 3, 2, 0, 0, 2, 0, 2, 0, 0, 2, 2, 0]
    assert [x["sender"] for x in w] == [0, 0, 0, 0, 0, 0, 2, 2, 0, 2, 0, 2, 2, 0, 0, 2]
    tasks = [x["res"]["result"].get("task", x["res"]["result"]) for x in w]
    assert [x["n"] for x in w] == list(range(1, 17))
    assert {t["contextId"] for t in tasks} == {record["id"]}
    assert [t["status"]["state"].removeprefix("TASK_STATE_") for t in tasks] == [
        "REJECTED"
    ] + ["INPUT_REQUIRED"] * 3 + ["CANCELED"] + ["INPUT_REQUIRED"] * 2 + [
        "CANCELED"
    ] + ["INPUT_REQUIRED"] * 2 + ["COMPLETED"] * 6
    for idx in ((2, 3, 4), (1, 5, 8, 10), (6, 7), (9, 11)):
        assert len({tasks[i]["id"] for i in idx}) == 1

    def sent(n):
        return w[n - 1]["req"]["params"]["message"]["parts"][0]["data"]

    for n in range(1, 4):
        assert sent(n) == dict(
            action="probe",
            terms=dict(
                kind="带饭",
                item="鸡腿饭（不辣）",
                time="12:30",
                fee="4",
                place="图书馆门口",
            ),
        )
    for p, fee in ((1, "6"), (2, "4")):
        data = tasks[p]["status"]["message"]["parts"][1]["data"]
        assert data["notify"] is False and data["proposal"]["fee"] == fee
    assert sent(7)["quote"] != sent(10)["quote"] and sent(7)["terms"]["time"] == "12:23"
    assert sent(9)["terms"]["time"] == "12:25" and sent(9)["terms"]["fee"] == "6"
    assert all(sent(i)["terms"] == sent(9)["terms"] for i in (10, 11, 12))
    assert len({sent(i)["quote"] for i in range(10, 17)}) == 1
    for n in (15, 16):
        assert set(sent(n)) == {"action", "quote"}


def test(base, folder):
    data = json.loads(
        SCRIPT.read_text("utf-8").split("=", 1)[1].strip().removesuffix(";")
    )
    validate(data)
    if SOURCE.is_file():
        assert data == json.loads(SOURCE.read_bytes())
    folder.mkdir(exist_ok=True, parents=True)
    bad = []
    views = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for width in (1392, 768, 390, 320):
                p = browser.new_page(
                    viewport={"width": width, "height": 920}, locale="zh-CN"
                )
                p.on("pageerror", lambda exc: bad.append(str(exc)))
                p.on(
                    "request",
                    lambda r: (
                        bad.append("unexpected API call")
                        if "/api/" in r.url or r.method != "GET"
                        else None
                    ),
                )
                p.goto(base + "replay.html")
                p.wait_for_selector("#steps button")
                assert (
                    p.locator("#steps button").count() == 7
                    and p.locator("#previous").is_disabled()
                )
                nr = 0
                for i, (count, held, paid) in enumerate(
                    [
                        (3, 4, 0),
                        (1, 4, 0),
                        (2, 4, 0),
                        (4, 4, 0),
                        (2, 6, 0),
                        (1, 6, 0),
                        (3, 0, 6),
                    ]
                ):
                    if i:
                        p.click("#next")
                    expect(p.locator("#counter")).to_have_text(str(i + 1) + " / 7")
                    assert list(
                        map(int, p.locator(".meter b").all_text_contents())
                    ) == [100 - held - paid, held, 100 + paid]
                    receipts = p.locator("#receipts details")
                    assert receipts.count() == count
                    if (i == 0 and width == 1392) or (i == 5 and width == 390):
                        p.screenshot(
                            path=str(folder / f"replay-{width}.png"), full_page=True
                        )
                    for row in receipts.all():
                        row.locator("summary").click()
                        assert [
                            json.loads(x)
                            for x in row.locator("pre").all_text_contents()
                        ] == [data["wire"][nr][k] for k in ("req", "res")]
                        assert p.evaluate(
                            "document.documentElement.scrollWidth<=innerWidth"
                        )
                        nr += 1
                        row.locator("summary").click()
                assert nr == 16
                p.click("#next")
                p.wait_for_selector("#previous:disabled")
                p.locator("#steps button").nth(4).click()
                expect(p.locator("#held")).to_have_text("6")
                p.click("#previous")
                expect(p.locator("#held")).to_have_text("4")
                with p.expect_download() as saved:
                    p.click("#download")
                assert json.loads(saved.value.path().read_bytes()) == data
                views.append(width)
                p.close()
        finally:
            browser.close()
    assert not bad, bad
    report = dict(
        widths=views,
        pairs=nr,
        recordedContext=data["id"],
        stages=7,
        requestsToOrderServer=0,
        exportRoundTrip=True,
    )
    (folder / "replay.json").write_text(json.dumps(report, indent=2), "utf8")
    print("OK", report)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=LOCAL)
    ap.add_argument("--output", type=Path, default=ROOT / "evidence" / "local")
    ap.add_argument("--freeze-synthetic", action="store_true")
    args = ap.parse_args()
    if args.freeze_synthetic:
        data = json.loads(SOURCE.read_bytes())
        validate(data)
        SCRIPT.write_text(
            "window.T02_RECORDING="
            + json.dumps(data, ensure_ascii=False, separators=(",", ":"))
            + ";\n",
            encoding="utf-8",
            newline="\n",
        )
    test(args.base, args.output)
