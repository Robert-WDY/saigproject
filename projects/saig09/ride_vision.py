"""Describe visible objects only. No identities or track labels."""
import json
from vision import load, lock, decode, BASE

PROMPT='''看图，按顺序用中文写五项观察值，用竖线分隔。只写颜色词，白和米白、深蓝和黑色请仔细区分。不存在写无，看不清写未知。
骑车人外套颜色|电动车车身颜色|前车筐里的塑料袋颜色|头盔颜色|车尾方形外卖箱颜色
不要输出身份、文字、号码或解释。'''

def observe(image):
    with lock:
        torch,proc,model=load()
        image=image.copy()
        image.thumbnail((640,640))
        msg=[{'role':'user','content':[{'type':'image','image':image},{'type':'text','text':PROMPT}]}]
        with torch.inference_mode():
            x=proc.apply_chat_template(msg,tokenize=True,add_generation_prompt=True,
                 return_dict=True,return_tensors='pt').to(model.device)
            y=model.generate(**x,max_new_tokens=50,do_sample=False)
            return proc.tokenizer.decode(y[0,x.input_ids.shape[1]:],skip_special_tokens=True).strip()

if __name__=='__main__':
    out={}
    for f in sorted((BASE/'sequence').glob('*.png'))[:16]:
        out[f.name]=observe(decode(f.read_bytes()))
        print(f.name,out[f.name],flush=True)
    (BASE/'proof'/'raw_observations.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),'utf8')
