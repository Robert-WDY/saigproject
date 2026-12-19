"""Inspect typography, hit targets, and the 180 ms entry effect at 10% and reduced motion."""

from judge_rules import ROOT, m, ready
from meal_flow import sync_playwright, SITE
from loop_topics import OUT, read
import json


def run():
    sample = read("release10")["cases"][0]
    s = ready(sign=False)
    s["order"].update(
        phase="offer",
        tone="温柔",
        asked=[s["order"]["peer"]],
        rounds=[],
        stream=sample["stream"],
    )
    state = m.view(s, "owner")
    errors = []
    report = {}

    def serve(route):
        if route.request.url == SITE.replace("meal.html", "api/meal"):
            return route.fulfill(json=state)
        name = route.request.url.split("/")[-1]
        if name in (
            "meal.html",
            "meal.css",
            "loop.js",
            "meal.js",
            "fin.svg",
            "bank.svg",
        ):
            return route.fulfill(path=str(ROOT / "web" / name))
        return route.abort()

    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", headless=True)
        for mode in ("no-preference", "reduce"):
            p = b.new_page(
                viewport=dict(width=390, height=844),
                locale="zh-CN",
                reduced_motion=mode,
            )
            p.set_default_timeout(4500)
            p.on("pageerror", lambda x: errors.append(str(x)))
            p.route("**/*", serve)
            p.goto(SITE)
            p.locator(".traceRow").first.wait_for()
            data = p.evaluate("""async()=>{
              const x=document.querySelector(".traceRow")
              const info=()=>[getComputedStyle(x).opacity,getComputedStyle(x).transform]
              const btn=document.querySelector(".quickRole button")
              const dim=btn.getBoundingClientRect()
              const results={width:dim.width,height:dim.height,overflow:document.documentElement.scrollWidth>innerWidth,actionVisible:dim.bottom<=innerHeight,nav:document.querySelector(".logo img").naturalWidth,frames:[],motion:getComputedStyle(x).animationName}
              for(const a of x.getAnimations()){
                if(a.animationName!=="message-in") continue
                a.pause();a.currentTime=0;a.playbackRate=.1;
                results.duration=a.effect.getTiming().duration
                results.frames.push(info());a.play()
                await new Promise(r=>setTimeout(r,510));results.frames.push(info())
                await a.finished;results.frames.push(info())
              }
              return results
            }""")
            assert (
                data["nav"]
                and data["height"] >= 38
                and data["actionVisible"]
                and not data["overflow"]
            ), data
            if mode == "reduce":
                assert data["motion"] == "none" and not data["frames"]
            else:
                assert (
                    data["duration"] == 180
                    and len(data["frames"]) == 3
                    and float(data["frames"][0][0])
                    < float(data["frames"][1][0])
                    < float(data["frames"][2][0])
                    == 1
                ), data
            report[mode] = data
            p.close()
        b.close()
    assert not errors, errors
    (OUT / "polish.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), "utf8"
    )
    print(report)


if __name__ == "__main__":
    run()
