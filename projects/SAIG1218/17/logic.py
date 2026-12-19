import re, time, unicodedata
menu=[
    dict(name='鱼籽炸酱面',price=1680,note='鱼籽酱 · 微辣',sold=False),
    dict(name='香菇拌面',price=1200,note='菌菇 · 不辣',sold=False),
    dict(name='红油牛肉面',price=2200,note='牛肉 · 辣',sold=False),
    dict(name='青菜汤面',price=1000,note='汤面 · 不辣',sold=False),
    dict(name='卤鸡蛋',price=250,note='小食 · 不辣',sold=False),
    dict(name='酸梅汤',price=450,note='饮品 · 冰',sold=False)]
version=1
orders={}
def require(ok,warning='请检查数量和字段'):
    if not ok: raise ValueError(warning)

def answer(s):
    require(type(s) is str and 0<len(s.strip())<=120)
    if re.search('过敏|成分|忌口|清真|含有|花生|无麸质|治疗|药|能治|调理|功效',s):
        return '涉及食材或健康问题，请咨询店员，不提供功效建议。'
    food=[v for v in menu if v['name'] in s]
    if food:
        return '，'.join(v['name']+(' 已售罄' if v['sold'] else f" ¥{v['price']/100:.2f}，{v['note']}") for v in food)
    if any(t in s for t in ['过敏','成分','忌口','清真','含有','花生','无麸质']):
        return '涉及食材和忌口，请先向店员核实。'
    if not re.search('辣|推荐|菜单|什么|哪些|便宜|预算|元|块|喝|面|小食|招牌|售罄',s):
        return '可以问菜单、价格或推荐。其他问题请咨询店员。'
    items=[v for v in menu if v['sold']==('售罄' in s)]
    def amount(m):
        chars='零一二三四五六七八九'
        a,ten,b=m[1].replace('两','二').partition('十')
        if len(a)>1 or len(b)>1: return m[1]
        return str((chars.index(a) if a else 1)*10 + (chars.index(b) if b else 0) if ten else chars.index(a))
    s=re.sub('([零一二三四五六七八九十两]+)(?=元|块)',amount,s)
    budget=re.search(r'(\d{1,4}(?:\.\d{1,2})?)(元|块)',s)
    if budget: items=[v for v in items if v['price']<=round(float(budget[1])*100)]
    if '辣' in s:
        mild=bool(re.search('不.{0,2}辣|免辣|去辣|无辣',s))
        items=[v for v in items if ('不辣' in v['note'] if mild else '辣' in v['note'] and '不辣' not in v['note'])]
    category='饮品' if re.search('喝|饮品',s) else '小食' if '小食' in s else '面' if re.search('面|推荐|招牌|便宜',s) else ''
    items=[v for v in items if category in v['name']+v['note']]
    if '便宜' in s: items.sort(key=lambda v:v['price'])
    if not items: return '没有符合条件的菜品，请换个条件。'
    prefix='已售罄：' if '售罄' in s else '可以看看：'
    return prefix+'、'.join(f"{v['name']} ¥{v['price']/100:.2f}" for v in items[:2 if '推荐' in s else len(items)])

def handle(d,local):
    global version
    op=d['op']
    if op in ('kitchen','edit','ready','add') and not local: raise PermissionError
    if op=='ask': return dict(answer=answer(d['text']))
    if op in ('edit','add'):
        if op=='edit':
            i=d['id']
            require(type(i) is int and 0<=i<len(menu))
        else: require(len(menu)<40,'请先调整现有菜品，已达到 40 项')
        require(d['version']==version,'请刷新后再改，菜单已更新')
        name,price,sold,note=[d[k] for k in ('name','price','sold','note')]
        require(type(price) is int and 1<=price<=99999 and type(sold) is bool,'请核对价格，范围为 0.01 至 999.99 元')
        for value in (name,note):
            require(type(value) is str and re.fullmatch(r'[一-鿿A-Za-z0-9 ·（）]{1,18}',value) and value.strip(),'请填写 1 到 18 字的名称和口味')
            clean=re.sub('[ ·（）]','',unicodedata.normalize('NFKC',value))
            require(not re.search('最|第一|顶级|极品|唯一|绝对|正宗|冠|全网|首选|国家级|功效|治疗|养生|美容|瘦|减肥|降|补|抗|保健|排毒|护胃|养胃|增强|治愈|无敌|包好|百分百|改善|健脾|助眠|清热|防癌|药|调理|治|病|肠胃|健康|功用|疗效|免疫',clean),'请仅写菜名和口味，去掉宣传用语')
        name=name.strip()
        require(not any(v['name']==name and (op=='add' or j!=i) for j,v in enumerate(menu)),'请换一个菜名，已有同名菜')
        item=dict(name=name,price=price,note=note.strip(),sold=sold)
        if op=='add': menu.append(item)
        else: menu[i]=item
        version+=1
    elif op=='order':
        key=d['token']
        require(type(key) is str and re.fullmatch('[a-f0-9]{32}',key))
        if key in orders: return dict(ticket=orders[key])
        require(d['version']==version,'请重新确认，菜单已有更新')
        require(d['mode'] in ('堂食','打包'))
        quantities=d['items']
        require(type(quantities) is list and len(quantities)==len(menu))
        lines=[]
        for item,q in zip(menu,quantities):
            require(type(q) is int and 0<=q<=20)
            if q:
                require(not item['sold'],'请移除已售罄菜品')
                lines.append(dict(name=item['name'],price=item['price'],q=q))
        total=sum(v['price']*v['q'] for v in lines)
        require(lines and total==d['total'] and type(d['total']) is int,'请核对购物车和总金额')
        ticket=dict(number=len(orders)+1,lines=lines,total=total,mode=d['mode'],at=time.strftime('%H:%M:%S'),ready=False)
        orders[key]=ticket
        return dict(ticket=ticket)
    elif op=='ready':
        i=d['number']
        require(type(i) is int and 1<=i<=len(orders))
        list(orders.values())[i-1]['ready']=True
    elif op not in ('menu','kitchen'): raise ValueError()
    result=dict(menu=menu,version=version)
    if local: result['orders']=list(reversed(orders.values()))
    return result

