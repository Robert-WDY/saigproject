"""Optional replay from an existing, licensed copy of COCO val2017. No downloads."""
from engine import ROOT,Engine,json,Path
from argparse import ArgumentParser
from score_public import stats
if __name__=='__main__':
    parser=ArgumentParser(description='在本地授权的 COCO val2017 图片目录中复测 74 张同框图。')
    parser.add_argument('directory',type=Path)
    args=parser.parse_args()
    path=ROOT/'COCO-复测.json'
    rows=json.loads(path.read_text('utf8'))
    if len(rows)!=74 or not all(i.isascii() and i.endswith('.jpg') and i[:-4].isdigit() and
            (args.directory/i).is_file() for i in rows):
        parser.error('请确认目录包含清单中全部 74 张 JPEG 图片。')
    model=Engine()
    for name,row in rows.items():
        new=model.detect((args.directory/name).read_bytes(),row['mode'])
        if new['size']!=row['result']['size']:
            raise ValueError('图像尺寸与原记录不符 '+name)
        row['result']=new
    print(stats((r,r['result']) for r in rows.values()))
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(rows,ensure_ascii=False),'utf8')
    tmp.replace(path)
