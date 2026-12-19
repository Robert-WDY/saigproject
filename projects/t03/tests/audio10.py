"""Replay the legacy ten synthetic clips through T03. Isolated shop, no automatic posting."""

from browser import ROOT, sync_playwright, go, click, expect
from decimal import Decimal
import argparse, json

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
a = ap.parse_args()
folder = ROOT.parent / "saig18/tests"
cases = json.loads((folder / "cases.json").read_text(encoding="utf-8-sig"))
# Today's menu has no priced add-on egg. Don't infer an amount from a different shop's menu.
aliases = {"热干面": {"热干面", "全料热干面"}, "面条": {"鲜面条", "面条"}}
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page()
    p.set_default_timeout(46000)
    p.goto(a.url)
    go(p, "book")
    matches = []
    for k, (_, *expected) in enumerate(cases, 1):
        click(p, "manual")
        p.locator("#audioFile").set_input_files(folder / f"{k}.wav")
        expect(p.locator("#speech")).not_to_have_value("", timeout=20000)
        t = p.locator("#speech").input_value()
        # Imported files trigger extraction once automatically.
        p.wait_for_selector('#money0, #speechStatus .warm, #voice-status:has-text("请核对")')

        got = []
        for i in range(p.locator("#parsed .inset").count()):
            kind, name, qty, unit, money = [
                p.locator(f"#{key}{i}").input_value() for key in ("kind", "name", "qty", "unit", "money")
            ]
            got.append([kind, name, float(qty), unit, int(Decimal(money or "0") * 100)])
        msg = p.locator("#voice-status").inner_text() if not got else ""
        ok = len(expected) == len(got) and all(
            r[0] == e[0] and r[1] in aliases.get(e[1], {e[1]}) and r[2:] == e[2:]
            for r, e in zip(got, expected)
        )
        if k == 6:
            ok = got == [["sale", "卤蛋", 23, "个", 0]] and "金额" in p.locator("#parsed").inner_text()
            if ok:
                click(p, "pre-ledger")
                expect(p.locator("#formError")).to_contain_text("金额")
                msg = "空金额禁止入账"
        print(k, t, got, msg, ok, flush=True)
        matches.append(ok)
        click(p, "close")
    b.close()
    print("T03 checks", sum(matches), "of", len(matches))
    assert all(matches)
