"""Mobile microphone with two synthetic speech clips and independent model checks."""

from browser import service, click, go, expect, closed, fill, sync_playwright, ROOT
from contextlib import nullcontext
from pathlib import Path
import wave, tempfile, argparse, time

ap = argparse.ArgumentParser()
ap.add_argument("--url")
a = ap.parse_args()
out = Path("state/t03-build/voice8")
out.mkdir(parents=True, exist_ok=True)
with (
    tempfile.TemporaryDirectory() as td,
    nullcontext(a.url) if a.url else service() as base,
    sync_playwright() as pw,
):
    source = Path(td) / "mixed.wav"
    with wave.open(str(source), "wb") as dst:
        length = 0
        for k in [1, 3]:
            with wave.open(str(ROOT.parent / "saig18/tests" / f"{k}.wav")) as audio:
                if not length:
                    dst.setparams(audio.getparams())
                dst.writeframes(audio.readframes(audio.getnframes()))
                length += audio.getnframes() / audio.getframerate()
    b = pw.chromium.launch(
        args=[
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--use-file-for-fake-audio-capture=" + str(source) + "%noloop",
        ]
    )
    p = b.new_page(viewport=dict(width=1250, height=910), has_touch=True)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(20000)
    try:
        p.goto(base)
        go(p, "book")
        p.set_viewport_size(dict(width=390, height=844))
        click(p, "manual")
        p.wait_for_timeout(300)
        p.screenshot(path=out / "open.png")
        expect(p.locator("#speech")).not_to_be_visible()
        click(p, "record")
        expect(p.locator("#record")).to_contain_text("说完了")
        start = time.monotonic()
        expect(p.locator("#speech")).not_to_have_value("", timeout=16500)
        partial = p.locator("#speech").input_value()
        print("partial after", round(time.monotonic() - start, 1), partial)
        p.screenshot(path=out / "live.png")
        p.wait_for_timeout(max(0, 1000 * (length + 0.4 - time.monotonic() + start)))
        click(p, "record")
        expect(p.locator("#record")).to_be_enabled(timeout=22000)
        text = p.locator("#speech").input_value()
        print("final", text)
        p.screenshot(path=out / "final.png")
        assert "20" in text and "30" in text and "60" in text and partial != text
        if a.url:
            click(p, "parse")
            expect(p.locator("#money1")).to_be_visible(timeout=46000)

            def data():
                return [
                    [
                        p.locator("#" + key + str(i)).input_value()
                        for key in ("kind", "name", "qty", "unit", "money")
                    ]
                    for i in range(p.locator("#parsed .inset").count())
                ]

            print("mixed audio", data())
            assert {(r[0], float(r[2]), float(r[4])) for r in data()} == {("sale", 30, 540), ("buy", 20, 60)}
            assert next(r[1] for r in data() if r[0] == "sale") == "鱼籽炸酱面"
            assert sorted([v[0] for v in data()]) == ["buy", "sale"]
            fill(p, speech="今个卖哒两碗鱼籽炸酱面，搞了二十斤面条六十块，又付哒临时工八十块。")
            click(p, "parse")
            expect(p.locator("#money2")).to_be_visible(timeout=49000)
            rows = data()
            print("Wuhan wording corrected", rows)
            assert len(rows) == 3 and dict((r[0], float(r[-1])) for r in rows) == dict(
                buy=60, sale=36, expense=80
            )
            click(p, "pre-ledger")
            expect(p.locator("dialog")).to_contain_text("10 kg")
            expect(p.locator("dialog")).to_contain_text("104")
            p.screenshot(path=out / "review.png")
            click(p, "confirm-step")
            closed(p)
            for label in ["面条", "鱼籽炸酱面", "临时工"]:
                expect(p.locator("#cashLedger")).to_contain_text(label)
            print("confirmed three entries")
        assert not errors, errors
    except Exception:
        print(errors, p.locator("dialog").inner_text()[-400:])
        p.screenshot(path=out / "error.png")
        raise
    finally:
        b.close()
