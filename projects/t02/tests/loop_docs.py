"""Generate the public integration guide from executable examples, without saved credentials."""

from pathlib import Path
from html import escape

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / "web"


def page(file, title, subtitle, nav, body):
    menu = "".join(
        "<a "
        + ('aria-current="page" ' if k == file else "")
        + f'href="{k}.html">{label}</a>'
        for k, label in [
            ("guide", "指南"),
            ("settlement", "担保"),
            ("rules", "信用"),
            ("protocol", "协议"),
            ("diaries", "日记"),
            ("explain", "逐题讲解"),
        ]
    )
    html = f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · 豚豚互助</title><link rel="icon" href="fin.svg"><link rel="stylesheet" href="docs.css"></head><body>
<header><a class="brand" href="meal.html"><img alt="" src="fin.svg">豚豚互助</a><nav>{menu}</nav></header>
<main><article><div class="lead"><div><div class="tag">T02　/　校园互助 · 虚拟积分</div><h1>{title}</h1><p>{subtitle}</p>
<div class="actions"><a class="primary" href="meal.html">打开互助单 →</a>{nav}</div></div><figure><img src="entry.png" alt="互助单入口">扫码独立体验</figure></div>
{body}
<div class="foot"><a href="guide.html">演示指南</a><a href="https://projects.wuduoyi.cn/t02/">projects.wuduoyi.cn/t02/</a></div></article></main></body></html>"""
    (WEB / (file + ".html")).write_text(html, "utf8", newline="\n")


def protocol():
    curl = escape((HERE / "loop_curl.sh").read_text("utf8"))
    python = escape((HERE / "meal_lab.py").read_text("utf8"))
    event = escape((WEB / "events-request.json").read_text("utf8"))
    first = escape((WEB / "meal-request.json").read_text("utf8"))
    intro = """同一单里，接单代理独立报价，发单代理可以还价、拒绝或提交建议。两边本人确认后才成交。下面用临时沙盒调用同一组代理，无法查看任何实际房间或改动积分。"""
    body = """<section><h2>01　消息在哪里</h2>
<p>发单后看中栏「协议消息流」，再点「原始报文与回执」。同一笔单使用同一个 contextId，每一次 SendMessage 都有独立的关联 ID。点开某次报价，可核对请求、任务状态、回复、模型调用标识与耗时。</p>
<div class="loop"><span>发现 AgentCard</span><i>→</i><span>SendMessage</span><i>→</i><span>Task</span><i>→</i><span>双方本人核对</span><i>→</i><span>账本回执</span></div>
<p>遵循 <a href="https://a2a-protocol.org/latest/specification/">A2A 官方规范</a>，使用协议 1.0 的 JSON-RPC 绑定。AgentCard、Task、Message 和 Part 沿用协议。NegotiationMessage、EscrowEvent、ProgressEvent 与 X-T02-Skill 是本项目约定。消息通过 HTTP 在 4 个进程间传递，共 22 个逻辑身份，使用同一模型服务、各自的条件和任务。网页约每 1.7 秒取一次进度，未启用 SSE 或推送订阅。</p></section>
<section><h2>02　五种对象怎么读</h2>
<p><a href="schema.json" download>下载 JSON Schema（Draft 2020-12）</a>。在 $defs 下按对象名查找。仅定义本应用实际用到的字段和状态。权限、资金守恒、时限和接收方身份由服务端另行校验。</p>
<table><thead><tr><th>对象</th><th>读取位置与用途</th></tr></thead><tbody>
<tr><td>AgentCard</td><td><a href="https://projects.wuduoyi.cn/t02/agents/2/.well-known/agent-card.json">读取 2 号代理的卡片</a>。从 supportedInterfaces 选 JSONRPC、1.0，取 url，核对 skills 中包含对应技能。0 是求助人，1 至 21 是候选。</td></tr>
<tr><td>Task</td><td>result.task。id 为接收方任务号，status.state 表示任务进度。status.message.parts[0].text 为可读结果，parts[1].data 为结构化结果。</td></tr>
<tr><td>NegotiationMessage</td><td>模型提议位于回复 data.negotiation。offer 给出成本、跑腿费和分钟数，counter 提出新的费用或时间，reject 表示不合适。本人决定放在新请求 parts[0].data 中，accept 需要同时看 actor 和 scope。</td></tr>
<tr><td>EscrowEvent</td><td>请求 parts[0].data。entryId 对应借贷分录。amount、held、returned、paid 单位均为百分之一虚拟积分。后两项为本笔增量，held 为分录后的托管余额。协商中的 cost、fee 使用整积分。</td></tr>
<tr><td>ProgressEvent</td><td>记录买到、取件、接近、留证、寻找物品（locate）、核对回复（hint）、已找到（found）、提交密封评价。只传阶段，不含图片、门牌、星数。公开试接只校验及返回事件回执。</td></tr>
</tbody></table></section>
<section><h2>03　三套状态各管一件事</h2>
<p><b>询价任务</b>　带饭端收到 offer 请求，在自身约束内给出报价或婉拒。求助端收到 judge 后可 recommend、counter 或 pass。报价和还价进入 TASK_STATE_INPUT_REQUIRED。继续同一任务须带原 taskId，房间内最多两轮互谈。终局或 close 后返回 TASK_STATE_COMPLETED。recommend 和 closed 都没有成交权。</p>
<p><b>人的决定</b>　正常发单进入等同学本人响应。只询价会先停在比价，选中后才通知一位。接单方确认产生 accept / helper / proposal，求助方审核金额、地点和是否见面后产生 accept / owner / contract。婉拒及撤回用 reject。没有合意时不得购买。</p>
<p><b>积分</b>　lock 冻结，adjust 退差。交接后可 release 放款。未履约可 refund，发生争议进入 dispute，双方或获授权裁决人决定全退、放款或 split 拆分。<a href="settlement.html">查看状态图</a>。发单前可选的预锁仅记在求助方本地，若成立约定才向中选代理同步。未成交不会向其他候选发送账本。</p>
<p>双方决定与流水先进数据库，随后单独发送 campus.events 通知。接收端不调用模型，也不会执行付款。回执包含 eventId 和对排序后 JSON 计算的 SHA-256 摘要，仅用于核对内容。失败沿用原消息编号依次重试，本轮最多五次。缺失回执时可手动重发通知，不重做账务。回执只代表服务收到消息，不能推断本人已读。</p></section>
"""
    body += f"""<section><h2>04　用 curl 发出第一条请求</h2>
<p>在有 Bash、curl 和 Python 3 的环境运行。一次取临时令牌，分别试接模型和事件技能。请只用示例中的虚构数据。不要将令牌放进网址、分享图或日志。</p>
<p><a href="meal-request.json">下载询价请求</a>　<a href="events-request.json">下载部分退款通知示例</a></p><pre>{curl}</pre>
<p>典型输出为 TASK_STATE_INPUT_REQUIRED offer 和 TASK_STATE_COMPLETED ack。模型也可以拒绝。同一请求重发可验证短期幂等。公开调用仅用临时沙盒，真实房间的决策接口另有授权。</p>
<details><summary>展开 SendMessage 询价 JSON</summary><pre>{first}</pre></details><details><summary>展开 17 分中退 2 分、放 15 分的通知 JSON</summary><pre>{event}</pre></details></section>
<section><h2>05　让另一只豚豚判断报价</h2>
<p>以下 Python 示例使用标准库。只开放初始的虚构询价和反向判断，history 必须为空。限定鸡腿饭 14、番茄炒蛋饭 12 或牛肉面 15，菜价须同步更新。模型按自己的条件决定回复。公开接口不接入任意外部 URL、任意私有提示或真实交易。房间内的续谈、人工授权和双方会话可在主站查阅。</p>
<details><summary>展开可运行的双向 Python 示例</summary><pre>{python}</pre></details>
<p>请求使用临时 Bearer 凭据及 A2A-Version 1.0。-32602 表示字段、角色或版本不符合当前技能，-32001 表示原任务不匹配或已经结束。-32603 表示未得到有效模型回复。HTTP 429 应降低频率，切勿把失败显示成同学拒绝。每个地址每分钟最多试接 6 次模型技能，另有全站上限。</p></section>"""
    page(
        "protocol",
        "一笔互助单的 A2A 报文",
        intro,
        '<a href="schema.json">查看 JSON Schema</a>',
        body,
    )


def guide():
    body = """<section><h2>第一次试，先发一句话</h2>
<p>试试「一食堂带份鸡腿饭到图书馆东门，不辣，卖完换炒饭，饭钱和跑腿一共不超过 20 分，半小时内送到」。也可以写「从东门驿站取两个快递，送到 6 栋一楼大厅，跑腿最多 4 分，25 分钟内到」。只演练 1–3 件普通轻小包裹，不垫付、不用取件码、不支持同单带饭又取件。</p>
<p>从模拟 12:00 起算，时限 1–90 分钟。单独写餐费时跑腿另计，总预算请明确是否包含跑腿。报价按整数积分，录入小票和退款支持两位小数。虚构食堂菜单以常见餐品为主，没有参考价时模型可估价。无真实库存与商户校验。</p>
<div class="loop"><span>一句话</span><i>→</i><span>代理谈条件</span><i>→</i><span>双方点头</span><i>→</i><span>交付与结算</span><i>→</i><span>双盲互评</span></div>
<p>普通发单等到两位本人各点一次才冻结。仅想了解行情可选「只比价」，报价后停下来，指定一位才邀请。若希望先锁额度，可在发单前选「先预锁再发单」，需要另确认一次额度，没约成自动退。遇到模型理解偏差，可在成交前撤回修改原话。</p></section>
<section><h2>五分钟怎样看完一单</h2><p>也可以看<a href="explain.html">逐题讲解及实测结果</a>。写明「12:30 到 12:50 之间」时，报价需落在时段内，前 3 分钟才可报快到，不能提前交付。模拟计时自双方成交开始。只希望 14:00 前完成时，本次仅询问能在 13:30 前送到的人。</p>
<ol><li>左栏看拆出的任务、位置和总额。中栏点开排序分及「原始报文与回执」，核对真实协商。右栏比较同一批可行提议。手机上按身份和进度依次排列。</li>
<li>单机先点「扮演…」，以接单人身份决定是否接受。再回到小禾，核对授权卡后确认。要两台设备独立操作，直接用「邀请对方扫码」。私链等于这一单的接单端权限，切勿公开。</li>
<li>接单端提交模拟小票，或确认已取到模拟小包裹。快到时才显示具体交接点。点「送达留证」，生成模拟照片。遇到售罄优先看「按约换」按钮，已同意的备选不必再问，新菜仍需主人同意。提交小票后看实际品名及实付，原约定可展开核对。</li>
<li>快到、送达只在本页提示，不打电话。找不到物品可先暂停放款，在原约定点内核对放置参照。最多三轮，只发送你所选的问题，问答不延长十分钟协商时限。找到再签收。测试争议时别先签收。可反提退款金额，双方同意即可结算。点「转交人工裁决」后，两端各自给裁决人链接与授权码。若一方失联，演示方的本机值班席也可单独处理已转人工的订单。</li>
<li>送达前关注「距约定送达」，送达后看「距自动放款」。结算后「互评剩余」只影响评价。双方提交星级后揭晓。点「日记与账本」看五段复盘，切换叙述口吻核对事实，下载匿名分享图。也可以翻看<a href="diaries.html">三份日记样例</a>。结束后可在本房间继续下一单。</li></ol></section>
<section><h2>没有链接，我想顺路帮忙</h2>
<p>在新房间点右上角「我要帮忙」。选食堂或驿站、顺路目的地、还能等几分钟、最快多久能到和最低跑腿费，再选「看看谁需要帮忙」。本机演练展示两份虚构委托，价格和时限固定。条件不合只说明原因，不去打扰其他同学。选中后才由真实模型协商，谈成后由你决定是否接受。</p>
<p>独立演示需要切换到小禾核对费用与交接，再切回接单人。没有付款、交接的代点。一旦使用他人发来的邀请，双方各自操作。可在签收页点「回到接单人」查实收。此入口没有接入全校实时需求。</p></section>
<section><h2>让两位同学同时来接</h2>
<p>发单人先选「邀请同学报路线」。两位同学分别用独立浏览器打开邀请，选择出发地、顺路目的地、愿等时间、最早到达和跑腿门槛。发布后再发需求。等待期为 1–15 分钟，匹配真实会话优先。也可从「我能顺路帮忙」生成单独邀请。</p><p>第一位本人接受后，其他人无需出发。同一设备切换角色只用于独立演示。多人房不开放自行复核风险或查别人的时间表。路线仅限本房间，没有全校广播或陌生人公共大厅。</p></section>
<section><h2>路由分和报价排序是两次选择</h2>
<p>先看出发地、是否空闲、是否愿接、可否赶上时限、绕路是否在 6 分钟内、隐私许可与冷静期。熟人档限前六位模拟好友。楼栋分区用于估算绕路，不接入真实地图和课表。每轮同时问最多 3 位不同的豚豚。协商一轮最多等待 45 秒，提议等待本人回应约 30 秒。无可行提议、全拒绝或超时才自动扩圈。常规最多 3 轮，寻人总窗口 150 秒。</p>
<p>虚构档案的排序满分 100。距离 30 减每分钟绕路 4。空闲 8 加可用余量每两分钟 1 分，至多 20。跑腿预算合适 15，带饭未达门槛时只给 3，允许代理先谈价，不能突破底线。取件低于门槛直接排除。信用分乘 0.25 取近似整数。同楼加 6，常去加 4。参与者已主动发路线时空闲、意愿各按 15，隐藏具体门槛。</p>
<p>拿到提议后，优先同学主动发布的路线，再选更快的，同速看总价。如果主人明确写「最便宜」或「价格优先」，先比较总价再看速度。同批真实参与者仍可独立点头，切换查看不等于替对方同意。</p></section>
<section><h2>让代理知道多少</h2>
<p>本人设置严格、常规或熟人。严格档、公共交接点订单在协商时只给校园公共区，其他情况只给片区。接单人在成交前仅看到绕路区间，无法直接看到是否与求助人同楼。成交后才给楼栋或公共地标。严格档和楼下自取不提供楼层。快到才开放约定的公共点，屏蔽、争议或结束后撤回。只有模拟地点可用，切勿输入真实宿舍门牌、手机号、课表和支付信息。撤回不能收回对方已看到或截屏的信息。</p>
<p>顶部「来信与授权」能按人限频、拉黑和启用不友善语言过滤。独立演示未发单时可直接模拟套话。转账、见面、定位来信先挂起。没有正式约定时不能放行。获准最多重申已签约且当前允许的事项，不追加付款、见面或位置。模型回复和陌生人的原话都没有执行权限。</p></section>
<section><h2>哪些记录可以复查</h2>
<p>在「账户」看可用余额与额度，在「一键扫描信用异常」里点单号复算客观信用。按「和豚豚聊聊」试三种口吻，聊天不会下单。确认时可选择记住口味、食堂和常吃菜，资料留在本房间。详细日记保留近期六单，账户可查看本房间更早的积分分录。空闲 24 小时后房间会清理。请只用虚构信息和演示凭证。</p>
<p><a href="settlement.html">查看担保状态图</a>　<a href="rules.html">复核信用规则</a>　<a href="protocol.html">试接 A2A</a></p></section>"""
    page(
        "guide",
        "两只豚豚，一张互助单",
        "带饭和取件在同一个房间里共用授权、路由、账本、信用与日记。模拟校园和积分只用于演示。语言理解与双方协商使用联网模型。",
        '<a href="protocol.html">读懂真实报文</a>',
        body,
    )


if __name__ == "__main__":
    guide()
    protocol()
