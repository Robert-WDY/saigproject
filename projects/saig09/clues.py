"""Single-day, offline appearance retrieval. No correspondence IDs in the index."""
import hashlib, json, re, time, unicodedata
from search import BASE, minutes, clock, parse_query, clean, keyword_terms
from functools import lru_cache
from subjects import active_turns, bare, PEOPLE, person_intent, subject, person_match, index_text, related_query, named_objects, preferred_categories

@lru_cache(1024)
def lexical_index(text):
    content=clean(text)
    return content, keyword_terms(content)

PLACES=dict(zip('ABCD',('小区门口','路口斑马线','公园围栏','沿河步道')))
C=r'深蓝|藏青|藏蓝|海军蓝|浅蓝|天蓝|蓝黑|黑灰|灰黑|深灰|浅灰|米白|灰白|乳白|奶白|象牙白|银灰|深色|暗色|浅色|黑|灰|白|蓝|红|黄|绿|橙|紫|粉|棕'
NEAR=[{'深蓝','黑','深灰','藏蓝','深色'},{'深灰','灰','黑'},{'浅色','浅灰','米白','白','灰'},{'蓝','深蓝','浅蓝'},{'黄','橙'}]
STYLE=[{'夹克','外套','连帽夹克','冲锋衣','卫衣','连帽衫','短款外套'},{'风衣','大衣','长款大衣','长款外套','外套'}]
NAMES={'coat':'上衣','bike':'车身','bag':'前筐袋子','helmet':'头盔','box':'配送箱','style':'款式'}
ITEMS={'pack':'背包','case':'行李箱','cycle':'自行车','pram':'婴儿车'}
NAMES.update(ITEMS)
def objects(text):
    s=clean(text).replace('共享自行车','自行车').replace('婴儿推车','婴儿车')
    s=re.sub('电动自行车','电动车',s)
    result={}
    for key,noun in ITEMS.items():
        if noun not in s:continue
        m=re.search('('+C+')'+r'(?:色)?(?:的|小|大|硬壳|拉杆|共享|折叠|双肩|一个|一辆){0,5}'+noun,s)
        result[key]=color(m[1]) if m else '有'
    return result
BIKE=r'电动自行车|电动车|电瓶车|电驴子?|小电驴|电摩|电单车|电动摩托车|电动两轮车|电动踏板车'
def color(word):
    s=word.removesuffix('色') if word not in ('深色','暗色','浅色') else word
    for vals,k in [('藏青 藏蓝 海军蓝 蓝黑','深蓝'),('天蓝','浅蓝'),('黑灰 灰黑','深灰'),
                   ('灰白 银灰','浅灰'),('奶白 象牙白 乳白','米白'),('暗色','深色')]:
        if s in vals.split():return k
    return s

def similarity(a,b,slot):
    if a==b:return 1.
    if not a or not b or '未知' in (a,b):return 0
    if a=='无' or b=='无':return -1.
    if any(a in g and b in g for g in (STYLE if slot=='style' else NEAR)):return .74
    return -.85

def unpack(raw,caption):
    """Live visual observations may be uncertain. An ambiguous rear seat is never an exclusion."""
    vals=re.split(r'[|｜]',raw)
    if len(vals)!=5:return {}
    x={}
    for k,v in zip(('coat','bike','bag','helmet','box'),vals):
        m=re.search(C,v)
        if m:x[k]=color(m[0])
        elif v.strip()=='无':x[k]='无'
    if x.get('box') not in ('无',None) and not re.search('配送箱|外卖箱|保温箱|方形.*箱|货箱',caption):
        x.pop('box')
    return x

def initial_data():
    rows=[]
    files=['frames.json','public.json']
    for d in [item for f in files for item in json.loads((BASE/f).read_text('utf8'))]:
        raw=(BASE/d['path']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=d['sha256']:raise ValueError('样图校验失败')
        rows.append(dict(id=d['sha256'][:12],camera=d['camera'],time=d['time'],sha256=d['sha256'],
                         fields={'category':d.get('category','道路' if d['path'].startswith('carla/') else '街景'),'semantic_caption':d['caption'],'search_terms':d.get('terms',[])},
                         raw=raw,source=d['source'],tags=d.get('tags',{}),credit=d.get('credit'),
                         subset=d['path'].split('/')[0]))
    return rows

def bind_colors(s):
    out={}
    for k,obj in [('helmet','头盔|安全帽|帽子'),('bag','塑料袋|购物袋|手提袋|袋子|布袋|包裹|袋'),
                  ('box','配送箱|保温箱|外卖箱|尾箱'),('bike',BIKE+'|摩托车|自行车|单车|车子|车'),
                  ('coat','衣服|外套|上衣|衣裳|衣着|夹克|卫衣|冲锋衣|大衣|风衣|衣|穿搭')]:
        mid=r'(?:色)?(?:的|小|大|短款|连帽|长款|长袖|短袖|硬壳|一件|个|一只|一辆|那种){0,3}'
        m=re.search('('+C+')'+mid+'(?:'+obj+')',s)
        rev=re.search('(?:'+obj+r')(?:是|为|看着像|好像是|偏|可能是|颜色是|应该是)('+C+')',s)
        if m or rev:out[k]=color((rev or m)[1])
    if 'coat' not in out:
        m=re.search(r'穿(?:的|着|了|一件|的是)*('+C+')',s)
        if m:out['coat']=color(m[1])
    if 'bike' not in out:
        m=re.search(r'(?:车身|车子|车是|骑的是|车的颜色)(?:是|为|看着像|偏)?('+C+')',s)
        if m:out['bike']=color(m[1])
    return out

def visual(r):
    text=r['fields']['semantic_caption']
    t=bind_colors(text)
    t.update(objects(text))
    if 'pram' in t and '电动' not in text:t.pop('bike',None)
    m=re.search(r'连帽夹克|长款大衣|长款外套|短款外套|连帽衫|冲锋衣|夹克|风衣|大衣|卫衣|外套',text)
    if m:t['style']=m[0]
    t.update(r.get('tags',{}))
    if 'box' not in t and re.search('外卖箱|配送箱|保温箱',text):t['box']='有'
    if 'bag' not in t and re.search('袋子|购物袋|塑料袋',text):t['bag']='有'
    t['ride']=bool(re.search(BIKE,text) and re.search('骑|驾驶|开着|车上坐',text))
    t['electric']=bool(re.search(BIKE,text))
    return t

def number(s):
    s=s.translate(str.maketrans('零一二两三四五六七八九','01223456789'))
    if '十' in s:
        a,b=s.split('十',1)
        return int(a or 1)*10+int(b or 0)
    return int(s)

def plan(turns,now='15:00',radius=10,camera='',start='',end=''):
    center=None
    if radius not in (5,10,15,30,60):raise ValueError('请重新选择时间容差')
    state={}
    unused=[]
    start_at,end_at=0,1439
    chosen=''
    for turn in turns:
        turn=turn.removeprefix('在结果中找')
        s=re.sub(r'\s+','',unicodedata.normalize('NFKC',turn)).replace('钟头','小时').replace('之前','前')
        s=s.replace('半个小时','半小时').replace('半小时前','30分钟前').replace('半个钟前','30分钟前')
        if not s:continue
        s=re.sub(r'不是[^，,。]*?(?:而是|是)(?=.+)','',s)
        rel=re.search(r'([一二两三四五六七八九十零\d]+)(?:个)?(小时|分钟|分|刻钟)前',s)
        if rel:
            center=minutes(now)-number(rel[1])*{'小时':60,'分钟':1,'分':1,'刻钟':15}[rel[2]]
            if center<0:raise ValueError('相对时间跨日，请使用当天的具体时段')
            s=s.replace(rel[0],'')
            start_at,end_at=max(0,center-radius),min(1439,center+radius)
        elif re.search(r'不限时间|清除时间|所有时段|不限制时间|全时段',s):
            center=None
            start_at,end_at=0,1439
            s=re.sub(r'不限时间|清除时间|所有时段|不限制时间|全时段','',s)
        for code,place in PLACES.items():
            s=s.replace(place+'机位',code+'机位').replace(place+'摄像头',code+'机位')
        if '全部机位' in s or '不限机位' in s:
            chosen=''
            s=re.sub('全部机位|不限机位','',s)
        s,cam,a,b=parse_query(s)
        if cam:chosen=cam
        if (a,b)!=(0,1439):
            center=None
            start_at,end_at=a,b
            if a==b and re.search('左右|大约|大概|前后|附近',turn):
                center=a
                start_at,end_at=max(0,a-radius),min(1439,b+radius)
        intent=person_intent(s)
        if intent:state['person']=intent
        if intent and (re.fullmatch(PEOPLE,bare(s)) or s in ('无人','没人','没有人','无行人','不要人','空无一人')):continue
        prior=state.copy()
        state.update(objects(s))
        if re.search(r'不排除|包括外卖|恢复配送|不限配送|取消排除',s):
            state.pop('delivery',None)
            s=''
        if re.search('外卖|配送|送餐|保温箱|尾箱',s):
            state['delivery']=not bool(re.search('排除|不要|不是|不看|去掉|没有|无|别要|过滤掉',s))
        if re.search(BIKE,s):
            state['electric']=True
            if re.search('骑|开着|驾驶',s):state['ride']=True
        elif re.search('骑车|骑行',s):state['cycling']=True
        if re.search('袋子|购物袋|塑料袋|白袋|灰袋|红袋|手提袋|布袋',s):
            state['hasBag']=not bool(re.search(r'(?:无|没带|没有|不带|排除)(?:装|带|有)?[^，,。]{0,3}袋',s))
        if re.search('车筐|车篮|前筐|前篮',s):state['basket']=True
        if re.search('头盔|安全帽',s):state['hasHelmet']=True
        state.update(bind_colors(s))
        if state.get('hasBag')==False:state.pop('bag',None)
        style=re.search(r'连帽夹克|长款大衣|长款外套|短款外套|冲锋衣|卫衣|夹克|风衣|大衣|连帽衫|外套',s)
        if style:state['style']=style[0]
        for k,p in [('coat','衣服|上衣|外套'),('bike','车身|车子'),('bag','袋子'),('helmet','头盔')]:
            if re.search(r'(?:不看|不限|不确定|忘了)(?:'+p+')颜色',s):state.pop(k,None)
        if prior==state and s and not rel and not cam and (a,b)==(0,1439) and not bind_colors(s) and not re.search(BIKE+'|外卖|配送|袋|机位|头盔|排除|车筐|不限',s):
            unused.append(s)
    lo=max(start_at,minutes(start or '00:00'))
    hi=min(end_at,minutes(end or '23:59'))
    if lo>hi:raise ValueError('时段没有交集，请放宽筛选或撤销上一轮')
    if camera and chosen and camera!=chosen:raise ValueError('机位条件冲突，请清除其中一项')
    return state,(lo,hi,center,camera or chosen),unused

def labels(state):
    out=[]
    for k,v in state.items():
        if k=='person':out.append({'present':'人物主体','walking':'行人','absent':'未见人物','action':'人物或手部动作'}[v])
        elif k=='electric':out.append('电动车')
        elif k in ('ride','cycling'):out.append('骑行中')
        elif k=='delivery':out.append('有配送箱' if v else '排除可见配送箱')
        elif k=='hasBag':out.append('有袋子' if v else '无袋子')
        elif k=='basket':out.append('前筐')
        elif k=='hasHelmet':out.append('有头盔')
        elif k in NAMES:out.append(NAMES[k] if v=='有' else NAMES[k]+' · '+v)
    return out

def summary(r):
    t=visual(r)
    return dict(id=r['id'],time=r['time'],camera=r['camera'],source=r.get('source','现场导入' if len(r['id'])==10 else 'AI 合成 · 原图库'),
                category=r['fields']['category'],caption=r['fields']['semantic_caption'],credit=r.get('credit'),
                independent=r.get('subset') in ('coco','carla') or len(r['id'])==2,
                details=[v+('色' if v not in ('有','无') and k!='style' else '')+NAMES[k] for k in ['coat','bike','bag','helmet','box']
                         if (v:=t.get(k)) and v not in ('无','有','未知')])

def shortlist(rows,turns,category='',semantic_scores=None,**opts):
    t0=time.perf_counter()
    if not isinstance(turns,list) or len(turns)>20 or any(not isinstance(s,str) or len(s)>180 for s in turns):
        raise ValueError('请使用 20 轮以内的简短描述')
    turns=active_turns(turns)
    split=next((i for i,t in enumerate(turns) if i and t.startswith('在结果中找')),None)
    if split:
        previous=shortlist(rows,turns[:split],category,semantic_scores,**opts)
        allowed={item['id'] for item in previous['hits']}
        suffix=[turns[split].removeprefix('在结果中找'),*turns[split+1:]]
        refined=shortlist([r for r in rows if r['id'] in allowed],suffix,category,semantic_scores,**opts)
        refined.update(lo=previous['lo'],hi=previous['hi'],camera=previous['camera'],labels=previous['labels']+refined['labels'])
        refined.update(turns=turns,total=len(rows),ms=round((time.perf_counter()-t0)*1000,1))
        return refined
    state,(lo,hi,center,cam),left=plan(turns,**opts)
    intent=state.get('person')
    scope=[r for r in rows if lo<=minutes(r['time'])<=hi and (not cam or r['camera']==cam)
           and (not category or r['fields']['category']==category)]
    if intent:scope=[r for r in scope if person_match(subject(r),intent)]
    dense={}
    mode='关键词与属性'
    if semantic_scores and left and scope:
        try:
            dense=semantic_scores('，'.join(left),scope)
            mode='关键词 + 语义'
        except (OSError,RuntimeError,ValueError,KeyError,MemoryError,ImportError):
            mode='语义暂不可用，使用关键词'
    queries=[clean(related_query(s)) for s in left]
    weighted=[(q,keyword_terms(q)) for q in queries if q]
    required=named_objects(clean('、'.join(left)))
    preferred=preferred_categories('、'.join(left))
    ranked=[]
    for r in scope:
        t=visual(r)
        desc=r['fields']['semantic_caption']
        if state.get('electric') and not t['electric'] or state.get('ride') and not t['ride']:continue
        if state.get('cycling') and not (t['ride'] or '骑' in desc):continue
        box=t.get('box') not in (None,'无','未知')
        bag=t.get('bag') not in (None,'无','未知')
        if 'delivery' in state and box!=state['delivery']:continue
        if 'hasBag' in state and bag!=state['hasBag']:continue
        if state.get('basket') and not re.search('前筐|车筐|车篮|前篮|篮子',desc) and not r.get('tags',{}).get('bag'):continue
        if state.get('hasHelmet') and not t.get('helmet') and '头盔' not in desc:continue
        if any(k in state and k not in t for k in ITEMS):continue
        why=[];soft=[];score=0
        if intent:
            why.append({'walking':'步行或站立','rider':'骑行人物','person':'画面有人','partial':'局部动作','':'未见人物'}[subject(r)])

        if t['ride']:why.append('骑电动车')
        if 'delivery' in state or box:
            why.append('可见配送箱' if box else '未见明确配送箱')
        for k in NAMES:
            if k not in state or (k=='box' and not state.get('delivery')):continue
            sim=1. if state[k]=='有' else (0. if t.get(k)=='有' else similarity(state[k],t.get(k),k))
            if sim<0 and (k in ('bike','bag','helmet','box') or k in ITEMS):break
            weight={'bag':4,'bike':4,'coat':3,'helmet':3,'box':2,'style':2}.get(k,4)
            score+=weight*sim
            if sim==1:why.append(NAMES[k]+'吻合')
            elif sim>0:soft.append(NAMES[k]+'近似 '+state[k]+' ≈ '+t[k])
            elif sim<0:soft.append(NAMES[k]+'不一致')
            else:soft.append(NAMES[k]+'未确认')
        else:
            if any(k in state for k in NAMES) and score<=0 and not (state.get('electric') or state.get('hasBag')):continue
            if intent=='present' and subject(r)=='walking':score+=.2
            if center is not None:score+=1-abs(minutes(r['time'])-center)/(1+opts.get('radius',10))
            if weighted:
                content,terms=lexical_index(index_text(r['fields']))
                if required and not any(noun in content for noun in required):continue
                text_score=0
                for q,query_words in weighted:
                    text_score+=sum(v for w,v in query_words.items() if w in terms)
                    if q and q in content:text_score+=4
                    elif any(w in q and w in content for w in '猫狗鸟牛马羊船伞熊床钟象'):text_score+=2
                if not text_score and r['id'] not in dense:continue
                if text_score and r['fields']['category'] in preferred:text_score+=6
                if any('壶' in q for q in queries) and '壶' not in content:continue
                if any('壶' in q for q in queries) and r['fields']['category']=='商品' and not any('倒' in q for q in queries):text_score+=3
                score+=text_score+dense.get(r['id'],0)
            ranked.append((score,dict(**summary(r),why=why,soft=soft)))
    ranked.sort(key=lambda e:(-e[0],e[1]['time'],e[1]['id']))
    if not turns:
        # Interleave collections so the first screen reflects the range of this library.
        from itertools import zip_longest
        groups={}
        for pair in ranked:
            item=pair[1]
            groups.setdefault((item['category'],item['source']),[]).append(pair)
        priority=['AI 合成 · 校对标注','商品','动物','交通','动作','道路','餐饮','街景','数码','家居','物品','日用']
        order=sorted(groups,key=lambda k:priority.index(k[1] if k[1] in priority else k[0]) if k[0] in priority else 99)
        ranked=[x for row in zip_longest(*(groups[k] for k in order)) for x in row if x]
    elif state:
        # Put one preview of each visible configuration first, without merging frames.
        seen=set()
        leads=[];rest=[]
        for score,item in ranked:
            key=tuple(item['details']) or (item['id'],)
            (rest if key in seen else leads).append((score,item))
            seen.add(key)
        ranked=leads+rest
    suggestions=[]
    if not turns:suggestions.extend(['骑蓝色电动车','拉黄色行李箱','雨夜街道','蓝色耳机'])
    elif state.get('electric'):
        if 'delivery' not in state:suggestions.append('排除外卖员')
        if 'bag' not in state:suggestions.append('只看带白袋子的')
        if 'bike' not in state:suggestions.append('车身是蓝色')
        if 'helmet' not in state:suggestions.append('黑色头盔')
    elif 'cycle' in state or 'case' in state:
        if 'pack' not in state:suggestions.append('背黑色双肩包')
        suggestions.append('只看 B 机位')
    elif 'pram' in state:suggestions.append('穿绿色外套')
    if center is None and state:suggestions.append('半小时前')
    return dict(hits=[e[1] for e in ranked],turns=turns,mode=mode,labels=labels(state),left=left,lo=clock(lo),hi=clock(hi),
        center=clock(center) if center is not None else '',camera=cam,scope=len(scope),total=len(rows),
        ms=round((time.perf_counter()-t0)*1000,1),suggestions=suggestions[:4])

def trajectory(rows,anchor):
    """Compare visible evidence across cameras, without a route or identity lookup."""
    seed=next(r for r in rows if r['id']==anchor)
    target=visual(seed)
    when=minutes(seed['time'])
    weights={'bike':5,'bag':4,'coat':2,'style':1,'helmet':4,'box':3,'pack':3,'case':5,'cycle':5,'pram':5}
    possible={}
    for r in rows:
        if any(x.get('subset') in ('coco','carla') or len(x['id'])==2 for x in (seed,r)):continue
        if r['camera']==seed['camera'] or abs(minutes(r['time'])-when)>30:continue
        t=visual(r)
        if t['electric']!=target['electric'] or t['ride']!=target['ride']:continue
        if any(k in target and k not in t for k in ('case','cycle','pram')):continue
        weight=sum(v for k,v in weights.items() if target.get(k) and target[k] not in ('无','未知'))
        score=0;reasons=[]
        for k,v in weights.items():
            if not target.get(k) or target[k] in ('无','未知'):continue
            sim=.7 if k in t and '有' in (target[k],t[k]) else similarity(target[k],t.get(k),k)
            score+=v*sim
            if sim>0:reasons.append(NAMES[k]+('近似' if sim<1 else '吻合'))
        if target.get('box')=='无' and t.get('box') not in (None,'无','未知'):score-=3
        if weight<4 or score/weight<.68 or len(reasons)<2:continue
        possible.setdefault(r['camera'],[]).append((score/weight,abs(minutes(r['time'])-when),r,reasons))
    items=[dict(**summary(seed),anchor=True,why=['选中画面'],alternatives=0)]
    for group in possible.values():
        group.sort(key=lambda x:(-x[0],x[1]))
        _,_,r,reasons=group[0]
        items.append(dict(**summary(r),anchor=False,why=reasons,alternatives=len(group)-1))
    items.sort(key=lambda x:x['time'])
    return dict(items=items,places=PLACES)
