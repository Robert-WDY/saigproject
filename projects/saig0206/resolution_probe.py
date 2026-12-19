"""Inference-only input resolution probe. No altered photos are saved."""
from engine import ROOT,Engine,Image,io,json,np,iou
catalog=json.loads((ROOT/'public/catalog.json').read_text('utf8'))
original=json.loads((ROOT/'public/results.json').read_text('utf8'))
def run():
    model=Engine()
    out={}
    for k,v in catalog.items():
        if v['group'] not in ['Kitchen knife','Knife']:continue
        r=original[k];w,h=r['size']
        refs=[np.array(b[1:]) for b in v['boxes'] if b[0] in ['Knife','Kitchen knife']]
        if len(refs)!=1:continue
        ref=refs[0]
        long=max((ref[2]-ref[0])*w,(ref[3]-ref[1])*h)
        if long<180:continue
        im=Image.open(ROOT/'public'/(k+'.jpg')).convert('RGB')
        out[k]={}
        for px in [0,48,16,8]:
            if px:
                buffer=io.BytesIO()
                im.resize((max(1,round(w*px/long)),max(1,round(h*px/long))),Image.Resampling.BILINEAR).save(buffer,'JPEG',quality=60)
                result=model.detect(buffer.getvalue(),'06')
            else:result=r
            out[k][str(px)]={'hit':any(iou(ref,np.asarray(d['box']))>=.5 for d in result['items']),'size':result['size']}
        if len(out)==24:break
    (ROOT/'低清复测.json').write_text(json.dumps(out,indent=1),'utf8')
    print(len(out),{a:sum(x[a]['hit'] for x in out.values()) for a in ['0','48','16','8']})
if __name__=='__main__':run()
