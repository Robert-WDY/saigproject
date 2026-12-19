# 陶仙居语音账本

Windows 10/11 x64 完整解压到可读路径，双击 启动账本.cmd。保持控制台打开，用 Edge 或 Chrome 访问 http://127.0.0.1:18218/ 。演示步骤在一页说明中。演示账本刷新会重置，真实记录前须在「店主账户」里创建自己的空白账本。演示用时切勿输入真实顾客信息。录音示例在 tests 下，1.wav 至 10.wav 可直接导入。

- 运行时自带 Python 3.11、NumPy、sherpa-onnx、SenseVoiceSmall 和本地 SVG 图标。保留相应许可文件。runtime/Lib 中的 pyc 为随嵌入式 Python 发布的标准库字节码，是离线运行所需文件。
- 不联网取天气。用当地天气预报手选。查错时先看识别原文，再核对收支方向、品名、数量和总额。如果浏览器不支持麦克风或未授权，可导入 WAV 或用文字录入。
- 复测和限制详见审计。固定日期的 30 天模拟流水见 CSV。首次语音测评要按各轮版本看，单看 frozen.json 会混淆原始基线和第二、第三轮上场版本。
- 开发复测另需 Node、Python 和 Playwright Chromium。已安装时可在项目根目录执行以下命令。测试不要求真人录音。扩展评测按原始 PCM 直送离线识别器，浏览器另走音频解码与重采样。用已有 WAV 可直接复现，无需重合成。

```powershell
.\runtime\python.exe -B tests/recognize.py
foreach ($n in 'blind','holdout','verify','regression') {
    .\runtime\python.exe -B tests/extra.py $n
    node tests/score.cjs $n
}
python tests/generate.py
python tests/run.py
```

运行 tests/run.py 前关闭同端口账本，确保 Node 能找到 playwright，或通过 NODE_PATH 指向已安装模块。BROWSER_EXE 可指向 Chromium 可执行文件。测试会启动并关闭临时账本服务，使用隔离浏览器上下文，不读取店主已有账户。
