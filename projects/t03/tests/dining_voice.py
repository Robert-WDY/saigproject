"""Real browser microphone pipeline fed by a generated Mandarin WAV, never the user's microphone."""

import argparse
import wave
from contextlib import nullcontext
from pathlib import Path
from browser import service, click, expect, sync_playwright, ROOT

parser = argparse.ArgumentParser()
parser.add_argument("--url")
parser.add_argument("--live", action="store_true")
parser.add_argument("--wav", type=Path, default=ROOT.parent / "state/t03-build/dining-voice.wav")
args = parser.parse_args()
if not (args.url or args.live):
    parser.error("use --live or --url")
with wave.open(str(args.wav), "rb") as audio:
    ms = int(1000 * audio.getnframes() / audio.getframerate())
with nullcontext(args.url) if args.url else service() as base, sync_playwright() as pw:
    with pw.chromium.launch(
        args=[
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--use-file-for-fake-audio-capture=" + str(args.wav.resolve()) + "%noloop",
        ]
    ) as b:
        p = b.new_page(viewport=dict(width=1470, height=925))
        p.goto(base + "try.html")

        def frame(role):
            el = p.locator('iframe[name="t03-' + role + '"]')
            el.wait_for(state="attached")
            return el.element_handle().content_frame()

        g, h = frame("guest"), frame("second")
        expect(g.locator(".store-front")).to_be_visible(timeout=14000)
        click(g, "ask")
        expect(g.locator("#speech")).to_be_enabled()
        click(g, "record")
        expect(g.locator("#record")).to_have_attribute("aria-label", "结束并识别")
        p.wait_for_timeout(ms + 700)
        click(g, "record")
        expect(g.locator("#voice-status")).to_contain_text("已转成文字", timeout=20000)
        text = g.locator("#speech").input_value()
        print("Synthetic ASR", text, flush=True)
        assert "热干" in text and "豆奶" in text
        expect(g.locator("#answer")).to_have_count(0)
        g.locator("#speech").fill(text + "，热干面免葱")
        click(g, "ask-go")
        expect(g.locator("#answer .meal-note")).to_contain_text("葱", timeout=28000)
        expect(g.locator("#answer")).to_contain_text("全料热干面")
        expect(g.locator("#answer")).to_contain_text("豆奶")
        click(g, "close")
        click(h, "ask")
        expect(h.locator("#speech")).to_be_enabled()
        expect(h.locator(".guest-question")).to_have_count(0)
        click(g, "ask")
        expect(g.locator("[data-do=use-meal]").first).to_be_enabled(timeout=9000)
        p.wait_for_timeout(360)
        p.screenshot(path=args.wav.with_name("assistant-dual" + ("-public" if args.url else "") + ".png"))
        print("Editable transcription, send, guest isolation and reopen passed")
