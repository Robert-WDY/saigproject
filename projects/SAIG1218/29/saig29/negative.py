"""Adversarial cases use an independent temporary directory, never touching supplied artwork."""
import tempfile
from build import *
from check import verify
with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
    p=Path(tmp);(p/'稿件').mkdir()
    base=['ZZ-01','test.png','44','44','3','留出单纸卡']
    def write(rows):
        with (p/'尺寸表.csv').open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows([HEADER,*rows])
    Image.new('RGB',(591,591),'green').save(p/'稿件/test.png')
    write([base]);build(p);verify(p)
    original=(p/'成品/ZZ-01.pdf').read_bytes()
    def bad(rows,reason):
        write(rows)
        try:build(p)
        except ValueError as e:print('REJECT',reason,e)
        else:raise AssertionError(reason)
        assert original==(p/'成品/ZZ-01.pdf').read_bytes()
    for field,val,reason in [(0,'../X','bad code'),(1,'missing.png','missing'),(2,'23','tiny'),(4,'0','no bleed'),(2,'45','aspect'),(5,'','material'),(1,'../尺寸表.csv','path')]:
        r=base.copy();r[field]=val;bad([r],reason)
    bad([base,base],'duplicate')
    Image.new('RGB',(590,590),'red').save(p/'稿件/test.png');bad([base],'below 300ppi')
    Image.new('RGB',(1600,800),'green').save(p/'稿件/test.png')
    write([['ZZ-02','test.png','100','50','3','卡纸']]);assert '居中扩边' in build(p)[0][-1];verify(p)
    d=pdf.open();q=d.new_page(width=500,height=250);q.draw_rect(q.rect,fill=(1,0,0));d.save(p/'稿件/test.pdf');d.close()
    write([['ZZ-03','test.pdf','100','50','3','卡纸']]);assert '居中扩边' in build(p)[0][-1];verify(p,True)
