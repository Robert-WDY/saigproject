# T06-33 · Mark 印时间胶囊

[打开交互网站](https://projects.wuduoyi.cn/saig33/)　·　[演示视频与配套材料](https://github.com/Robert-WDY/saigproject/releases/tag/t06-33-demo)　·　[下载 MP4](https://github.com/Robert-WDY/saigproject/releases/download/t06-33-demo/Mark33.mp4)

**「他还在替我挑葱花，其实我早就吃葱了。」** 从这样的小事起笔，对话、信稿、插图和十年后的读信，讲的是同一个故事。校对时把原话和模型稿放在一起，作者可以删掉不属于自己的推测，再决定寄出哪一版。

## 在电脑上体验一次完整流程

1. 用一段虚构经历试写。线上版可使用模型追问和配图。为避免外发素材，请在输入之前同时关闭两个 AI 选项。模型处理会将素材发送到比赛模型网关，第三方可能留存。网络故障可能启用本机追问、原文整理和版画封面。
2. 对照原话，选择信稿，核对日期、落款和插图。私人口令请单独保存，提示写在信封外，切勿填入口令本身。
3. 封存页可以选托管图文短链或正文直连。托管模式仅上传加密包，服务器在新写入时清理超过 30 天的记录，空间紧张时可能提前清理。十年是纪念日期，不是解锁限制或托管承诺。
4. 下载带解密器的 HTML 信封，在另一台电脑上断网试读。无卡时点「模拟启封」。本次录制验证的是浏览器短链、口令、撤销和离线文件，未测试实体卡。支持 Web NFC 的设备还需要 HTTPS、用户授权及兼容标签，实际容量以写入结果为准。

## 目录和启动

本目录对应演示时的线上 v4。上层保留早期版本，两个版本的前后端不要混用。

| 路径 | 用途 |
|---|---|
| frontend/index.html、style.css | 交互页面和信纸主题 |
| frontend/app.js | 对话、校对、生成配图、浏览器端封存与离线信封 |
| backend/server.py | Python 接口、匿名会话、模型网关和 SQLite |
| backend/inspect_service.py | 只读采集服务健康和数据库汇总值 |
| backend/dashboard.py | 把汇总数值和浏览器请求摘要生成本地巡检页 |
| start.py、smoke.py | 本机启动及独立临时库验收 |

Python 3.11 或更高版本，在本目录执行

```sh
python -m pip install Pillow
python smoke.py
python start.py
```

打开 [本地写信页](http://127.0.0.1:19333/saig33/)。生产环境由静态站提供 frontend，/saig33/api/ 转发给后端。本机启动器只监听回环地址。需接入模型时由服务管理员在运行环境注入 LETTER_API_KEY，或由凭据目录提供 letter.key。未配置时可关闭两个 AI 选项验证手写、封存和解锁。不要提交凭据、.data、浏览器下载文件或真实对话。

## 运行逻辑与复核

sendChatMessage 通过 apiJson 向 /saig33/api/letter 发送对话。后端检查同意标记、会话、类型和额度后调用 call_llm。绘图经 /api/picture 转交给图像模型。浏览器不直接操作数据库。封存由 encryptPacket 通过 Web Crypto 派生密钥并加密。托管额外使用随机密钥加密，密钥位于网址片段中，读信还需要私人口令。cards 表保存密文、大小、创建时间及撤销凭证摘要，daily_quota 按日期和模型类别累计用量。

在服务端设置 STATE_DIRECTORY 指向现有状态目录，以有只读权限的账号执行以下命令。第二个命令的第二个输入文件为本次公开演示的脱敏请求摘要。页面是本地快照，并非对外开放的管理入口。

```sh
python backend/inspect_service.py > counters.json
python backend/dashboard.py counters.json demo-requests.json report.html
```

## 模型与技术来源

- 文本 qwen3.8-flash，绘图 qwen-image-3.0-pro，比赛网关 llm.markyin.com。通过 Codex 辅助编码与测试，最终内容由写信人校对。
- [Web Crypto API](https://www.w3.org/TR/WebCryptoAPI/) · [Web NFC](https://w3c.github.io/web-nfc/) · [SQLite](https://www.sqlite.org/) · [Pillow](https://python-pillow.org/) · [FFmpeg](https://ffmpeg.org/)
- 演示使用虚构素材，等待过程有剪辑。配套请求摘要仅包含接口类别、状态、首字节耗时及操作类型。
