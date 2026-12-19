# T06-31　问策 · 企业 AI 转型快速诊断

[在线诊断](https://projects.wuduoyi.cn/saig31/) · [复核后台](https://projects.wuduoyi.cn/saig31/audit.html) · [演示视频 · 4 分 32 秒](https://projects.wuduoyi.cn/saig31/demo.mp4) · [成片备份](demo/saig31.mp4) · [讲解稿](demo/分章讲解稿.txt) · [13 张前后台截图](demo/screens/) · [字幕](demo/saig31.srt) · [使用说明](https://projects.wuduoyi.cn/saig31/help.html)

两个仓库同时把最后一件货卖掉，买一套新系统能解决吗？先请店员用表格副本重演同一笔撞单。要是接单时看不到另一边刚做的预留，日报再准也挡不住超卖。问策先帮企业确定该验证哪一步，再讨论定制。

## 实际体验

- 直接描述问题，或逐项选择。最多九轮，可以跳过、纠正、继续追问。仅使用脱敏材料。
- 调研由模型根据访谈生成检索词，查 Odoo 客户案例及文档、Microsoft Learn 和 OpenAlex 摘要。最多两轮、六组查询、十二份资料，检索与筛选限时二十八秒，写作另计。至少两份不同的原文。资料不足会显示缺口。
- 三个方案分别标明准备材料、执行步骤、验收方法及费用范围。预算用于比较试错上限，单项工作量由模型估计，联调预留四分之一。费率折算可回查原表。这些估算需实施方复核。
- 对话里导出带链接的 PDF 或保留摘录与检索记录的 HTML。历史保存在当前浏览器，另可按条件选择加密备份。导出含原话，请在转发前检查。
- 诊断后台是服务方的只读复核界面。读取 /api/health 确认服务状态，列出当前浏览器校验通过的联网报告和三份已编辑的示范快照。切换检索过程、逐项证据、工作量。没有全站客户列表。
- 三家示范企业为虚构。外部案例来自发布方，引用核对不能代替现场验证，不作收益承诺。

## 代码与运行

| 文件 | 功能 |
| --- | --- |
| www/index.html、open.js、research.js | 访谈、调研请求与对话内报告 |
| www/records.js、pdf.js | 浏览器 IndexedDB 的 reports 对象仓库、备份与导出 |
| www/audit.html、audit.js | 只读复核、事实及原文映射 |
| server.py | 本机 19331 端口，接口路由、限流、SQLite 的 archive 和 daily_quota |
| open_agent.py、research.py、interview.py | 调研、原文提取、生成与校验 |

保留与 saig_core 的同级关系。在 projects 目录运行下列命令。Windows 可将 python3 写为 python。离线体验直接打开 www/index.html。

```sh
python3 -m pip install httpx
python3 saig31/test_open_limits.py
cd saig31
python3 server.py
```

部署时把 www/ 作为静态站点，将 /saig31/api/ 代理到 127.0.0.1:19331/，去除路径前缀，代理超时应长于报告时限。使用 HTTPS。按运行环境设置 STATE_DIRECTORY 为可写私有目录，设置 CONSULT_API_KEY 或在 CREDENTIALS_DIRECTORY 提供 consult.key。模型调用依赖代码中配置的服务和 qwen3.8-flash。无凭据时使用离线试算与样例。cloud/ 是原环境的运维脚本，依赖服务器配置和未入库的运行库，不要在新环境直接执行。

## 技术与引用

通义千问用于对话、规划、筛选、撰写及核稿。项目使用 AI 辅助编程和测试。报告通过原文编号回填链接及摘录，SHA-256 用于比对文本变化。费率引用[《2026 年中国软件行业基准数据》表 4.7 及表注](https://www.csbmk.com/uploads/soft/261030/2026年中国软件行业基准数据.pdf#page=13)。视频使用 Playwright 录制浏览器交互，用 FFmpeg 剪辑。演示素材仅包含成片、字幕、讲解稿和虚构业务截图，不提交录音、密钥、实际客户数据或本地数据库。

演示成片共 28,239,937 字节，SHA-256 为 `a98db6b0e633dd2ccd256e97d5479aa3a10261988cf47ea20dfd5b762593374d`。
