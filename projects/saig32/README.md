## 第 32 题 · 巴公房子中英文住客助手

[观看 4 分 28 秒实机演示](https://projects.wuduoyi.cn/saig32-video/) · [在线体验](https://projects.wuduoyi.cn/saig32/) · [下载 MP4](https://projects.wuduoyi.cn/saig32-video/demo.mp4)

[服务器版源码](hosted/) 包含中英文问答、会话回看、图文溯源和前台拨号。网页入口在 hosted/www/index.html，后端入口在 hosted/server.mjs，模型凭据由服务器单独提供。播放页模板 video-page.html 与成片、封面分开保存。下方为原有本地版说明。

# 巴公房子中英文住客助手

SAIG-029 · 订单 32 · 武汉汉口。比赛演示版，非酒店官方服务。

## 运行与展示

- Windows 解压后双击 `启动住客助手.cmd`，浏览器访问 http://127.0.0.1:8732/ 。已启动时直接访问。关闭服务窗口即可停止。需 Python 3.11+，建议 3.14。没有依赖时启动脚本会尝试从 PyPI 安装。
- 其他系统在本目录执行 `python -m pip install -r requirements.txt`、`python app.py`。仅监听本机。窄屏可用浏览器手机模拟，其他手机不能直接访问电脑的回环地址。
- 模型按[比赛接入指南](https://llm.markyin.com/saig/)使用服务端环境变量 `SAIG_API_KEY`，POST 到 `https://llm.markyin.com/v1/chat/completions`。参赛机启动脚本也可读取当前 Windows 用户加密保存的本地密钥。切勿把密钥放进代码、网页或提交包。
- 在新电脑上可用以下 PowerShell 命令临时输入自己的密钥。退出后关闭该终端。无密钥也可以用本地匹配。
```powershell
$env:SAIG_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'SAIG key' -AsSecureString)).Password
python app.py
```
- `delivery/一页说明.pdf` 含五分钟演示流程，`01–05` 为真实网页截图，`问答复核.html` 可离线展开逐题复核。未向比赛方提交或在公网发布。

## 依据与边界

`knowledge.py` 管理主题、双语回答、匹配词与资料出处。武汉市政府、武汉市商务局、中信设计、携程、Trip.com 和高德资料于 2026-12-18 整理。公开政策和房态会变化，上线前应与酒店核对。自拟建议见 `public/guide.html`。插画为代码绘制的建筑意象。

`app.py` 使用 qwen3.8-flash 理解自由提问和前一轮话题，最多选取四个条目。服务器按提问语言、明确翻译要求及日期词选择双语内容。模型不能写入电话号码或引用链接。未获得有效模型响应时使用本地规则，匹配失败时提示向酒店核实。系统没有预订、派单或在线客服接口。手机点击拨号，电脑可扫电话二维码，接通酒店后请转前台。无需拨出真实电话做演示。

禁止提交证件和个人信息。没有证件字段或上传入口。页面及后端拦截常见证件号码、长数字、邮箱等格式，规则无法识别所有不规范写法。服务不留聊天记录，不记录访问日志，刷新清空。普通问题、界面语言和上轮话题 ID 可能交由比赛网关处理。网关日志或保留策略不受本应用控制。

## 如何复测

- 启动后执行 `python verify.py` 运行 20 道主测及 10 道补充题，`python extra_check.py` 运行另 12 道，随后 `python report.py` 更新报告。运行会覆盖对应结果，请先另存首测。模型调用会使用比赛配额。
- 另外安装 `python -m pip install httpx playwright` 和 `python -m playwright install chromium` 后，运行 `python offline_check.py` 断网逻辑测试，运行 `python browser_check.py` 检查五种窗口尺寸、回答、翻译、隐私和拨号链接，重新生成截图。浏览器测试要求本地服务已启动。
- `delivery/results.json` 为主测和补充题，`extra.json` 为新题首测，`recheck.json` 为两道漏答的接口复测，`offline.json` 为扩充规则后的本地回归。自测仅核对指定检查项，不能表示对所有新问题的正确率。
