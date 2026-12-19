"""Offline image detection. Only normalized geometry and scores leave this module."""
from pathlib import Path
from time import perf_counter
from concurrent.futures import ThreadPoolExecutor
import io
import json
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
LABEL = {0:'行人',1:'非机动车',2:'机动车',3:'机动车',5:'机动车',7:'机动车',43:'疑似刀具'}
OBJECT = {0:'人',1:'自行车',2:'汽车',3:'摩托车 / 电动车待核',5:'客车',7:'货车',43:'刀具外观'}
grids, strides = [], []
for stride in (8,16,32):
    n = 640//stride
    grids.append(np.indices((n,n))[::-1].reshape(2,-1).T)
    strides.extend([stride]*(n*n))
GRID = np.vstack(grids)
S = np.array(strides)[:,None]


def iou(a,b):
    w,h = np.maximum(0,np.minimum(a[2:],b[2:])-np.maximum(a[:2],b[:2]))
    union = np.prod(a[2:]-a[:2])+np.prod(b[2:]-b[:2])-w*h
    return w*h/max(union,1e-7)


class Engine:
    def __init__(self):
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 4
        opts.inter_op_num_threads = 1
        opts.add_session_config_entry('session.intra_op.allow_spinning','0')
        self.model = ort.InferenceSession(str(ROOT/'models/yolox.onnx'),opts,providers=['CPUExecutionProvider'])
        self.pose = ort.InferenceSession(str(ROOT/'models/rtmpose-t.onnx'),opts,providers=['CPUExecutionProvider'])
        self.clip = ort.InferenceSession(str(ROOT/'models/clip.onnx'),opts,providers=['CPUExecutionProvider'])
        self.oi = ort.InferenceSession(str(ROOT/'models/yolov8s-oiv7.onnx'),opts,providers=['CPUExecutionProvider'])
        self.words = np.array(json.loads((ROOT/'models/prompts.json').read_text())['vectors'])

        self.blades=np.asarray(json.loads((ROOT/'models/blade-prompts.json').read_text())['vectors'])
        opts.intra_op_num_threads=2
        self.detector=ort.InferenceSession(str(ROOT/'models/dfine-knife.onnx'),opts,providers=['CPUExecutionProvider'])
        self.workers=ThreadPoolExecutor(3)

    def objects(self,im,labels):
        # OIV7 export uses centered letterbox RGB. Decode normalized original coordinates.
        W,H=im.size
        ratio=640/max(W,H)
        w,h=max(1,round(W*ratio)),max(1,round(H*ratio))
        x,y=(640-w)//2,(640-h)//2
        data=np.full((640,640,3),114,dtype=np.float32)
        data[y:y+h,x:x+w]=np.asarray(im.resize((w,h),Image.Resampling.BILINEAR))
        out=self.oi.run(None,{'images':data.transpose(2,0,1)[None]/255})[0][0]
        scores=out[np.array(labels)+4,:]
        hits=[]
        for k,j in zip(*np.nonzero(scores>=.14)):
            cx,cy,a,b=out[:4,j]
            box=np.clip([(cx-x-a/2)/w,(cy-y-b/2)/h,(cx-x+a/2)/w,(cy-y+b/2)/h],0,1)
            if min(box[2:]-box[:2])>0:hits.append((float(scores[k,j]),box,labels[k]))
        kept=[]
        for score,box,cls in sorted(hits,key=lambda a:-a[0]):
            if all(cls!=c or iou(box,b)<.5 for _,b,c in kept):
                kept.append((score,box,cls))
        return kept

    def mobility(self,im,items):
        W,H=im.size
        people=[p['box'] for p in items if p['cls']==0]
        targets=[d for d in items if d['cls'] in (1,3) and not d.get('skip')]
        if not targets:return
        context=self.objects(im,[42,342,583,93])
        candidates=[]
        for d in items:
            if d.get('skip') or d['cls'] not in (1,3):continue
            l,t,r,b=d['box']
            near=any(x1<r+.3*(r-l) and x2>l-.3*(r-l) and y2>t-.15*(b-t) and y1<b for x1,y1,x2,y2 in people)
            ratio=(r-l)*W/max(1,(b-t)*H)
            # Single images have no speed. Precompute only geometrically plausible candidates.
            d['screen']={'near':near,'ratio':round(ratio,2)}
            votes={k:max((s for s,box,c in context if c==k and iou(box,np.asarray(d['box']))>.4),default=0) for k in [42,342,583,93]}
            vehicle=max(votes[42],votes[342])
            d['screen'].update(vehicle=round(vehicle,3),chair=round(votes[583],3),cart=round(votes[93],3))
            if (near and .32<=ratio<=2.20 and b-t>.035) or votes[583]>.2 or votes[93]>.35:
                candidates.append(d)
            # In stills a truncated or unoccupied chair can have no person at all.
            elif not near and (not people or min(l,t,1-r,1-b)<.01) and b-t>.08:
                candidates.append(d)
        candidates=candidates[:8]
        for d in candidates:
            a,b,c,e=d['box']
            side=max((c-a)*W,(e-b)*H)*1.4
            if side<36:continue
            x=(a+c)*W/2;y=(b+e)*H/2-side*.08
            bounds=(x-side/2,y-side/2,x+side/2,y+side/2)
            crop=im.transform((224,224),Image.Transform.EXTENT,bounds,Image.Resampling.BICUBIC)
            z=(np.asarray(crop)/255-[.48145466,.4578275,.40821073])/[.26862954,.26130258,.27577711]
            vec=self.clip.run(None,{'pixel_values':z.transpose(2,0,1)[None].astype('float32')})[0][0]
            scores=self.words@(vec/np.linalg.norm(vec))
            k=int(scores.argmax())
            d['context']=['轮椅','婴儿车','自行车','摩托车','推行','手推车','汽车'][k]
            d['margin']=round(float(scores[k]-max(scores[2:5])),4)
            v=d['screen']
            if v['chair']>=.5 and v['chair']>v['vehicle'] and k in (0,1,4,5):
                d['kind']='轮椅'
                d['label']='疑似轮椅 · 待核'
            elif k in (0,1,5) and d['margin']>.008 and not (
                    v['near'] and v['vehicle']>.40 and max(v['chair'],v['cart'])<.2
                    and d['margin']<.018):
                d['kind']=d['context']
                d['label']='疑似'+d['context']+' · 待核'
            if k==4:d['label']='可能推行 · 待核'

    def predict(self,im,knife,threshold):
        w,h = im.size
        ratio = 640/max(w,h)
        nw,nh = max(1,int(w*ratio)),max(1,int(h*ratio))
        data = np.full((640,640,3),114,dtype=np.float32)
        data[:nh,:nw] = np.asarray(im.resize((nw,nh),Image.Resampling.BILINEAR))
        out = self.model.run(None, {'images':data.transpose(2,0,1)[None]})[0][0]
        classes = out[:,5:].argmax(1)
        conf = out[:,4]*out[np.arange(len(out)),5+classes]
        center = (out[:,:2]+GRID)*S
        half = np.exp(out[:,2:4])*S*.5
        boxes = np.clip(np.column_stack([center-half,center+half])/[nw,nh,nw,nh],0,1)
        use = (conf>=threshold)&np.isin(classes,[43,0] if knife else [0,1,2,3,5,7])
        indices = np.flatnonzero(use)
        keep = []
        for i in indices[np.argsort(-conf[indices])]:
            a = boxes[i]
            if min(a[2:]-a[:2])<=0: continue
            if any(iou(a,boxes[j])>.48 and (classes[i]==0)==(classes[j]==0) for j in keep): continue
            keep.append(i)
        return [(int(classes[i]),float(conf[i]),boxes[i]) for i in keep]

    def pose_data(self,im,people):
        # RTMPose top-down crops. Return only arm geometry, never facial landmarks.
        W,H=im.size
        crops=[];regions=[]
        for ix,(l,t,r,b) in enumerate(people):
            h=max((b-t)*H,(r-l)*W/.75)*1.25
            if h<60:continue
            w=h*.75
            x=(r+l)*W/2-w/2;y=(b+t)*H/2-h/2
            roi=im.transform((192,256),Image.Transform.EXTENT,(x,y,x+w,y+h),Image.Resampling.BILINEAR)
            crops.append(np.asarray(roi))
            regions.append((x,y,w,h,ix))
        if not crops:return [],{}
        a=((np.asarray(crops,dtype=np.float32)-[123.675,116.28,103.53])/[58.395,57.12,57.375]).astype('float32')
        outs=[self.pose.run(None,{'input':a[i:i+8].transpose(0,3,1,2)}) for i in range(0,len(a),8)]
        sx,sy=(np.concatenate(z) for z in zip(*outs))
        result=[];poses={}
        for i,(x,y,w,h,ix) in enumerate(regions):
            def point(j):
                return [round((x+int(sx[i,j].argmax())*w/384)/W,5),
                        round((y+int(sy[i,j].argmax())*h/512)/H,5)]
            poses[ix]={str(j):point(j) for j in range(5,17) if min(float(sx[i,j].max()),float(sy[i,j].max()))>=.35}
            for j in (9,10):
                if min(float(v[i,k].max()) for k in (j,j-2) for v in (sx,sy))<.35:continue
                wrist=point(j)
                if not all(0<=z<=1 for z in wrist):continue
                result.append(dict(person=ix,side=j,wrist=wrist,elbow=point(j-2),scale=round(h/H,5)))
        return result,poses

    def detect(self,raw,mode,threshold=None,frame=0,defer=False):
        start = perf_counter()
        with Image.open(io.BytesIO(raw),formats=['JPEG','PNG','WEBP']) as src:
            if src.width*src.height>24000000 or getattr(src,'n_frames',1)!=1:
                raise ValueError('仅支持 2400 万像素以内的静态图片')
            im = ImageOps.exif_transpose(src).convert('RGB')
        src_size = im.size
        knife = mode=='06'
        if threshold is None: threshold=.35
        found=self.predict(im,knife,.18 if knife else threshold)
        people=[b for k,s,b in found if k==0 and s>=threshold]
        arms,poses=self.pose_data(im,people) if knife or any(k in (1,3) for k,s,b in found) else ([],{})
        if knife:
            backup=[(s,b,'人物阶段交叉检查') for k,s,b in found if k==43]
            items,info=self.search(im,arms,frame,backup)
            return dict(items=items,ms=round(1000*(perf_counter()-start),1),size=list(src_size),
                        people=[p.round(5).tolist() for p in people],scan=info)
        result=[];person=0
        for k,s,b in found:
            d=dict(cls=k,kind=LABEL[k],label=OBJECT[k],score=round(s,4),box=b.round(5).tolist())
            if k==0:
                d['pose']=poses.get(person,{})
                person+=1
            result.append(d)
        if not defer:self.mobility(im,result)
        mark_riders(result)
        return dict(items=result,ms=round(1000*(perf_counter()-start),1),size=list(src_size),people=[])

    def classify(self,im,bounds):
        # CLIP compares a candidate to a fixed, documented vocabulary. Not probabilities.
        crop=im.transform((224,224),Image.Transform.EXTENT,bounds,Image.Resampling.BICUBIC)
        z=(np.asarray(crop)/255-[.48145466,.4578275,.40821073])/[.26862954,.26130258,.27577711]
        vec=self.clip.run(None,{'pixel_values':z.transpose(2,0,1)[None].astype('float32')})[0][0]
        s=self.blades@(vec/np.linalg.norm(vec))
        names=['长剑','长刀或砍刀','刀具或匕首','雨伞','自拍杆或云台','折扇','食物或签子','扫帚或手杖','普通物件']
        return dict(positive=names[s[:3].argmax()],negative=names[3+s[3:].argmax()],
                    gap=round(float(s[:3].max()-s[3:].max()),4))

    def scan_patch(self,im,region):
        source,(x,y,r,b)=region
        img=im.crop((x,y,r,b)).resize((640,640),Image.Resampling.BILINEAR)
        a=(np.asarray(img,np.float32)/255).transpose(2,0,1)[None]
        scores,boxes=self.detector.run(None,{'pixel_values':a})
        detections=[]
        for idx in np.flatnonzero(scores[0,:,1]>=.12):
            cx,cy,w,h=boxes[0,idx]
            box=np.clip([cx-w/2,cy-h/2,cx+w/2,cy+h/2],0,1)
            box=(box*[r-x,b-y,r-x,b-y]+[x,y,x,y])/list(im.size*2)
            if (box[2]-box[0])*im.width<3 or (box[3]-box[1])*im.height<3:continue
            detections.append((float(scores[0,idx,1]),box,source))
        return detections

    def search(self,im,arms,frame,backup):
        W,H=im.size
        def square(x,y,s):
            s=max(32,min(int(s),max(W,H)))
            x1=max(0,min(round(x-s/2),W-s));y1=max(0,min(round(y-s/2),H-s))
            return x1,y1,min(W,x1+s),min(H,y1+s)
        rois=[]
        for a in arms:
            v=(np.asarray(a['wrist'])-a['elbow'])*[W,H]
            point=np.asarray(a['wrist'])*[W,H]+v*.54
            if np.linalg.norm(v)>a['scale']*H*.38:continue
            s=max(96,.56*a['scale']*H,3.5*np.linalg.norm(v))
            patch=square(*point,s)
            if any(iou(np.asarray(patch),np.asarray(p))>.65 for _,p in rois):continue
            rois.append(('手腕',patch))
        regions=rois+[('全景补检',(0,0,W,H))]
        extended=[]
        if max(W,H)<850 and len(rois)<=5:
            for arm in arms:
                side=arm['scale']*H
                if not 90<=side<.8*max(W,H):continue
                v=np.asarray(arm['wrist'])-arm['elbow']
                center=(np.asarray(arm['wrist'])+v*.4)*[W,H]
                crop=square(*center,side)
                if all(iou(np.asarray(crop),np.asarray(b))<.55 for _,b in rois+extended):
                    extended.append(('手臂扩区',crop))
                if len(extended)>=3:break
        regions+=extended
        if frame%5==0 and max(W,H)>=850:
            w=round(.63*W);h=round(.63*H)
            regions += [('切片',(x,y,x+w,y+h)) for x in (0,W-w) for y in (0,H-h)]
        # Detector export has batch=1. Schedule a bounded group of full-resolution crops.
        objects=self.objects(im,[150,292,296,512,562,26,65,555,145])
        misc=[(s,b,c) for s,b,c in objects if c in [562,26,65,555,145] and s>=.3]
        independent=[(s,b,{512:'剑类',150:'匕首',292:'厨刀',296:'刀具'}[c]+'补检') for s,b,c in objects if c in [150,292,296,512] and s>=.24]
        predictions=self.workers.map(lambda q:self.scan_patch(im,q),regions)
        raw=sorted([x for batch in predictions for x in batch]+backup+independent,key=lambda a:-a[0])
        kept=[];checked=[];rejected=0
        for score,box,source in raw:
            if any(iou(box,p)>.38 for p in checked):continue
            if len(checked)>=10:break
            l,t,r,b=box*[W,H,W,H]
            def dist(arm):
                x,y=np.asarray(arm['wrist'])*[W,H]
                return np.hypot(max(0,l-x,x-r),max(0,t-y,y-b))/max(32,arm['scale']*H)
            arm=min(arms,key=dist) if arms else None
            if arm and dist(arm)>.075:arm=None
            secondary=source=='人物阶段交叉检查'
            if score<.5 and secondary and not arm:continue
            if score<.22 and not arm:continue
            checked.append(box)
            comp=self.classify(im,square((l+r)/2,(t+b)/2,1.36*max(r-l,b-t)))
            gap=comp['gap']
            def overlaps(other):
                left,top,right,bottom=other
                x,y,z,q=box
                return max(0,min(z,right)-max(x,left))*max(0,min(q,bottom)-max(y,top))/((z-x)*(q-y))
            competitor=max((s for s,b,c in misc if overlaps(b)>.5),default=0)
            comp['otherBox']=round(competitor,4)
            supported=any(iou(b,box)>.32 for s,b,_ in independent) and source in ['手腕','全景补检','切片','人物阶段交叉检查']
            veto=(competitor>.3 and gap<.04) or (gap<-.012 and comp['negative'] in ['雨伞','自拍杆或云台','折扇','扫帚或手杖'])
            # Single uncorroborated wide close-ups confuse the specialist, e.g. fans.
            large=max((r-l)/W,(b-t)/H)>.45
            isolated=not arm and not supported and not secondary
            if isolated and source in ('切片','全景补检') and large and gap<.025:
                veto=True
            if not supported and source in ('切片','手腕','手臂扩区') and gap<.012:
                veto=True
            if veto or gap<-.035 or (not supported and not secondary and (
                  score<.5 and gap<.025 or score>=.5 and gap<0 and source in ['切片','手腕'])):
                rejected+=1;continue
            kept.append(dict(cls=43,kind='疑似刀具',label=comp['positive'],box=box.round(5).tolist(),
                             score=round(score,4),source=source,arm=arm,weak=score<.5,contrast=comp))
        # A high-margin semantic clue is a review region, never a localized blade detection.
        hint=None
        if not kept:
            comp=self.classify(im,(0,0,W,H))
            if comp['positive']=='长剑' and comp['gap']>.045:hint=comp
        return kept,dict(hands=len(arms),patches=len(rois),regions=[list(b) for _,b in rois],extra=len(extended),tiles=len(regions)-len(rois)-len(extended)-1,rejected=rejected,hint=hint)


def mark_riders(items):
    # Assistive devices must not turn the people around them into cyclists.
    bikes=[d['box'] for d in items if d['cls'] in (1,3) and d['kind'] in ('机动车','非机动车')]
    for d in items:
        if d['cls']!=0:continue
        b=d['box'];x,y=(b[0]+b[2])/2,b[3]
        d['kind']='骑行者' if any(a[0]<x<a[2] and a[1]+.25*(a[3]-a[1])<y<=a[3]+.03
                                and b[1]<a[1] for a in bikes) else '行人'


