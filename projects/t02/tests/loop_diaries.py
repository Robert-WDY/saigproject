"""Publish only structured synthetic diary text and the three anonymous Canvas exports."""

from html import escape
import re, json, shutil
from loop_docs import page, WEB


def publish():
    out = WEB.parent / "evidence" / "loop"
    snippets = []
    titles = [
        "原菜卖完，先问过我再换",
        "先比价，再请一位同学取件",
        "没谈拢，也没替我加价",
    ]
    hints = [
        "对照第二段与第三段，看看原菜、改菜和同意是否分开记录。",
        "取两个小包裹，先选一个报价，再请对方本人确认。",
        "即使没有成交，仍可看到尝试过哪些提议、有没有扣分。",
    ]
    for i in range(3):
        d = json.loads((out / f"diary-{i + 1}.json").read_text("utf8"))
        story = d["entry"].strip()
        assert d["tone"] in story and d["origin"].startswith("public UI")
        assert not re.search(
            r"[0-9]{7}|验证码|https?://|[0-9]{2,}室|@|[0-9]+栋[0-9]+", story
        )
        sections = re.split(r"\n\n0[1-5]\n", story)
        assert len(sections) == 6
        image = f"diary-{i + 1}.png"
        shutil.copyfile(out / image, WEB / image)
        body = ""
        for n, section in enumerate(sections[1:], 1):
            heading, _, desc = section.partition("\n")
            body += f"<h3>0{n}　{escape(heading)}</h3><p>{escape(desc.strip())}</p>"
        snippets.append(f"""<section id="sample{i + 1}" class="diarySample"><aside><a href="{image}" target="_blank" rel="noreferrer"><img src="{image}" width="1080" height="1440" alt="{escape(titles[i])} · 匿名分享图"></a><a download href="{image}">下载分享图 ↓</a></aside>
        <div><div class="tag">{escape(sections[0].splitlines()[0])}</div><h2>{titles[i]}</h2><p>{hints[i]}</p><p>{escape(sections[0].splitlines()[-1])}</p><details {"open" if i == 0 else ""}><summary>查看主人看到的五段日记</summary>{body}</details></div></section>""")
    nav = '<a href="#sample2">取件</a><a href="#sample3">没谈拢</a>'
    page(
        "diaries",
        "三次委托，三种口吻",
        "从公网演示的三次真实模型协商中选取。人物和积分均为虚构，模拟者在浏览器快速操作，时长不能代表真实配送。分享图省略姓名、原话、地址和金额。自绘江豚仅用于本题演示，不作商用。",
        nav,
        "".join(snippets),
    )


if __name__ == "__main__":
    publish()
