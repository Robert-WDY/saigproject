# 运行环境与素材来源

## 门店演示

- 菜品、价格、数量、评价、会员、昵称、流水和渠道情景都是本项目的模拟数据。美团、饿了么名称用于指示模拟场景。页面没有接入两家的商户系统。
- 菜品插画来自本仓库的扫码点单项目。鱼籽炸酱面产品图、A2 海报、原菜单与六幅图文来自本仓库的陶仙居图文项目，相关 AI 图已标注。下载素材里的印刷版是原始样稿。改价请从门店工作台重新打印。
- 记账解析与合成示例录音来自本仓库的第 18 题。回复词库和模拟评价来自第 19 题。
- 图标使用 Lucide。许可见 static/lucide-LICENSE.txt。二维码生成采用 Kazuhiko Arase 的 QRCode for JavaScript，MIT 许可保存在 static/qr.js。扫描使用 jsQR，许可见 static/jsQR-LICENSE.txt。

## Windows 免安装版

- 本地语音模型为 Alibaba Group / FunAudioLLM 的 [SenseVoiceSmall](https://github.com/FunAudioLLM/SenseVoice)，使用 csukuangfj 发布的 [sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17) 量化版。model/model.int8.onnx 和 model/tokens.txt 沿用原文件。版权归 Alibaba Group，FunASR Model Open Source License Agreement 1.1 随附在 model/LICENSE。
- 随包保留 CPython 3.11.9、NumPy 2.2.6、sherpa-onnx 与 sherpa-onnx-core 1.12.39、aiohttp、Pillow 及依赖的发行元数据与随附许可。嵌入版的 Python 模块搜索目录增加了应用所在目录。无须下载模型。
- 独立的公网服务仅使用项目站的语音识别入口。公网识别会传输本次语音到项目站，录音不作为门店数据写入数据库。请使用样例或不含个人信息的模拟内容。

## 第二轮菜品图

static/dishes 中的 WebP 来自本工作区的「陶仙居单品图」。素材包含生成或美化的菜品示意图，仅作为本次模拟店的示例。未打包原始照片或对话。


## 12 月 19 日海报与菜单

门头与鱼籽面实拍参考取自本项目 saig20/.build/photo-check.jpg 中的图片，来源为高德门店相册 https://www.amap.com/place/B001B0BBCP ，仅用于模拟演示。门头示例使用实拍原图拼入模型生成的标题条。两款活动样张使用示例菜品图作为参考生成。实际商业投放前应另行确认素材授权、时间、活动及价格。
