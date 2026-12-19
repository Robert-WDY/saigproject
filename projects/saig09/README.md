# T01-09 寻帧一句话查图

寻帧把零散描述整理成可核对的时间、机位和物件线索。每轮都能查看条件、撤销或继续缩小范围，原图与来源清单一起交给复核人员。

## 运行与验证

在此目录使用 Python 3.13，安装 Pillow、numpy、onnxruntime、tokenizers。将随参赛材料提供的图库资源压缩包解压至当前目录，保留 sample、sequence、carla、coco、thumb、encoder 的层级。执行 `python server.py --clues`。本地完整交付版可直接运行「启动口述找图.cmd」。导入新图另需 requirements.txt、model 目录的 Qwen3-VL-2B-Instruct 权重和相应硬件。线上入口只使用内置样本，禁传真实监控。

- 前端 clues.html 负责逐轮条件和后台查询面板，index.html 提供综合检索。
- 后端 server.py 接收检索与导出请求，clues.py 解析时间与属性，embedding.py 补充语义排序。public_site.py 提供只读图库入口。
- index.json、frames.json、public.json 保存图片索引。图片哈希在读入时校验。时间和机位为模拟值。
- 复测可以从接报示例开始，追加「排除外卖员」，核对 8 张变为 4 张，导出并查看复核清单。仅按可见配送箱筛选，不能据此判定职业或身份。

## 技术与来源

中文检索采用 [BGE-small-zh-v1.5](https://huggingface.co/Xenova/bge-small-zh-v1.5) 和 ONNX Runtime。部分建库描述由 [Qwen3-VL](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct) 辅助生成，可能有误。样本包含 60 张 AI 合成图、50 张 [IPL-CARLA](https://huggingface.co/datasets/isp-uv-es/IPL-CARLA-dataset) 道路图及 90 张 COCO 非人物对照图。道路图按 Apache 2.0 保留许可，COCO 逐图作者与 CC BY 2.0 许可见 public.json。

开发与测试由 OpenAI Codex 辅助完成。实机视频、交互入口及前后台截图随导师席材料单独交付，素材仅供验收。
