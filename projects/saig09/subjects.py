"""Positive evidence for the main subject. No filenames or identity matching."""
import re
from functools import lru_cache

NEG=r'(?:空无一人|(?:未见|看不到|没有|不存在|不含|无|无人)(?:任何|明显|可见|其他)?[^，。；、,;]{0,14})'
PERSON=r'人物|行人(?!道)|路人|人群|人员|行走的人|步行者|有人|骑车人|骑行者|骑手|男子|女士|女人|男人|工人|(?<![主行])人(?:的|像|$|[，,。 ])'
ALIEN=r'人行(?:横道|道)|机器人|无人机|人工|人字|人造|行人灯|行人信号灯'
PEOPLE=r'人|人物|路人|行人|人群|人员|有人|人像|步行者|行走的人|骑车人|骑行者|骑手'
TOPICS=PEOPLE+r'|茶壶|电水壶|热水壶|水壶|耳机|相机|猫咪?|小猫|狗狗?|小狗|动物|鞋子?|运动鞋|汽车|轿车|卡车|货车|公交车|校车|自行车|电动车|电瓶车|摩托车|飞机|食物|水果|披萨|电脑|键盘|街道|公路|道路|红绿灯|雨伞|锤子|杯子|纸箱|蛋糕|斑马|大象|长颈鹿|黑熊|玩具|冰箱|火车|自行车|商品|夜景|风景'
def bare(text):
    text=re.sub(r'\s+','',text)
    text=re.sub(r'^(?:重新搜索|换成|改搜|帮我|我想|我要|给我|找一下|找找|找|看看|看|搜索|搜|一些|一张|一个|有|关于|包含|带有)+','',text)
    return re.sub(r'(?:的)?(?:相关)?(?:图片|画面|照片|图|素材|视频)?[。！!？?]*$','',text)

def active_turns(turns):
    """Unqualified subject switches replace history; explicit refinements stay cumulative."""
    for i in range(len(turns)-1,0,-1):
        s=turns[i]
        if s.startswith('在结果中找'):continue
        if re.fullmatch(TOPICS,bare(s)) or re.match(r'^(重新搜索|换成|改搜)',s):
            return turns[i:]
        if not re.search(r'排除|不要|只看|不带|不含|没有|继续|还|再|不限|改成|应该|颜色|车身|前筐|车筐|头盔|袋子|衣服|机位|以后|之前|点|分钟|小时',s):
            if re.search(r'耳机|茶壶|水壶|电脑|杯子|相机|冰箱|校车|斑马(?!线)|长颈鹿|黑熊|猫|狗|蛋糕|飞机|披萨|路面|街道|道路|雨夜|键盘|运动鞋',s):
                return turns[i:]
    return turns

def person_intent(text):
    s=re.sub(ALIEN,'',text)
    if re.search(r'(无人|没有人|没人|无行人|不要有人|排除行人|不带人|不含人|没有行人|不要人|空无一人)',s):return 'absent'
    if re.search(r'行人|步行者|路人|行走的人',s):return 'walking'
    if re.search(PERSON,s) or bare(s)=='人':
        if re.search('倒.{0,4}水|打字|钉子|敲打|打包|封箱|系鞋带|榨汁|双手|切开|手持工具',s):return 'action'
        return 'present'
    return ''

@lru_cache(2048)
def positive(caption):
    return re.sub(NEG,'',caption)

@lru_cache(2048)
def person_kind(caption,category):
    text=re.sub(ALIEN,'',positive(caption))
    if re.search('一双.{0,14}手|一只手|双手特写|手部特写|局部特写',text[:28]):return 'partial'
    riding=re.search(r'骑(?:行|车|着|[蓝红黄黑白绿灰色共享电动自行摩托]{0,8}车)|骑手',text)
    evidence=re.search(r'一人|一名|一位|[男女]子|女士|工人|行人|路人|人群|人物|的人|身穿|身着|步行|背对镜头|穿着.{0,8}(?:衣|裤|裙|外套)|(?:推|拉).{0,8}(?:婴儿车|行李箱)',text)
    if not (riding or evidence):return ''
    if category=='道路' or re.search(r'远处|隐约|背景中',text[:10]):return 'background'
    if riding:return 'rider'
    if re.search(r'步行|行走|走[过在上下向]|过马路|站在|拉着|牵着|推着|散步|走路',text) or category=='街景':return 'walking'
    return 'person'

def subject(row):
    f=row['fields']
    return person_kind(f['semantic_caption'],f['category'])

def person_match(kind,intent):
    if not intent:return True
    if intent=='absent':return not kind
    if intent=='action':return kind in ('walking','person','partial')
    if intent=='walking':return kind=='walking'
    return kind in ('walking','rider','person')

def index_text(fields):
    caption=positive(fields['semantic_caption'])
    kind=person_kind(fields['semantic_caption'],fields['category'])
    tag={'walking':'人物 行人 步行','rider':'人物 骑行者','person':'人物'}.get(kind,'')
    return '、'.join([caption,*fields.get('search_terms',[]),tag]).strip('、')

def related_query(q):
    s=re.sub(r'在结果中找|继续筛选|帮我找|看看|有没有|找一张|正在|照片|图片|类似的','',q)
    for pattern,term in [('烧开水|烧水|煮水|茶壶|热水壶','电水壶'),('倒.{0,4}水','热水倒入'),('打包|封箱','胶带'),
                         ('柑橘|柑桔','橙子'),('阅读|看书','打开的书'),('敲.{0,3}钉|钉子','锤子'),
                         ('拍照|拍摄','相机'),('榨果汁|挤果汁','榨汁器'),('小猫|猫咪','猫')]:
        if re.search(pattern,q):s+='、'+term
    return s

def preferred_categories(text):
    if re.search('商品|白底|单品|纯色背景|单独展示|购买|想买',text):return ('商品',)
    if re.search('平放|静物|静置|摆放|摆在|没有人|无人',text):return ('物品','商品')
    if re.search('双手|打字|倒.{0,4}水|敲进|正在用|正在操作|打包发货|封箱|系鞋带|绑好',text):return ('动作',)
    return ()

@lru_cache(512)
def named_objects(q):
    return tuple(re.findall('耳机|相机|水壶|键盘|电水壶|运动鞋|校车|冰箱|长颈鹿|斑马(?!线)|雨伞|猫|狗|飞机|披萨|蛋糕|锤子|胶带|笔记本电脑',q))

