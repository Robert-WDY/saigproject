"""Export the searchable subset, with original media and per-image credits."""
import json,zipfile,hashlib
from pathlib import Path
from search import sample,BASE
from clues import initial_data
path=BASE.parent/'SAIG-09-寻帧-200张样本.zip'
rows=sample()+initial_data()
assert len({r['sha256'] for r in rows})==200
with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=2) as z:
    index=[]
    for r in rows:
        ext='.jpg' if r['raw'][:2]==b'\xff\xd8' else '.png'
        f='images/'+r['id']+ext
        z.writestr(f,r['raw'])
        index.append(dict(file=f,sha256=r['sha256'],camera=r['camera'],time=r['time'],
                          source=r.get('source','AI 合成'),credit=r.get('credit'),
                          category=r['fields']['category'],caption=r['fields']['semantic_caption'],
                          terms=r['fields']['search_terms'],subset=r.get('subset','sample')))
    z.writestr('index.json',json.dumps(index,ensure_ascii=False,indent=2))
    z.write(BASE/'carla/LICENSE','IPL-CARLA-Apache-2.0.txt')
    z.writestr('说明.txt','''寻帧演示图库 · 200 张
只有 sequence 的 28 张为 7 组四机位模拟序列，其他样本为独立对照。时间与机位均为模拟值。
sample 和 sequence 为 AI 合成图。描述由模型辅助生成，部分已校对，可能有误。
90 张 COCO 2017 验证集图片，原始 JPEG 保留。作者、标题、原图页及 CC BY 2.0 许可见 index.json 的 credit。
来源 https://cocodataset.org/ 及 https://huggingface.co/datasets/merve/coco
50 张 IPL-CARLA 道路模拟原图，来源 https://huggingface.co/datasets/isp-uv-es/IPL-CARLA-dataset
原图使用 Apache 2.0，附许可文件。模拟数据仅供检索复核演示。'''.encode('utf-8-sig'))
with zipfile.ZipFile(path) as z:
    assert len(index)==200 and all(hashlib.sha256(z.read(item['file'])).hexdigest()==item['sha256'] for item in index)
print(path,path.stat().st_size)
