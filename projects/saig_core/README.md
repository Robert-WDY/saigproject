# SAIG 对话核心

供单个应用复用的 Python 3.11+ 模块，提供 Python 异步接口和本机 HTTP 服务。示例使用 #23、#30、#31、#32 的本地资料快照。不会改写原项目或同步在线商店、订单、房态。第 31 题只演示访谈与追问。

## 三个在线作品的接入

在线应用与本机演示共享 local.py 的 local_turn、memory.py 和 scenes.py，在线场景没有共用演示的 SQLite 数据库。23 号在 Node 的现有会话中保存短期原话和偏好，30 号从实时店铺建立 Scene 并沿用店员工具，32 号服务只返回允许的话题编号，昵称和偏好通过 guest.js 在当前页面处理。bridge.mjs 通过标准输入调用 Python，不把用户内容拼到命令里。

在线版本沿用各自的资料范围、语言和隐私规则。普通自由聊天入口仍在本机演示。集成证据见工作区 docs/audits/core-integration-1218/REPORT.md。

## 开始

在 saig_core 的父目录执行下列命令。Windows 已有依赖时可双击 saig_core/start.cmd，在浏览器打开 http://127.0.0.1:18765/ 。端口已占用时不要重复启动。

~~~powershell
python -m pip install -r saig_core/requirements.txt
python -m uvicorn saig_core.server:app --host 127.0.0.1 --port 18765 --no-access-log
~~~

选用在线模型时，由服务端环境注入 SAIG_API_KEY，SAIG_MODEL 默认 qwen3.8-flash，接口固定为 https://llm.markyin.com/v1/chat/completions 。Windows 启动脚本会优先读取环境变量，其次尝试本机已配置的 029 号加密凭据。其他机器请使用自己的授权。只用本地资料可运行 `./saig_core/start.ps1 -Offline`。启动后还可在页面选「仅本地」。凭据请勿写进网页、包或日志。

首次打开默认进入「自由对话」。试试「你有什么功能」→「帮我约朋友周六傍晚去江边散步」→「改到周日，短一点」。日常对话会直接流式显示模型生成的文字，未查外部资料，不提供事实核验。明确的江岸建筑问题会进入带来源的问答。切换场景后各自保留独立的聊天与记忆，刷新恢复上次选择。要查酒店政策、商品价格或做企业访谈，请先选对应场景。

## 四段业务对话

| 场景 | 连续输入 | 看什么 |
|---|---|---|
| 江岸老街 street | 巴公房子哪年建成的 → 它和平和打包厂哪座建成更早 → 用两句话比较它们以前的用途 | 两个独立来源、程序计算年份差和模型比较 |
| 江岸纸间 shop_paper | 预算20元能买什么 → 第二个多少钱 → 推荐一件夹在书里的礼物，别超预算 | 预算原话、上一轮顺序、店铺价目表 |
| 住客助手 hotel | 早餐几点 → 那周末呢 → 英文呢 | 指代、时间、语言切换 |
| 问策访谈 consult | 零件厂核对到货单总是出错 → 一天80单，都是扫描件 → 只能内网，下一步做什么 | 追问缺项、原话和模板依据 |

可试「记住我叫小江」「记住偏好=安静的地方」「我的预算是20元」「预算改成35元」「你记住了什么」「我刚问了什么」「第2轮我说了什么」。称呼、预算、偏好和同行人用规则提取，复杂表述可能漏识别。新对话换标识，原记录仍保留。清空按钮删除本场景该会话的记忆、历史和原话记录。不要用于存放敏感内容。

## 作为库接入另一道题

从父目录导入。一个应用进程复用一个 Agent 和 Flash，停服时关闭 Flash。服务端根据登录身份和项目、租户、会话确定隔离键，禁止把全体顾客放进一个 session。下面是可独立运行的异步示例。

~~~python
import asyncio
from saig_core import Agent, Store, Scene, Flash

async def main():
    scene = Scene("展会问答", "只依据展会手册回答，不推断未来安排。", [
        {"title": "虚构展会手册第 2 页", "text": "交流区在二楼，下午 5 点关闭。",
         "aliases": ["交流区", "几点"], "key": "lounge"}
    ])
    client = Flash()
    try:
        bot = Agent({"exhibit": scene}, Store("state/exhibit.sqlite3"), client if client.key else None)
        print(await bot.chat("exhibit", "example_session_1", "交流区在哪？"))
    finally:
        await client.close()

asyncio.run(main())
~~~

Scene.rows 的每条记录有 title 与 text，可附 HTTPS 原文 url、条目标识 key、别名 aliases 和英文材料 en。每条最多 2000 字。小资料库可直接传入。正式应用从自己的可信数据库生成资料，更新后重建 Scene。模板中的正则 pattern 和函数必须由开发者控制。只允许当前用户有权看到的数据进入场景。

- fast(question, state, scene) 可返回 (带编号的回答, 资料字典列表) 或 None。适合金额、时间、库存、确定性状态。只给最终用户展示受信任的真实结果。
- tools={"stock": ("输入商品名查询余量", async_stock)} 可以挂接只读工具。异步函数只接收一个短字符串，返回带 title、text 和可选 url 的字典，查不到返回 None。工具需要自行检查参数、权限和响应长度。不要接付款、发消息、改配置或其他有副作用的动作。
- interview=True 允许用本人的输入作为追问依据。普通资料场景要求至少一条非个人资料依据。多人 A2A 协议、授权决策、交易和语音识别需独立实现。
- examples() 创建 1 个自由对话场景和 8 个业务场景。原工作区可运行 python -m saig_core.import_examples 重建资料，需同级 saig23、saig30、saig31、saig32 工程及 Node.js。发布包已内置快照，运行无需这些工程。

## 作为服务接入

网页须同源。以下代码适用于同一服务根路径。

~~~javascript
const {session} = await fetch('/api/session', {method:'POST'}).then(r=>r.json())
async function ask(question) {
  const r = await fetch('/api/hotel/chat', {
    method: 'POST', headers: {'Content-Type':'application/json', 'X-Session':session},
    body: JSON.stringify({question,mode:'auto'})
  })
  if (!r.ok) throw Error('请求失败 '+r.status)
  return r.json()
}
console.log(await ask('早餐几点'))
console.log(await ask('那周末呢'))
~~~

GET /api/scenes 列出可用场景。POST /api/session 生成随机标识，后续用 X-Session 传输。该标识持有者可以读取对应历史，切勿公开。GET 和 DELETE /api/{scene}/history 可读取、清空会话。POST /api/{scene}/stream 返回 SSE，依次可能出现 retrieval、tool、delta、done 或 error。按 done 结果确认保存，error 要撤下临时文本。完整浏览器示例见 index.html。页面会话标识存在 sessionStorage，刷新保留，新标签页不保证复用。

## 核心行为与边界

- 参考 Chorify Core 的 packages/agent-engine/src/engine.mjs 和武汉接线台的 kernel.py、kernel_tools.py。业务场景每轮最多 3 次模型决策，共用 28 秒超时。模型可以选择补查资料或调用已注册只读工具。使用文本动作协议，非原生 function calling。没有复制原项目的审批、计费或持久化任务恢复系统。
- 自动模式先尝试记忆、问候和本地规则。业务场景的复杂问题走流式模型，逐行校验后推送。模型优先会跳过业务直答，记忆指令仍由本地处理。模型不可用时标明状态，必要时附明确匹配的摘录。模型响应未通过校验时返回未核实。首段时间为服务器生成首个可展示片段的耗时，不含浏览器、排队或网络往返。
- chat 场景日常生成使用最近 10 轮中可用的对话、最近 8 项记忆及优先保留字段。模型输出直接显示，不走业务引文校验。首段前遇到网络波动或 502、503、504 时在 28 秒内最多自动重试一次。已经显示部分内容后断流会提示重试，不保存半截回复。
- SQLite 按场景和用户会话隔离。页面刷新恢复最近 12 轮，模型默认读取最近 8 轮截短上下文及最多 12 条当前记忆。会话保留最多 64 项结构化信息，称呼、预算、偏好和同行人优先保留。每次写入带版本检查，清空后旧请求无法恢复原状态。
- 本版另存成功提交的用户原话，按轮次可直接找回，也可按关键词回查过去陈述。历史问答的旧版存储无法恢复已经丢弃的原话。跨轮关键词检索不能保证识别同义词，回显记录不等于自动采用全部条件。历史、原话和引用是本机明文，默认不会自动过期。仅适合本地演示或作为受保护后端模块。
- 来源卡 S 是知识片段，T 为工具结果，M 是记忆，U 为访谈原话，H 为上一轮问题。回答和当时的证据快照一起保存。来源网址从资料构建，模型文本中拒绝外链、未知编号和部分无据数字。片段为原作品资料摘要，不一定是原文逐字引述。编号检查不能证明语义完全一致，也无法自动检测所有虚构、歧义或过期资料。
- 本机示例服务没有公网身份认证、租户防护和调用配额。接公网前应在业务后端加入鉴权、限流、数据保留和用户同意。模型路径会把近期对话、记忆和部分材料发给比赛网关。敏感模式请完全离线。正则拦截只覆盖部分常见隐私格式。第 33 题的确认前不落盘要求不能直接用此默认存储。

## 选题建议

| 赛题 | 怎样用 |
|---|---|
| #23、#30、#32 | 优先接入，分别使用历史来源、单店实时商品与酒店政策 |
| #16、#31、#33 | 分别增加性格与日记、访谈与报告、临时记忆与本人确认 |
| #11、#17 | 对话层处理需求与追问，协议、支付确认、收单和核价交还业务系统 |
| #12、#15、#18、#19、#22、#24、#26 | 可按需接入。权限、匹配、记账、发布、印前和尺寸核价仍用独立模块 |
| #01–#10、#13、#14、#20、#21、#25、#27、#28、#29、#34 | 先完成原有识别、检索、设计、规则或验收功能，通用对话并非前置依赖 |

## 验证

~~~powershell
python -m unittest discover -s saig_core/tests -v
python saig_core/tests/browser.py
~~~

第二条需要已启动服务和 Playwright Chromium，仅用本地测试会话。自动化测试中模拟的异常与工具结果不能替代现场模型验证。

扩展测试需要先启动本机服务。下列命令只用本地模式，输出为合成问答记录和截图。

~~~powershell
python saig_core/tests/dialogue_eval.py dev dev.json
python saig_core/tests/dialogue_eval.py new new.json
python saig_core/tests/browser_audit.py browser-output
~~~

显式运行 live_probe.py results.json 或给 browser_audit.py 增加 --live 时会调用真实比赛接口并消耗额度。前者保存逐段证据，需要人工对照目标逐句审阅。
