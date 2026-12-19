"""Pack a portable, read-only Windows CPU sample library without the large import model."""
import zipfile,tarfile,subprocess,sys
from pathlib import Path
base=Path(__file__).resolve().parent
root=base.parent
out=root/'SAIG-09-寻帧-200张混合检索离线版.zip'
subprocess.run([sys.executable,str(root/'deploy/public-projects/saig09/bundle.py')],check=True)
allow=('numpy','numpy.libs','onnxruntime','tokenizers','flatbuffers','google','packaging')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
    with tarfile.open(root/'state/saig09-cloud/code.tar.gz') as tar:
        for f in tar.getmembers():
            if f.name in ('cloud.py','gate.html'):continue
            data=tar.extractfile(f).read()
            if f.name.endswith('.html'):
                s=data.decode().replace('/saig09/','/').replace('云端演示','本机离线').replace('云端只提供演示样图。请勿输入真实案情或个人信息。图片导入请使用本机版。','本包离线检索 200 张演示图。导入新图请使用含视觉模型的完整版。')
                s=s.replace('href="/gallery"','href="/"').replace('href="/">返回全库','href="/clues">返回全库')
                data=s.encode()
            elif f.name=='server.py':
                s=data.decode().replace("if self.path=='/add':return self.reply(add(data))","if self.path in ('/add','/clear'):return self.reply({},status=404)")
                data=s.encode()
            z.writestr(f.name,data)
    for folder in ('runtime','encoder','sample','carla','sequence','thumb','coco'):
        for f in (base/folder).rglob('*'):
            rel=f.relative_to(base)
            if not f.is_file() or '__pycache__' in rel.parts or rel.suffix=='.pyc':continue
            if 'site-packages' in rel.parts:
                name=rel.parts[3]
                if name not in allow and not (name.endswith('.dist-info') and name.split('-')[0] in allow+('protobuf',)):continue
            z.write(f,rel.as_posix())
    z.write(base/'启动口述找图.cmd','启动寻帧.cmd')
    z.write(base/'check_hybrid.py','check_hybrid.py')
    z.writestr('使用说明.txt','''寻帧 · Windows 64 位 CPU 离线版
请先完整解压，再双击“启动寻帧.cmd”。保留终端，浏览器会自动打开本机页面。关闭终端即可停止服务。
支持 200 张演示样图的全文、语义和属性匹配。输入新主题如“茶壶”再输入“人”会更换主题。追加条件可用“在结果中找”，或直接输入“排除外卖员”等追问。模拟时刻和机位不代表真实事件。
首次加载用本地模型建立索引，无需登录或访问互联网。轻量包不导入新图片，不含大型图像理解模型。
示例图片包括 60 张 AI 合成图，50 张 IPL-CARLA 道路图及 90 张 COCO 验证集图片。署名见 public.json 及图片详情。缩略图仅做尺寸调整和压缩。
https://huggingface.co/datasets/isp-uv-es/IPL-CARLA-dataset
https://huggingface.co/datasets/merve/coco
文本向量模型 BAAI/bge-small-zh-v1.5，ONNX 量化版 Xenova/bge-small-zh-v1.5
https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781
'''.encode('utf-8-sig'))
print(out,out.stat().st_size)
