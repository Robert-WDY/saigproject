import json,urllib.request,time
url='https://projects.wuduoyi.cn/saig30/api/'
def post(op,**d):
    for n in range(4):
        try:return send(op,**d)
        except urllib.error.HTTPError:raise
        except (urllib.error.URLError,ConnectionError):
            if n==3:raise
            time.sleep(0.5)
def send(op,**d):
    req=urllib.request.Request(url+op,json.dumps(d).encode(),{'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=25) as res:
        return json.load(res)
if __name__=='__main__':
    for text in ["我的小摊叫巷口印记。卖江景明信片8元，老街书签12元，汉口手账本28元。在黎黄陂路红砖墙旁，周六下午两点到晚上八点。","嗨我这摊叫猫爪铺子呀，周日中午十二点到五点在东门口摆。猫爪杯一个二十五块，还有贴纸六块一张。可以现场写名字。"]:
        print(post('draft',text=text),flush=True)
    mem={};turns=[]
    for q in ['我就揣了二十块，整点啥好？','江景那张咋卖呀','那来俩呢','再搭一个书签够不','书签不要了，换三张片儿','你们在哪块儿摆到蛮晚啊','能算便宜点不，有现货吗','我刚说预算多少来着']:
        res=post('chat',id='paper',q=q,memory=mem,recent=turns)
        print(q,res,flush=True)
        mem=res['memory']
        turns.append(dict(q=q,a=res['a']))
