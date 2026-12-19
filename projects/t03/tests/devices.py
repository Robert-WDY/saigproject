"""Feed synthetic audio and a rendered voucher through Chromium's media device APIs."""

import argparse
import json
import subprocess
import tempfile
import wave
from pathlib import Path

from browser import ROOT, service, sync_playwright, expect, click, go, read_code, fill

AUDIO = ROOT.parent / "saig18/tests"


def run(base, folder):
    folder.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as td:
        b = pw.chromium.launch()
        buyer = b.new_page(viewport={"width": 390, "height": 844})
        owner = b.new_page()
        owner.goto(base)
        owner.locator(".work").wait_for()
        url = owner.url.replace("#owner/", "#guest/").replace("/today", "/mt/offers")
        buyer.goto(url)
        buyer.locator(".voucher").filter(has_text="街坊午餐券").locator("button").first.click()
        click(buyer, "confirm-step")
        click(buyer, "show-code")
        qr = buyer.locator("dialog .qr")
        code = read_code(qr)
        assert len(code) == 8 and code.isdigit()
        video = Path(td) / "scan.y4m"
        image = Path(td) / "code.png"
        qr.screenshot(path=str(image))
        subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-loop",
                "1",
                "-i",
                str(image),
                "-r",
                "15",
                "-vf",
                "scale=310:310:flags=neighbor,pad=640:480:166:86:color=white",
                "-t",
                "1",
                "-pix_fmt",
                "yuv420p",
                str(video),
            ],
            check=True,
            timeout=20,
        )
        device = pw.chromium.launch(
            args=[
                "--use-fake-device-for-media-stream",
                "--use-fake-ui-for-media-stream",
                "--use-file-for-fake-audio-capture=" + str(AUDIO / "3.wav") + "%noloop",
                "--use-file-for-fake-video-capture=" + str(video),
            ]
        )
        ctx = device.new_context(
            storage_state=owner.context.storage_state(),
            viewport=dict(width=1350, height=950),
        )
        p = ctx.new_page()
        errors = []
        p.on("pageerror", lambda x: errors.append(str(x)))
        p.goto(base)
        click(p, "cashier")
        fill(p, billGross="18")
        click(p, "scan")
        expect(p.locator("#verification")).to_contain_text("查验通过", timeout=12000)
        expect(p.locator("#billCode")).to_have_value(code)
        expect(p.locator("#billGross")).to_have_value("18")
        assert (
            "有效" in buyer.locator("dialog").inner_text()
            or "已核销" not in buyer.locator("dialog").inner_text()
        )
        click(p, "check-bill")
        expect(p.locator(".total-line")).to_contain_text("¥3")
        click(p, "confirm-step")
        expect(buyer.locator("#sheet-title")).to_have_text("已核销")
        print(
            "模拟摄像头读取美团顾客的二维码，核对前未使用，收款差价后原页面实时显示已核销",
            flush=True,
        )
        click(p, "close")
        go(p, "book")
        click(p, "manual")
        click(p, "record")
        expect(p.locator("#record")).to_contain_text("说完了")
        with wave.open(str(AUDIO / "3.wav")) as f:
            p.wait_for_timeout(700 + round(1000 * f.getnframes() / f.getframerate()))
        click(p, "record")
        expect(p.locator("#record")).to_be_enabled(timeout=22000)
        click(p, "parse")
        expect(p.locator("#name0")).to_be_visible(timeout=40000)
        print("模拟输入转写", p.locator("#speech").input_value(), flush=True)
        expect(p.locator("#name0")).to_have_value("面条", timeout=3000)
        expect(p.locator("#money0")).to_have_value("60")
        expect(p.locator("#qty0")).to_have_value("20")
        print("模拟麦克风正常", p.locator("#speech").input_value(), flush=True)
        click(p, "close")
        cases = json.loads((AUDIO / "cases.json").read_text("utf-8-sig"))
        checks = []
        for i, (text, *target) in enumerate(cases, 1):
            # The standalone accounting demo had ¥2 eggs. This shop's actual menu is ¥3.
            if i == 6:
                target[0][-1] = 6900
            click(p, "manual")
            p.locator("#audioFile").set_input_files(str(AUDIO / f"{i}.wav"))
            expect(p.locator("#name0")).to_be_visible(timeout=30000)
            result = []
            for n in range(p.locator("#parsed .inset").count()):
                values = [
                    p.locator("#" + k + str(n)).input_value()
                    for k in ["kind", "name", "qty", "unit", "money"]
                ]
                values[2] = float(values[2] or 0)
                values[4] = round(float(values[4] or 0) * 100)
                result.append(values)
            check = {
                "sample": i,
                "original": text,
                "transcript": p.locator("#speech").input_value(),
                "result": result,
                "expected": target,
                "match": result == target,
            }
            print(
                i,
                check["match"],
                check["transcript"],
                result if not check["match"] else "",
                flush=True,
            )
            checks.append(check)
            click(p, "close")
        (folder / "devices.json").write_text(json.dumps(checks, ensure_ascii=False, indent=2), "utf8")
        assert not errors, errors
        assert all(x["match"] for x in checks)
        for br in [device, b]:
            for context in br.contexts:
                context.close()
            br.close()


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument("--app", type=Path, default=ROOT)
    arg.add_argument("--exe", type=Path)
    arg.add_argument("--folder", type=Path, default=ROOT.parent / "state/t03-build/devices")
    args = arg.parse_args()
    with service(args.app.resolve(), args.exe.resolve() if args.exe else None) as address:
        run(address, args.folder)
