# 巴公房子中英文住客助手

[访问公开网页](https://robert-wdy.github.io/saigproject/) · [住客须知](https://robert-wdy.github.io/saigproject/guide.html)

SAIG 第 32 单参赛演示，非酒店官方服务。面向武汉巴公房子住客，提供中英文问答、逐条来源、酒店电话和扫码拨号。客房服务、当日安排及预订须联系酒店。

## 结构

- GitHub Pages 从 main 的 docs 目录发布。所有静态资源都用相对路径。
- knowledge.py 收录中英文答案、出处与匹配模式。更新资料后运行 `python prepare.py` 同步 docs/facts.js。
- docs/route.js 处理语言、上轮话题与断网匹配。常规提问可发送至服务端 worker/index.js，调用 SAIG 网关的 qwen3.8-flash 选择话题。只有已登记的回答和出处可以展示。需要在托管环境设置密钥 SAIG_API_KEY，禁止写入仓库或前端。
- 证件和个人信息请勿输入。常见号码格式在页面拦截，含数字、证件关键词的提问仅在浏览器处理。当前标签页使用 sessionStorage 保存最近 50 条普通提问与话题编号，点清空对话删除。回顾指令只查本页，不发送给模型。普通问题可能由托管服务和比赛网关处理。
- 公开资料整理于 2026-12-18，详见页面回答下的原始链接。住宿建议另标为自拟。插图由代码绘制。

## 本地验证

运行 `python -m http.server 8000 --bind 127.0.0.1 --directory docs` 后访问 http://127.0.0.1:8000/ 。模型接口仅允许公开页面的浏览器来源，本地使用资料匹配。用 Node.js 22 或更新版本运行 `node test.mjs` 验证 81 个普通问法的本地匹配、语言及来源结构。隐私拦截在输入端单独验证。
