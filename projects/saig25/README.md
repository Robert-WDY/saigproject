# T04-25 墨检 · AIGC 作品标识与版权自查工具

[打开墨检](https://projects.wuduoyi.cn/saig25/) · [观看展示视频](https://projects.wuduoyi.cn/saig25-video/25.mp4) · [下载场景图及来源表](https://projects.wuduoyi.cn/saig25/scenes.zip)

墨检面向内容创作者和审核人员，帮助团队在作品发布前核对 AI 生成声明、文件中的隐式标识以及素材授权情况。用户可批量检查图片，定位可见角标，读取生产者和编号，为有权处理的作品生成带标识的副本，并通过重新导入核验写入结果。复核后台把来源、授权和标识状态汇总到同一份清单，支持按项筛选、返回原图和导出登记表。

## 从一张作品开始

1. 选择本地图片或拖入文件。支持 JPEG、PNG、WebP，每张不超过 20 MB。确认待检列表后点击「开始检测」。
2. 查看显式标识的放大区域和隐式标识字段。首页「试试隐式标识对照」可同时加入 C03 和 C04，比较像素相同、元数据不同的两份文件。
3. 在「写入标识」内核实生产或传播机构。默认只写入元数据，可同时添加可见角标。下载副本或重新导入复验。已有标识保留，不提供移除功能。
4. 在「来源登记」填写出处、授权和凭证。打开「复核后台」按项筛选，点「去复核」回到对应图片。导出 CSV 或打印自查单。

## 运行

推荐 Python 3.11 或 3.12。进入本目录，创建并激活虚拟环境后运行以下命令。

```sh
python -m pip install -r requirements.txt
python backend/server.py
```

默认地址为 http://127.0.0.1:19325/ 。首次启动会预热 OCR。添加中文可见标识需安装中文字体，可将有授权的中文 TrueType 字体以 sc760.ttf 放到 backend/fonts 目录，或者使用系统微软雅黑和 Noto Sans CJK。线上二维码指向公开站点。

## 目录和请求链路

- frontend/ 包含页面、样图库、选图、复核视图、存储与 CSV 导出。
- backend/server.py 启动 HTTP 服务，负责路径和请求体校验、限流、并发控制和静态文件服务。
- backend/engine25.py 使用 RapidOCR 与 ONNX Runtime 识别画面文字，解析文件标识，写入副本并回读。
- backend/review.py 按序号和布尔状态汇总复核清单，处理过程中无需传入原图、文件名、生产编号或来源说明。

| 请求 | 输入 | 返回 |
| --- | --- | --- |
| POST /api/check | 原图字节 | 文件指纹、画面识别结果、文件标识与耗时 |
| POST /api/mark | 文件字节与 X-Mark-Options | 新文件、写入方式和回读信息 |
| POST /api/review | 当前批次各项状态 | 分项计数、序号和待复核字段 |
| GET /api/health | 无 | 服务状态 |

## 数据与边界

上传前请确认有权处理图片。服务器在内存中处理请求。浏览器 IndexedDB 的 saig25.workspace 数据库使用 cache 对象仓库存储批次状态和图片。localStorage 中的 saig25.checks.v1 保留最近 100 条摘要，saig25.reg.v2. 加文件指纹保存登记信息。复核后台仅显示当前浏览器的当前批次，不提供跨设备共享或全站访客数据。公共设备使用后请下载需要的文件并清理站点数据。

工具检测标识，无法仅凭未检出标识确认实拍或权属。截图、压缩和转发可能丢失元数据。部分样图的标识为对照测试添加，样图文件名和来源信息不参与识别。详情见场景图压缩包内的来源表与数据许可。每次现场测试应分别记录画面和元数据的判断结果。

## 复测与引用

```sh
python -m unittest discover -s tests
```

开发使用 OpenAI Codex 辅助编码和测试。识别使用 [RapidOCR](https://github.com/RapidAI/RapidOCR)、Pillow 与 OpenCV。标识处理参考《人工智能生成合成内容标识办法》和 GB 45438—2025。样图包含 Rapidata、Wikimedia Commons 等来源，Rapidata 数据许可见 [CDLA-Permissive-2.0](frontend/CDLA-Permissive-2.0.txt)。请按具体素材来源核实再利用权限。

