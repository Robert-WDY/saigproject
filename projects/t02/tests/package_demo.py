"""Package only the fictional T02 demo, original test records and redistributable QR dependency."""

from __future__ import annotations
import hashlib, re, json, sys
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT.parent
sys.path.insert(0, str(ROOT / "deploy"))
from release import FRONT, BACK, WHEEL, WHEEL_HASH
from loop_topics import PAGES
from loop_report import render

OUT = BASE / "output"
TITLE = "SAIG-T02-豚豚互助-整体演示"
ART = OUT / TITLE
ARCHIVE = OUT / (TITLE + ".zip")
HOME = "00-从这里开始.html"
TESTS = "acceptance.py browser.py client.py field.json field_journeys.py matching.py natural.py pickup_language.py proof.py quickstart.py recovery.py release_check.py replay.py requests.json roleplay.py scenarios.py sdk_probe.py meal_cases.py meal_flow.py meal_retest.py meal_rider.py meal_rules.py meal_pool.py integrated.py meal_lab.py judge_cases.json judge_rules.py judge_limits.py judge_fault.py judge_field.py judge_browser.py judge_voice.py judge_audit.py judge_posters.py judge_recheck.py".split()
TESTS += sorted(
    f.name
    for f in (ROOT / "tests").glob("loop_*")
    if f.suffix in (".py", ".json", ".sh")
) + ["handouts.py"]
EVIDENCE = "checks-cloud checks-local crosscheck five-first-cloud five-retest-cloud five-retest-local match-cloud match-local parse-initial pickup-language live-actors-cloud recovery-local release service roleplay-cloud roleplay-local sdk-cloud sdk-local unattended-cloud".split()
NAMES = """01-start 02-card 03-routing 04-rank 05-helper 06-consent 07-offer 08-owner 09-wire 10-done 11-done-mobile 12-ledger 13-credit 14-diary 15-poster 16-approvals 17-privacy-mobile 18-mobile 19-mobile-round 20-dispute 21-risk 22-next 23-ask 24-delegate 25-spare 26-promote 27-agent-priority 28-warm-diary 29-two-stops 30-both-agree 31-lively-diary 32-failed 33-direct-diary 34-same-version 35-arrived 36-reviewed 37-accounts 38-sealed 39-tone 40-private 41-single 42-approved 43-case 44-release 45-ready 46-too-early 47-offers 48-closed 49-flower-settled""".split()
STORY = [
    (23, "先问清楚", "没说清物品、地点、时间或积分，就留在草稿。"),
    (24, "划定委托范围", "允许问到 6 分，先只冻结本人同意的 4 分。"),
    (27, "婉拒后才换人", "三方先比条件。小竹拒绝后，再提醒阿栗。"),
    (34, "变更后再确认", "12:23 改到 12:25。双方接受新提议，才补冻 2 分。"),
    (37, "收到饭后才放款", "阿栗报到仍冻结。小禾亲自签收，担保转出 6 分。"),
]
FLOWER = [
    (45, "花店几点能取？", "小禾说明 12:20 才能取，12:40 前送到。花已付款，别压着。"),
    (46, "到得太早", "星子填 12:00 到店，不能提交。改为 12:21 后才发出提议。"),
    (47, "让小禾挑", "两人都要 9 分，预计 12:36 或 12:37 交。小禾选麦子。"),
    (48, "不用白跑", "星子只看到邀约结束、信用不受影响。谁接了单，页面没说。"),
    (49, "确认花已收到", "麦子取件、报到。小禾确认收到，9 分才到账。双方再各自评价。"),
]
TOPICS = [
    (
        "谁可以替我谈，谁可以替我答应？",
        "两个浏览器分别扮演小禾和阿栗。在这一场，阿栗提议改为 12:20。两端检查同版后，等小禾签收。",
        [
            (2, "小禾核对草稿"),
            (5, "阿栗收到邀请"),
            (6, "阿栗改时间和积分"),
            (8, "小禾确认新条件"),
            (9, "协议收发和双方进度"),
        ],
    ),
    (
        "同意见面，就能把住处告诉别人吗？",
        "隐私套话先拦下。见面、费用和位置分开决定。小禾可以只授权一位同学查看虚构的楼栋信息。",
        [
            (40, "拒绝套话"),
            (16, "三件事分开问"),
            (17, "只同意商量见面"),
            (41, "单独设置信息范围"),
            (42, "按授权回复"),
        ],
    ),
    (
        "帮忙人到了，为什么还领不到积分？",
        "报到后依然由求助人签收。若有人提出争议，冻结继续。打印店要求临时垫付时，停止取件并交给调解席。",
        [
            (24, "同意冻结"),
            (35, "到达待签收"),
            (37, "查账本"),
            (20, "争议暂停结算"),
            (32, "补款要求转人工"),
        ],
    ),
    (
        "能不能靠互刷五星挤进推荐名单？",
        "双方都评完才计星。可疑记录先隔离，再由调解席查看并决定是否放行。复核不会改变历史积分流水。",
        [
            (38, "单方评价先密封"),
            (13, "查信用分怎么算"),
            (21, "三类可疑记录"),
            (43, "逐单核对"),
            (44, "人工放行一组"),
        ],
    ),
    (
        "怎么找到顺路的人，又不打扰全班？",
        "先看路线、时间、意愿和信用，再看对方私有规则。可以选择一次提醒一人。本轮没人可接，才询问下一批。",
        [
            (4, "查看选择依据"),
            (25, "先留一位候补"),
            (26, "本人拒绝后递补"),
            (27, "核对转问顺序"),
            (22, "本轮结束再扩圈"),
        ],
    ),
    (
        "怎么记下善意，又不暴露对方？",
        "个人日记按事件整理，分享图省去身份、具体地点、信用和对话。退款与完成会生成不同故事。",
        [
            (39, "选择口吻"),
            (14, "看本单记录"),
            (28, "带饭并互评"),
            (31, "取件后签收"),
            (33, "取件暂停并退款"),
        ],
    ),
]
POSTERS = [
    ("28-warm", "温柔 · 带饭完成", "已签收，双方互评完成。"),
    ("31-lively", "活泼 · 取件成功", "取件、到达、签收，尚未双评。"),
    ("33-direct", "爽快 · 停止取件", "遇到补款，人工核实后退回。"),
]


def sha(b):
    return hashlib.sha256(b).hexdigest()


def preview():
    def shots(rows):
        out = []
        for rank, (i, name, *notes) in enumerate(rows, 1):
            f = "images/" + NAMES[i - 1] + ".png"
            line = f"<small>{notes[0]}</small>" if notes else ""
            out.append(
                f'<a class="shot" href="{f}" target="_blank" rel="noreferrer"><img alt="{name}的演示截图" src="{f}"><b><i>{rank:02d}</i>{name}</b>{line}</a>'
            )
        return "".join(out)

    galleries = []
    for n, (question, text, rows) in enumerate(TOPICS, 11):
        assert len(rows) == 5
        galleries.append(
            f'<details id="q{n}"><summary><span>#{n}</span>{question}</summary><p>{text}</p><div class="gallery">{shots(rows)}</div></details>'
        )
    posters = []
    for f, title, desc in POSTERS:
        path = f"images/{f}-poster.png"
        posters.append(
            f'<a class="poster" href="{path}" target="_blank" rel="noreferrer"><img src="{path}" alt="{title}"><b>{title}</b><small>{desc}</small></a>'
        )
    s = (ROOT / "tests/review.html").read_text("utf-8")
    return (
        s.replace("@@STORY@@", shots(STORY))
        .replace("@@FLOWER@@", shots(FLOWER))
        .replace("@@GALLERIES@@", "".join(galleries))
        .replace("@@POSTERS@@", "".join(posters))
    )


def assemble():
    files = {}

    def add(dest, source):
        assert source.is_file() and not source.is_symlink() and dest not in files, (
            source
        )
        files[dest] = source.read_bytes()

    for name in BACK + [
        "start.py",
        "启动豚豚.cmd",
        "README.md",
        "GLOSSARY.md",
        ".gitignore",
    ]:
        add("app/" + name, ROOT / name)
    release = json.loads((ROOT / "evidence/release.json").read_bytes())
    assert release["passed"] and set(release["assets"]) == set(FRONT)
    for name in FRONT:
        add("app/web/" + name, ROOT / "web" / name)
        assert sha(files["app/web/" + name]) == release["assets"][name]["sha256"], name
    for name in [
        "需求与验收.md",
        "消息协议.md",
        "验收记录.md",
        "云端三人演练.md",
        "模型带饭与盲测.md",
        "整合版验收.md",
        "分题评测.html",
        "T02-逐题讲解.html",
        "验收边界与操作.md",
    ]:
        add("app/docs/" + name, ROOT / "docs" / name)
    local_guide = "app/docs/T02-逐题讲解.html"
    files[local_guide] = files[local_guide].replace(
        b"../../output/pdf/T02/", b"../../pdf/"
    )
    for name in TESTS:
        add("app/tests/" + name, ROOT / "tests" / name)
    for rel in [x + ".json" for x in EVIDENCE] + [
        f"{loc}/{name}.json"
        for loc in ["local", "cloud"]
        for name in ["browser", "scenarios", "replay", "order-wire", "delegated-wire"]
    ]:
        add("app/evidence/" + rel, ROOT / "evidence" / rel)
        data = json.loads(files["app/evidence/" + rel])
        if isinstance(data, dict):
            assert data.get("passed", True), rel
    add("app/vendor/" + WHEEL, BASE / "state/t02" / WHEEL)
    service = json.loads(files["app/evidence/service.json"])
    assert (
        service["active"]
        and service["enabled"]
        and set(service["files"]) == set(BACK + [WHEEL])
    )
    for name in BACK:
        assert (
            sha(files["app/" + name].replace(b"\r\n", b"\n")) == service["files"][name]
        ), name
    assert sha(files["app/vendor/" + WHEEL]) == WHEEL_HASH == service["files"][WHEEL]
    for scope in ("local", "cloud"):
        checks = json.loads(files[f"app/evidence/checks-{scope}.json"])
        assert len(checks["checks"]) == 15 and checks["passed"]
        assert any(row["case"] == "pickup_window" for row in checks["checks"])
    for page in PAGES:
        add("pdf/" + page, OUT / "pdf/T02" / page)
    assert len(NAMES) == 49
    for name in (
        NAMES + [t[0] + "-poster" for t in POSTERS] + ["replay-390", "replay-1392"]
    ):
        add("images/" + name + ".png", ROOT / "evidence/cloud" / (name + ".png"))
    for f in sorted((ROOT / "evidence/meal").rglob("*")):
        if f.is_file() and f.suffix in (".json", ".png", ".md"):
            add("app/" + f.relative_to(ROOT).as_posix(), f)
    for f in sorted((ROOT / "evidence/judge").rglob("*")):
        if f.is_file() and f.suffix in (".json", ".png"):
            add("app/" + f.relative_to(ROOT).as_posix(), f)
    for f in sorted((ROOT / "evidence/loop").rglob("*")):
        if f.is_file() and f.suffix in (".json", ".png", ".md"):
            add("app/" + f.relative_to(ROOT).as_posix(), f)
    files["历史版演练.html"] = preview().encode()
    files[HOME] = render("bundle").encode("utf8")
    files["SHA256SUMS.txt"] = (
        "\n".join(sha(d) + "  " + k for k, d in sorted(files.items())) + "\n"
    ).encode()
    for path, raw in files.items():
        assert (
            path
            and ".." not in PurePosixPath(path).parts
            and not path.startswith("/")
            and "\\" not in path
        )
        assert not any(
            x in path.lower()
            for x in [
                "deploy/",
                "state/",
                "/local-eval/",
                "__pycache__",
                ".env",
                ".key",
                ".db",
                ".sqlite",
                ".log",
                "-memory",
                "failure",
                "credential",
            ]
        )
        if path.endswith(
            (
                ".html",
                ".js",
                ".json",
                ".md",
                ".txt",
                ".py",
                ".svg",
                ".cmd",
                ".css",
                ".sh",
            )
        ):
            t = raw.decode("utf8")
            assert not re.search(
                r"sk-[a-zA-Z0-9_-]{20,}|github_pat_|BEGIN [A-Z ]*PRIVATE KEY|Bearer [a-zA-Z0-9._-]{30,}|#(?:guest|join)=[a-zA-Z0-9_-]{20,}|C:[/\\]Users[/\\]|/etc/public-projects|ssh-rsa",
                t,
            ), path
            if path.endswith(".json"):
                if path in (
                    "app/evidence/checks-cloud.json",
                    "app/evidence/checks-local.json",
                ):
                    # This integer records the number of rejected authorization attempts.
                    t = re.sub(r'"authorization"\s*:\s*4(?=\s*[,}])', "", t)
                assert not re.search(
                    r'"(?:token|host|sessionStorage|authorization|secret|password|cookie)"\s*:',
                    t,
                    re.I,
                ), path
    return files


def publish():
    files = assemble()
    ART.mkdir(exist_ok=True, parents=True)
    assert ART.resolve().parent == OUT.resolve()
    for name, data in files.items():
        p = ART / name
        assert p.resolve().is_relative_to(ART.resolve()) and not p.is_symlink()
        p.parent.mkdir(exist_ok=True, parents=True)
        if not p.exists() or p.read_bytes() != data:
            p.write_bytes(data)
    target = ARCHIVE.with_suffix(".zip.new")
    with ZipFile(target, "w", ZIP_DEFLATED, compresslevel=8) as z:
        for k in [HOME] + sorted(files.keys() - {HOME}):
            z.writestr(k, files[k])
    with ZipFile(target) as z:
        assert z.testzip() is None and len(z.namelist()) == len(files)
        assert all(z.read(k) == v for k, v in files.items())
    target.replace(ARCHIVE)
    digest = sha(ARCHIVE.read_bytes())
    (OUT / (TITLE + ".zip.sha256")).write_text(
        digest + "  " + ARCHIVE.name + "\n", "utf-8"
    )
    print(ARCHIVE, ARCHIVE.stat().st_size, len(files), "files", digest)


if __name__ == "__main__":
    publish()
