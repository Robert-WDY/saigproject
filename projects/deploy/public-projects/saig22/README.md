# T04-22　沿街散步 · 老街文创图案设计助手

[在线使用](https://projects.wuduoyi.cn/saig22/) · [直接定制](https://projects.wuduoyi.cn/saig22/#customize)

输入老街地名，查看三张带取材记录的街景插画。可以单独重绘，也能导入自己的图片。尝试做一枚花窗冰箱贴，再选「放入帆布袋」复用刚才的设计。成品 PDF 按原尺寸裁切，印厂使用的出血稿和刀线在生产包中。

## 运行与结构

在此目录使用 Python 3.11 及以上版本，安装 qrcode、Pillow、requests。已提供前端代码。首次本地运行请先执行 python assets.py 从公开站点获取配套字体与图片，逐一校验 SHA-256。执行 python -m http.server 8080 --bind 127.0.0.1 --directory www 后打开 http://127.0.0.1:8080/#customize ，可以用案例离线编辑和导出。静态预览无生成服务。

- 前端可用 python ui.py 重建。它组合 saig22-live/public 底稿、free.js 编辑器、press.js 印刷逻辑及样式。浏览器通过本地存储和 IndexedDB 保留草稿和素材。收件信息只在当前页面处理。
- server.py 是任务服务，使用 job.json 与图片文件持久化，无独立 SQL 数据库。POST /generate 接收地名、画风和可选的重绘意见，GET /runs/{id}/data.json 提供进度。线上反向代理添加 /saig22/api 前缀。
- saig22.service 与 saig22.caddy 是部署模板。需配置同源域名、可写 STORE 目录及独立 worker.key 凭据，云端凭据由系统服务挂载。worker.py 主动领取任务，通过 saig22-live/engine.py 调用已登录的本地 Codex 联网检索及生成图片。Windows 在本地应用数据目录 SAIG22Studio 中单独配置相同凭据后运行 start.ps1。迁移域名需同步修改 BASE、ORIGIN 和二维码。不要上传密钥、任务目录或本机登录信息。
- Node.js 配合 Playwright 与 Chrome，运行 node check_one.cjs 和 node check_drag.cjs 验证浏览器交互。node check_batch.cjs 验证原版整组下载。上述导出后可用 PyMuPDF 和 Poppler 运行 python check_cut.py 校验异形 PDF。

## 创作说明

Codex 辅助编程与测试，案例插画由 OpenAI 图像生成工具绘制。参考资料可从作品下方或整组下载的素材来源表查询。印刷前请复核建筑细节、清晰度与色样。寄送示例均为演示数据。
