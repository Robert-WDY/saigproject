import re, unicodedata
EXAMPLES=[
['我的摊叫风过纸间。','我卖街角明信片8元，手绘书签12元，折页地图20元。','在黎黄陂路红砖楼旁，周六14:00到19:00出摊。'],
['店名是缓缓花室。','有雏菊花束35元、干花小瓶18元。','在黎黄陂路北口，周日10:00至17:00营业。'],
['我叫泥巴散步。','卖陶瓷杯48元，陶土碟28元，手捏小猫25元。','在黎黄陂路树下，周末11:30到18:00。'],
['摊位叫月亮织社。','我卖棉线发圈6.5元、编织提袋68元。','在黎黄陂路南口，周五16:00到20:00。'],
['我的店叫橘子唱片。','有旧唱片58元，音乐海报16元，徽章9元。','在黎黄陂路转角，周六12:00至20:00。']]
def require(ok,s):
    if not ok: raise ValueError('请'+s)

def amount(s):
    if re.fullmatch(r'[0-9]{1,4}(?:\.[0-9]{1,2})?',s):
        return round(float(s)*100)
    if not re.fullmatch('[一二两三四五六七八九十]+',s):return 0
    digits='零一二三四五六七八九'
    a,t,b=s.replace('两','二').partition('十')
    if len(a)>1 or len(b)>1:return 0
    return 100*((digits.index(a) if a else 1)*10+(digits.index(b) if b else 0) if t else digits.index(a))

def parse(lines):
    require(type(lines) is list and len(lines)==3 and all(type(s) is str and 0<len(s.strip())<=150 for s in lines),'分别填写店名、商品价格和地点时间')
    name,goods,where=[unicodedata.normalize('NFKC',s).strip(' 。！!，,.\n').replace(' ','') for s in lines]
    for s in (name,goods,where):
        require(not re.search(r'最|第一|顶级|首选|冠军|销冠|唯一|独家|绝对|永远|纯正|正宗|保证|限时|全网|无敌|极品|百分百|100%|guaranteed|best|无添加|永不|百分之百|纯天然|包退|无副作用|神奇|永久|包好|治疗|功效|治愈|防癌|养生|健康|养胃|排毒|助眠|美容|瘦身|美白|减肥|调理|降糖|药用|包治|抗菌|祛|保健|零风险|特效|1[3-9][0-9]{9}',re.sub(r'[^\w%]','',s),re.I),'仅写商品事实，去掉夸张、功效、私人号码或保证用语')
    name=re.sub(r'^(?:我的|我们|我)?(?:(?:摊位|小店|店铺|店名|摊名|店|摊)?(?:叫做|名叫|叫|是)|店名:|摊名:)','',name)
    require(re.fullmatch('[一-鿿a-zA-Z0-9]{2,16}',name),'写 2 到 16 字的店名')
    goods=re.sub(r'^(?:我(?:们)?|店里|主要)?(?:卖的是|主要卖|主卖|主打|卖|有|出售|售卖|商品:|提供)','',goods)
    items=[]
    for part in re.split(r'[,、;]',goods):
        m=re.fullmatch(r'([一-鿿A-Za-z]{1,16}?)(?:每[个件张份只杯束瓶本]|售价|价格|是|:|¥)?([0-9.]+|[一二两三四五六七八九十]+)(?:元|块钱|块)(?:一[个件张份只杯束瓶本]|/[个件张份只杯束瓶本])?',part)
        require(m,'按「明信片8元，书签12元」写每件商品的名称与价格')
        title,price=m[1],amount(m[2])
        require(price>0 and not any(i['name']==title for i in items),'核对价格，商品不能重名或零元')
        items.append(dict(name=title,price=price))
    require(1<=len(items)<=8,'填写 1 到 8 件商品')
    where=re.sub('^(?:我在|位于|地址:|地点:|在)','',where)
    m=re.fullmatch(r'([一-鿿A-Za-z0-9]{2,28}?)[,;]?(每天|每日|周末|工作日|周[一二三四五六日天](?:至周[一二三四五六日天])?|星期[一二三四五六日天])?([0-9]{1,2})(?::([0-9]{2})|点)(?:到|至|-|~)([0-9]{1,2})(?::([0-9]{2})|点)(?:出摊|营业|摆摊)?',where)
    require(m,'按「在红砖楼旁，周六14:00到19:00」写地点和时段')
    place,day,h1,m1,h2,m2=m.groups()
    start,end=int(h1)*60+int(m1 or 0),int(h2)*60+int(m2 or 0)
    require(int(m1 or 0)<60 and int(m2 or 0)<60 and 0<=start<end<=1440,'核对同日的有效起止时间')
    return dict(name=name,items=items,place=place,hours=f'{day or ""}{start//60:02d}:{start%60:02d}–{end//60:02d}:{end%60:02d}')

shops=[parse(lines) for lines in EXAMPLES]
def answer(shop,question):
    require(type(question) is str and 1<=len(question.strip())<=140,'输入简短问题')
    s=unicodedata.normalize('NFKC',question).replace(' ','')
    unknown='店铺没有提供这项信息，请向摊主核实。'
    if re.search('折扣|优惠|退|换货|寄|包邮|送货|微信|联系|电话|库存|剩|卖完|还有货|缺货|售罄|现货|功效|保修|定制|包治|效果|支付|付款|营业中|现在|明天|今天|材质|来源|真假|产地|便宜点|打折',s):return unknown
    result=[]
    if re.search('哪里|哪儿|在哪|怎么走|地点|位置|地址|几号摊',s):result.append('地点是'+shop['place'])
    if re.search('几点|时间|何时|时候|出摊|营业|开门|收摊|周几|哪天',s):result.append('出摊时段为'+shop['hours'])
    if re.search('店名|店叫|摊名',s):result.append('这里是'+shop['name'])
    items=[v for v in shop['items'] if v['name'] in s]
    if not items:
        for v in shop['items']:
            short=v['name'][-2:]
            if re.search(r'(?:^|请问|你家|卖|有)'+re.escape(short)+r'(?:多少|怎么|价|[?]|$)',s):
                items.append(v)
    budget=re.search(r'(\d+(?:\.\d+)?|[一二两三四五六七八九十]+)(?:元|块)(?:以内|以下|内|预算)',s)
    if budget:
        items=[v for v in shop['items'] if v['price']<=amount(budget[1])]
        if not items:return '这个预算内暂无已列出的商品。'
    elif re.search(r'卖什么|有什么|有哪些|卖啥|商品列表|商品价格|价格表|推荐|菜单|全部|最便宜|最低价|最贵|^价格[?]?$|^多少钱[?]?$',s):
        items=shop['items']
        if re.search('最便宜|最低价|最贵',s):
            items=[(max if '最贵' in s else min)(items,key=lambda v:v['price'])]
    if items:
        result.append('、'.join(f"{v['name']} {v['price']/100:g} 元" for v in items))
    return '。'.join(result)+'。' if result else unknown

def handle(d,local):
    op=d['op']
    if op in ('list','publish','preview'):
        if not local: raise PermissionError
        if op=='list':return dict(shops=shops,examples=EXAMPLES)
        shop=parse(d['lines'])
        if op=='preview':return dict(shop=shop)
        require(not any(shop['name']==v['name'] for v in shops),'使用其他店名，已有同名店铺')
        require(len(shops)<100,'重启演示，已达到本次店铺数量上限')
        shops.append(shop)
        return dict(shop=shop,id=len(shops))
    i=d['id']
    require(type(i) is int and 1<=i<=len(shops),'核对店铺编号')
    shop=shops[i-1]
    if op=='view':return dict(shop=shop)
    if op=='ask':return dict(answer=answer(shop,d['text']))
    raise ValueError()

