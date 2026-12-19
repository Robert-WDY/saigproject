import hashlib, json, math, re, time, unicodedata
from collections import Counter
from pathlib import Path
from multi.contracts import Candidate, Provenance
from multi.fusion import weighted_rrf, dedupe_refill
from multi.text import keyword_terms, metadata_matches
from multi.image_fields import _semantic_text
from subjects import bare, PEOPLE, person_intent, person_match, subject as visible_subject, index_text, preferred_categories, related_query

BASE = Path(__file__).resolve().parent
SYNONYMS = [
    ('双肩背包|双肩包|背囊|书包','背包'), ('拉杆箱|旅行箱|皮箱|行李包','行李箱'),
    ('小轿车|轿车|小汽车','汽车'),('单车|脚踏车','自行车'), ('电瓶车|电动摩托车','电动车'),
    ('连帽衫|帽衫','卫衣'),('夹克衫?|外衣|冲锋衣|大衣|上衣','外套'),('白衬衣','白衬衫'),
    ('婴儿推车|婴儿手推车|儿童推车|宝宝车|童车','婴儿车'),('马甲|背心','背心'),
    ('安全帽|施工帽','头盔'), ('纸板箱|纸盒|快递箱','纸箱'),('斑马线|人行横道','斑马线'),
    ('小狗|狗狗|宠物狗|犬','狗'),('雨伞|阳伞|遮阳伞','伞'),('橘','橙'),('棕|咖啡色','褐'),
    ('粉红','粉'),('深蓝|浅蓝|天蓝|藏蓝','蓝'),('银灰','银'),('厢式货车','面包车'),
    ('拉杆行李箱','行李箱'),('石阶|楼梯|石梯','台阶'),('遛狗|牵狗','狗'),
    ('小([红橙黄绿青蓝紫白灰黑粉褐银金])车',r'\1自行车'),
    ('小货车|厢式车|小面包','面包车'),('两轮车','电动车'),
    ('电热水壶|烧水壶|电茶壶','电水壶'),('跑鞋|球鞋','运动鞋'),('耳麦|头戴式耳机','耳机'),
    ('照相机|单反相机','相机'),('铁锤|榔头|羊角锤','锤子'),('马克杯|陶瓷杯','杯子'),
    ('([红橙黄绿青蓝紫白灰黑粉褐银金])色?包(?!装)',r'\1背包'),
    ('颜色|色的?|着|一个|一件|一条|一只|一把|一辆',''),
]
OBJECTS='背包 外套 裤子 短裤 伞 手提包 手袋 挎包 帽子 头盔 雨衣 行李箱 纸箱 狗 猫 台阶 斑马线 自行车 汽车 面包车 卡车 摩托车 电动车 婴儿车 卫衣 衬衫 短袖 连衣裙 长裙 背心 鞋 路锥 树 木椅 眼镜 口罩 手机 外卖箱 毛衣 公园 牛仔 站台 高铁 反光 透明'.split()
COLORS='红橙黄绿青蓝紫白灰黑粉褐银金'
OBJECTS.extend('相机 镜头 摄影 电脑 笔记本 键盘 耳机 运动鞋 鞋带 水壶 咖啡 杯子 饮料 盘子 碗 锤子 钉子 木板 榨汁器 橙子 水果 胶带 封口 泡沫 书本 台灯 玩具 桌子 手表 花瓶 沙发 餐桌 冰箱 空调 电扇 音箱 台灯 雪山'.split())

def simple_subject(query,docs):
    """A short subject can match several pictures, even if the model picks one representative."""
    phrase=re.sub(r'^(?:帮我|给我|想要|想看|找找|找|看看|一些|有关|关于|所有|类似的)+','',query)
    phrase=re.sub(r'(?:的)?(?:相关|类似)?(?:图片|照片|素材|画面|图)$','',phrase)
    color=phrase[:1] if len(phrase)>2 and phrase[0] in COLORS and phrase not in OBJECTS else ''
    noun=phrase[len(color):]
    if not 2<=len(noun)<=6 or not any(noun in words for words,_ in docs.values()):
        return []
    return [key for key,(words,tags) in docs.items() if noun in words and (not color or color in tags)]
def clean(s):
    for pattern, word in SYNONYMS:
        s=re.sub(pattern,word,s)
    return s

def features(s):
    tags={w for w in OBJECTS if w in s}
    for c in COLORS:
        if c in s:
            tags.add(c)
            for noun in (w for w in OBJECTS if w in s):
                if re.search(c+r'[^，。、和与穿背拿提撑拉骑戴推抱'+COLORS+r']{0,3}'+noun,s):
                    tags.add(c+noun)
    return tags

def minutes(s):
    if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',s):
        raise ValueError('时间格式应为 00:00 至 23:59')
    return int(s[:2])*60+int(s[3:])

def clock(n):
    return f'{n//60:02}:{n%60:02}'

STAMP=r'(上午|下午|早上|晚上|中午|凌晨)?([0-9]{1,2})(?:点|时|:)(半|[0-9]{1,2}分?)?'
def parse_query(q, camera='', start='', end=''):
    s=re.sub(r'\s+','',unicodedata.normalize('NFKC',q)).strip()
    lo,hi=minutes(start or '00:00'),minutes(end or '23:59')
    if camera and camera not in list('ABCD'):raise ValueError('机位无效')
    cams=re.findall(r'([A-Da-d])(?:号)?(?:机位|摄像头|镜头|号机)',s)
    for c in cams:
        if camera and camera!=c.upper():raise ValueError('句中机位与筛选冲突')
        camera=c.upper()
    s=re.sub(r'[A-Da-d](?:号)?(?:机位|摄像头|镜头|号机)','',s)
    def number(m):
        a,_,b=m[0].partition('十')
        return str((int(a or 1)*10+int(b or 0)) if '十' in m[0] else int(a))
    s=re.sub(r'[零一二两三四五六七八九十]+(?=[点时])',
             lambda m: m[0].translate(str.maketrans('零一二两三四五六七八九','01223456789')),s)
    s=re.sub(r'\d?十\d?(?=[点时])',number,s)
    period=''
    def convert(m):
        nonlocal period
        period=m[1] or period
        h=int(m[2])
        minute=30 if m[3]=='半' else int((m[3] or '0').rstrip('分'))
        if period in ('下午','晚上','中午') and h<12:h+=12
        if period in ('凌晨','上午') and h==12:h=0
        if h>23 or minute>59:raise ValueError('请核对句中时间')
        return h*60+minute
    matches=list(re.finditer(STAMP,s))
    if len(matches)==2 and re.fullmatch(r'(?:至|到|[-~—])',s[matches[0].end():matches[1].start()]):
        lo=max(lo,convert(matches[0]))
        hi=min(hi,convert(matches[1]))
        s=s[:matches[0].start()]+s[matches[1].end():]
    elif matches:
        if len(matches)>1:raise ValueError('请用「15:00 到 17:30」表示时段')
        m=matches[0]
        n=convert(m)
        t=s[m.end():]
        if t.startswith(('以后','之后','后','起')):lo=max(lo,n)
        elif t.startswith(('之前','以前','前')):hi=min(hi,n)
        else:lo,hi=max(lo,n),min(hi,n)
        s=s[:m.start()]+re.sub(r'^(?:以|之)?[前后起]','',t)
    else:
        for name,a,b in [('上午',0,719),('下午',720,1079),('晚上',1080,1439)]:
            if name in s:
                lo,hi=max(lo,a),min(hi,b)
                s=s.replace(name,'')
    if lo>hi:raise ValueError('时间范围没有交集，请调整筛选')
    return s.strip('，、。的 '),camera,lo,hi

def sample():
    rows=json.loads((BASE/'index.json').read_text('utf8'))
    for r in rows:
        raw=(BASE/'sample'/(r['id']+'.png')).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=r['sha256']:raise ValueError('样图库变化，请重新建库')
        r['raw']=raw
    return rows

def search(rows,q='',camera='',start='',end='',category='',semantic=False,fast_encoder=False):
    t=time.perf_counter()
    text,cam,lo,hi=parse_query(q,camera,start,end)
    filters={'minute':{'gte':lo,'lte':hi}}
    if cam:filters['camera']=cam
    pool=[r for r in rows if metadata_matches({'metadata':{'camera':r['camera'],'minute':minutes(r['time'])}},filters)]
    if category:
        pool=[r for r in pool if r['fields']['category']==category]
    intent=person_intent(text)
    if intent:
        pool=[r for r in pool if person_match(visible_subject(r),intent)]
        if re.fullmatch(PEOPLE,bare(text)):
            text='行人' if intent=='walking' else '人物'
    excluded=set()
    def exclude(m):
        attrs=features(clean(m[1]))
        excluded.update(a for a in attrs if a not in COLORS and not any(a!=b and b.endswith(a) for b in attrs))
        return ''
    query=clean(re.sub(r'(?:不要|别拿|排除|不含|不带|不是)([^，。、,]+)',exclude,text))
    expanded_query=clean(related_query(query)) if fast_encoder else query
    terms,attrs=keyword_terms(expanded_query),features(expanded_query)
    docs={}
    for r in pool:
        f=r['fields']
        desc=clean(index_text(f))
        docs[r['id']]=(keyword_terms(desc),features(desc))
    df=Counter(w for words,_ in docs.values() for w in words)
    weights={w:a*math.log(1+(len(pool)+.5)/(df[w]+.5)) for w,a in terms.items()}
    runs={'caption':[],'attribute':[]}
    clues={}
    for r in pool:
        key=r['id']
        words,tags=docs[key]
        lexical=sum(weights[w] for w in sorted(terms.keys() & words.keys()))
        shared=attrs & tags
        if excluded & tags:
            continue
        if query and query not in COLORS and not shared-set(COLORS) and not lexical:
            shared=set()
        attr=sum(5 if len(w)>1 and w[0] in COLORS else (0.45 if w in COLORS else 2) for w in sorted(shared))
        clues[key]=[w for w in sorted(shared,key=lambda w:(-len(w),w))
                    if not any(w!=x and w in x for x in shared) and w not in COLORS][:3]
        for channel,score in [('caption',lexical if text else 1),('attribute',attr)]:
            if score>0:
                runs[channel].append(Candidate(key,key,'image',score=score,provenance=Provenance('nonvideo',canonical_id=r['sha256'])))
    for hits in runs.values(): hits.sort(key=lambda c:(-c.score,c.node_id))
    ranked=weighted_rrf(runs,k=8,channel_weights={'caption':1,'attribute':1.3})
    mode='快速匹配' if text else '浏览'
    if text and semantic and pool:
        from vision import semantic_order,expand_subjects
        by_id={r['id']:r for r in pool}
        # Retain the full pool, including entries with zero lexical overlap.
        keys=list(dict.fromkeys([c.node_id for c in ranked]+list(by_id)))
        try:
            if fast_encoder:
                from embedding import semantic_scores
                ordered=list(semantic_scores(text,[by_id[k] for k in keys]))
            else:
                ordered=semantic_order(text,[by_id[k] for k in keys])
            subject=simple_subject(query,docs) if not excluded else []
            backfill=[]
            if not ordered and not excluded:
                backfill=[c.node_id for c in ranked if len(clues.get(c.node_id,[]))>=2
                          and 'caption' in c.ranks and 'attribute' in c.ranks][:2]
            if not subject and not backfill and not excluded and (not ordered or not clues.get(ordered[0])):
                expanded=[] if fast_encoder else expand_subjects(text)
                for term in expanded:
                    noun=clean(term)
                    if len(noun)<2:continue
                    for k in keys:
                        if noun in docs[k][0]:
                            backfill.append(k)
        except (OSError,ValueError,RuntimeError,ImportError,MemoryError):
            mode='语义不可用，已切换快速匹配'
        else:
            mode='语义检索'
            if subject:
                ordered=list(dict.fromkeys([k for k in ordered if k in subject]+subject))
            elif backfill:
                mode='语义检索 · 补充匹配'
                ordered=list(dict.fromkeys(backfill+ordered))
            elif ordered:
                # Strong matches can stand alone. Avoid padding with ungrounded tail results.
                supported={c.node_id for group in runs.values() for c in group}
                ordered=[ordered[0]]+[k for k in ordered[1:] if k in supported]
                # The caption may mention what a tool is used for even when it sits idle.
                # Prefer actual operation for action requests, and vice versa.
                preferred=preferred_categories(text)
                if re.search('静物|静置|摆放|平放|无人|没人|摆在|没有人|单品|商品图',text):
                    preferred=('物品','商品')
                elif re.search('正在|双手|用.{1,10}(?:将|把|往|向|给|敲|切|压|拧|打|倒|夹|封)|操作过程|使用过程|演示如何',text):
                    preferred=('动作',)
                if preferred and by_id[ordered[0]]['fields']['category'] not in preferred:
                    reference=docs[ordered[0]][1]-set(COLORS)
                    aligned=[c.node_id for c in ranked if by_id[c.node_id]['fields']['category'] in preferred
                             and reference & docs[c.node_id][1] and 'caption' in c.ranks and clues.get(c.node_id)]
                    if aligned:
                        ordered=list(dict.fromkeys(aligned[:2]+[k for k in ordered
                            if by_id[k]['fields']['category'] in preferred]))
            if fast_encoder and not excluded:
                preferred=preferred_categories(text)
                aligned=[c.node_id for c in ranked if by_id[c.node_id]['fields']['category'] in preferred
                         and 'caption' in c.ranks and 'attribute' in c.ranks]
                ordered=list(dict.fromkeys(aligned[:2]+ordered))
            runs['semantic']=[Candidate(k,k,'image',provenance=Provenance('nonvideo',canonical_id=by_id[k]['sha256'])) for k in ordered]
            # Explicit colour + object evidence should not be overruled by a broad vector match.
            bound_colors=any(len(w)>1 and w[0] in COLORS and w not in OBJECTS for w in attrs)
            weights={'caption':2,'attribute':4,'semantic':3} if fast_encoder and bound_colors and not preferred_categories(text) else {'caption':1,'attribute':1,'semantic':8}
            ranked=weighted_rrf(runs,k=4,channel_weights=weights)
            ranked=[c for c in ranked if c.node_id in ordered]
    selected=dedupe_refill(ranked,required_count=5,final_top_k=5)
    for c in selected:
        if not clues.get(c.node_id):
            clues[c.node_id]=sorted(docs[c.node_id][1]-set(COLORS),key=lambda w:(-len(w),w))[:2]
    return dict(ids=[c.node_id for c in selected],clues={c.node_id:clues.get(c.node_id,[]) for c in selected},mode=mode,
                eligible=len(pool),start=clock(lo),end=clock(hi),camera=cam,
                raw={k:[c.node_id for c in v] for k,v in runs.items()},fused=[c.node_id for c in ranked],
                ms=round((time.perf_counter()-t)*1000,2))
