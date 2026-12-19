from main import make,ROOT,pdf,verify
import csv,tempfile
from pathlib import Path
def inspect(root,theme):
    paths=list((root/'图案').glob('*.pdf'))+list((root/'稿件').glob('*.pdf'))+list((root/'成品').glob('*.pdf'))
    assert len(paths)==21
    colors=[]
    for path in paths:
        with pdf.open(path) as doc:
            p=doc[0];text=p.get_text(clip=p.trimbox)
            assert 'AI 生成' in text and theme in text,(path,text)
            if path.parent.name=='图案':colors.append(p.get_drawings()[0]['fill'])
            if path.parent.name=='成品':
                width,height,b={'PC':(148,100,3),'MG':(65,65,3),'BG':(240,260,5)}[path.stem[-2:]]
                t=p.trimbox;bleed=p.bleedbox
                obs=[t.width,t.height,bleed.width,bleed.height]
                assert all(abs(a*25.4/72-e)<.01 for a,e in zip(obs,[width,height,width+b*2,height+b*2]))
    with (root/'素材来源.csv').open(encoding='utf-8-sig') as f:
        rows=list(csv.DictReader(f));assert len(rows)==12
        assert len({r['文件'] for r in rows})==12
        assert all((root/r['文件']).is_file() and r['主题']==theme and 'AI' in r['标识'] for r in rows)
    print('PASS',theme,'21 labels, nine size targets, 12 sources')
    return set(colors)
if __name__=='__main__':
    verify(ROOT,True)
    base=inspect(ROOT,'黎黄陂路')
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        d=Path(tmp)
        make('巴公房子',d)
        assert not inspect(d,'巴公房子').intersection(base)
        make('码头日暮',d)
        assert not inspect(d,'码头日暮').intersection(base)
        with pdf.open(d/'成品'/'HK-2-MG.pdf') as f:
            pg=f[0]
            # leave-out: invalidate one crop box, keep all source CSV unchanged
            pg.set_trimbox(pg.trimbox+(-2,0,0,0))
            altered=f.tobytes()
        (d/'成品'/'HK-2-MG.pdf').write_bytes(altered)
        try:verify(d,True)
        except AssertionError:print('PASS rejected displaced trim')
        else:raise AssertionError('bad crop accepted')
        for bad in ['=bad','../../path','超'*13,' ']:
            try:make(bad,d)
            except ValueError:pass
            else:raise AssertionError(bad)
        print('PASS four invalid themes')
