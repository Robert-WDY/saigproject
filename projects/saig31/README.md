# 问策 · 第 31 题

公网入口 https://projects.wuduoyi.cn/saig31/ ，演示入口 https://projects.wuduoyi.cn/saig31/guide.html 。保留 SAIG1218/31 旧版，独立发布目录为 saig31/www。

## 当前入口 · 开放调研 open1

网页和服务分别发布。交付使用「开放版交付」与根目录 SAIG-31-问策-企业AI转型快速诊断.zip。在线生成流程在 www/open.js、www/research.js、www/records.js、server.py 与 open_agent.py。旧协议、历史报告、逐项离线规则继续保留。当前样例为 www/open-samples.js，由联网实测的虚构企业资料整理，说明文字已编辑。技术演示在样例对话框底部。

对话上限 9 轮。按原话归纳优先问题，附报告可继续追问。规划模型提出目标与检索词，Odoo 企业案例与官方操作指南、Microsoft Learn 文档、OpenAlex 研究摘要为检索范围。仅访问约定站点。最多两轮、六个查询、十二个候选全文或摘要。检索和筛选上限 28 秒，单次报告接口总上限 62 秒。按段落选择证据，写作后由同一模型另一次调用复核，字段与引用在服务端和浏览器分别校验。至少两份不同原文。链接可检查，真实适用性须由业务负责人判断。报价基于武汉人月中位数、AI 分任务工时及四分之一的联调预留，单个原型估算，不含系统对接等额外支出。

### 复验与打包

- 离线限制测试运行 python test_open_limits.py。python test_open.py --fixture 可做固定回放（需保留测试环境 tmp 下的响应）。
- 已发布后运行 python test_open.py --live 和 python test_open_select.py。两者使用虚构企业数据并实际调用模型，更新验收输出。再运行 python check_open.py --live --both，复查文中摘录及提取文本校验值。网页内容可能随时更新。
- python print_docs.py 输出帮助文档后，运行 python package_open.py 从公网下载三份报告、核对外链并测试本地备用页。费率另查原文后存入开放版交付/自查/费率核验.json。最后运行 python deliver_open.py 核对输出、打包并解压检查。使用说明见 www/help.html。
- 以下旧版说明仅作维护记录，web-samples.js 与旧版验收脚本不适用于当前开放报告。

## 历史版本 · 联网报告

点选和对话默认调用 /api/research。research.py 由模型选择公开业务词，按已确认条件约束检索方向，在线查询 Microsoft Learn、Odoo 中文文档索引及 OpenAlex 摘要。只从获准站点读取正文，不执行网页脚本和跳转。模型只能引用本次读取的片段编号。服务端重新取出对应原句和链接，要求至少两份不同资料，输出三条建议。检索范围不等于全网，模型仍可能误解原文。失败可主动重试或切换本机试算。34 份静态资料用于本地试算和手动查阅，费用始终按 R6 测算。样例在 web-samples.js 中保存虚构输入和实际联网快照，线上可重新执行。

research.js 将访谈选项和提取的通用业务词交给模型。允许脱敏上云时还会使用已提交的业务描述。企业抬头不作为检索字段。仅用本地模式须逐项手选，不发对话或识别。联网报告同 IP 每分钟上限 5 次，全局每分钟 15 次，最多同时 2 份。已有访谈限额独立。运行 saig31/test_sources.py --live 核对样例、PDF 和旧数据，saig31/verify_cases.py --live 会发起实际访谈和检索。

点选、排序、报价、PDF 在浏览器完成。可选的业务描述识别调用本项目 /api/parse。对话入口 https://projects.wuduoyi.cn/saig31/?mode=chat 调用 /api/dialog。后端 interview.py 使用共享 saig_core Agent、访谈 Scene、原话查询、Flash 客户端和本轮引用检查。通过结构化适配器使用非流式 JSON，保留核心构造的上下文和相关模板。仅采用能回指原句的字段，未确认条件保存为 null，试算时单独列出假设。对话围绕匹配条件、卡点和风险主动追问，最多两次。用户拒绝或要方案时停止追问，可直接看初步方案，随后继续聊。短答、追问用途、纠正和网关不可用时可走记忆或规则。每次请求用浏览器带来的对话重建独立会话，服务器不另存明文聊天。服务从 systemd 凭据读取网关配置。单 IP 每分钟 12 次，全局每分钟 40 次，同时最多 4 次调用。每次生成后 IndexedDB 保存独立报告快照，刷新清空未生成的草稿。报告快照含本次对话和已采纳的点选识别输入。对话会把消息、已选条件和上下文交给云端，需自行脱敏。建议只用虚构或脱敏输入。新版五页图片 PDF 第一页是行动建议和模拟示例，第四页是溯源，末页提供可点击的外部参考资料。完整访谈只在本机或经授权恢复的历史里展示。AI 的建议可能使用对话里提到的业务细节，请自行核对后再对外分享。校验值针对访谈和结果快照的 JSON，非 PDF 文件哈希或签名。

历史默认保存在当前浏览器，共用同一浏览器配置的人可访问。修改报告后另存新编号，保留上版编号与变更，查询历史读取原快照。仅当选择允许脱敏上云且主动勾选时，将报告用浏览器 Web Crypto AES-GCM 随机密钥加密后通过 /api/archive 备份。每份报告独立恢复码，只在本地显示。原设备持有独立删除凭证，删除时同时移除该备份。其他设备恢复的副本独立保留。若丢失原浏览器数据且未保管恢复码，无法通过企业名称找回。网关与其他同域站点共享浏览器来源，不能作为敏感档案库。

服务端 systemd 的 StateDirectory 为 saig31。SQLite 保存密文、查询和删除凭据的摘要与归档时间。最多 10000 份，无自动到期。执行 python saig31/verify_archive.py 可用合成资料验证跨浏览器恢复和删除。

engine.js 定义了行业资料、场景、权限等对应关系。优先项由痛点决定，后两项按痛点上下游选择。优先读取已确认记录中受支持的业务词，否则使用行业示例。五类重点工作和六类行业仍有范围限制。超出五类的需求可以在对话中试做生成式建议，开发拆分按单流程通用情景计价。模型返回必须带有用户消息中的短语，校验只能确认片段存在，不能保证语义正确。工时假设未经供应商确认。人日按照单人顺序实施，含首项一次性准备和各项设计、实现、验收。高位按每项另加 25% 缓冲后向上取整，武汉开发人月费率依据 2026 中国软件行业基准数据表 4.7，23589 / 21.75 四舍五入为 1085 元。旧版快照使用原日费，不覆盖历史。

从仓库根目录运行 node saig31/test.cjs 检验 7200 种组合。使用安装了 Playwright、Chromium、Pillow、PyMuPDF 和 zxing-cpp 的 Python 运行 saig31/verify.py。该脚本调用公网识别和联网报告接口，覆盖交付目录下的截图、样例和讲稿。result.json 仅计自动化填表到页面显示，不代表真人访谈用时。手机为 Chromium 视口模拟，未做实体机或导师验收。

运行 python -m unittest saig31.test_interview saig31.test_advice 检查访谈规则。python saig31/verify_dialog.py 使用真实公网合成对话，逐轮区分记忆、规则和实际模型，记录在 dialog-result.json。

更新后端先在根目录运行 python -m pip install --target state/saig31-httpx --only-binary=:all: --platform any --python-version 3.13 --no-compile httpx==0.28.1 装入独立目录。发布工具仅取指定依赖、saig_core 的必要模块和 data/consult.json，不取运行状态。再使用 python saig31/cloud/push.py，依赖既有发布服务器及 systemd 凭据配置，后端仅监听回环地址 19331。更新前端使用 python deploy/public-projects/publish.py saig31 saig31/www "问策 · 企业 AI 转型快速诊断" "选择或对话两种访谈方式，给出三项试点建议、工时、费用与可查来源，支持历史回看和 PDF 下载。"。检查模型与下载后运行 python saig31/package.py 打包，仅含交付材料和公开静态文件。

## 2026-12-18 验收复核

使用说明位于 www/help.html。公网说明与离线页共用源文件。运行 python saig31/print_docs.py 使用 Chromium 打印说明和讲稿，使用 Poppler 渲染核对。python saig31/audit_live.py 按说明自动发送虚构资料，核对报告、改价、历史和收益追问，输出 audit-cases.json。初测记录为 audit-initial.json，交接修正前后记录分别为 audit-more.json 和 audit-follow.json。不得用后续复测覆盖历史审计结论，发布新版本时请重新计时和核验。

audit-20261218.html 是本次静态审计记录，与线上 2a0ed4854fa2 及访谈代码摘要 93319df7001c12ad 对应。使用 print_docs.render 输出交付/自查/验收审计.pdf。参考链接请求状态见 reference-check.json。审计范围为题面要求和实际交付，仓库无 HEAD，未作提交差异审阅。selfpp 的 work_run 保存复测范围和说明。交付包运行 python saig31/package.py 生成，共 35 项，包含自查文件、使用说明、两张交互图和 16 个静态文件。

## 2026-12-18 技术演示版
当前审计采用 audit-cases.html，替代前版审计打印件。线上前端 8bf8b36fb38e，访谈代码摘要 18db1d41a5036b49。在对话入口描述场景后，服务只对关键缺项展示追问。明确的业务开场由规则引导，用户可以自由回答、点选或跳过。回答后在 cases.js 按场景排列三个技术演示，模拟记录和控件不属于企业事实，不进对话、历史或报价。用户的回答保存在历史快照中。预设案例使用本地规则计算，并非运行客户系统。运行 python saig31/verify_cases.py 做本地验收，附加 --live 使用公网，证据见 cases-live.json。运行 node saig31/test.cjs 覆盖 131 个案例输入与 7200 种组合。

## 黑白外观与响应式复验
2026-12-18 发布 saig31-933aa02d1c61。theme.css、theme.js 由主页、演示指南和使用说明共用。默认跟随系统，手动选择存在 saig31.appearance，在线同域标签页自动同步。离线文件的主题持久化受浏览器限制。打印和下载固定为浅色。运行 python saig31/test_theme.py 可用回环地址复测，附加 --live 检查公网。theme-qa.json 记录本次布局检查，verify_cases.py 同时验证切换主题保留互动结果。audit-cases.html 为交互版审计基线，audit-mono.html 记录后续外观更新。
