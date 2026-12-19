"""Additional questions frozen after the first evaluation round."""
from verify import test
from pathlib import Path
import json
extra = [
    ('咱能磨蹭到下午两点再交钥匙么','checkout'),
    ('Is there somewhere I can get my shirts pressed?','laundry'),
    ('这房价里包不包早上那顿呀？','breakfast'),
    ('Where do I hop off the subway and how far is it on foot?','metro'),
    ('当初住这一片楼的都是干啥的？','history'),
    ('Does the place have anywhere to train before sunrise?','gym'),
    ('如果航班延误夜里一点才到，还有人接待吗？','late_arrival'),
    ('Can I bring my little pug along for the stay?','pets'),
    ('想出去溜一圈顺便喝杯拿铁，往哪边走？','nearby'),
    ('Do I get my security deposit back when I leave?','deposit'),
    ('前台能不能说 English 啊？','international'),
    ('I’ve locked myself out. Can someone help me get back in?','request')
]
if __name__=='__main__':
    results=[]
    for item in extra:
        r=test(item)
        results.append(r)
        print(r['q'],r['ok'],r['actual'],r['engine'])
    Path('delivery/extra.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
