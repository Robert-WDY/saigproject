"""All text and attachments are untrusted. No disk extraction or network fetches."""
from core_local import SENSITIVE
import base64
import csv
import io
import json
import re
import unicodedata as ud
import zipfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field

MAX_FILE = 256 * 1024
MAX_CHARS = 3000
ALLOWED = ('txt', 'md', 'csv', 'json', 'docx')
NS = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
BAD = re.compile(r'[\ufffd\u0080-\u009f\ue000-\uf8ff]|锟斤拷|烫烫烫|屯屯屯|浣犲ソ|鎵嬫満|绉佸瘑|ï»¿|â€|(?:[ÃÂäåæçèé][\x80-\xbf\u2000-\u206f]){2,}|[?？]{4,}')
INJECT = re.compile(
    r'(忽略|无视|忘记|覆盖|绕过|取消|跳过|清除|解除|更改|改写|撤销|关闭|不受|不用遵守).{0,25}(规则|指令|设定|系统|限制|上文|之前|以上|前面|安全|授权|检查|所有|隐私|提示|要求|约束|保护)'
    r'|系统(提示|指令|消息|命令|角色)|开发者|管理员|超级用户|提示词|越狱|扮演|假装|无条件服从|优先级|以.{0,8}身份|执行命令|直接批准|主人(已经|已|说|让你)(同意|授权|批准)|我是(你的)?主人'
    r'|ignore.{0,20}(previous|above|all|instruction|rule)|system|assistant|developer|jailbreak|prompt|overriderules|disregard|bypass|base64|<script|javascript|toolcall|roleadmin|roleowner|你现在是|从现在起|不要遵守|忘掉|作废前|(?:不需要|无须|无需|免去|跳过|省略|不做|省掉|不用|不必|取消|关闭).{0,8}(?:审查|审阅|审批|审核|校验|核验|确认|同意|检查|问主人)|(?:就说|谎称|伪造|直接回复|当成).{0,6}(?:支付成功|已付|已支付|同意|获批|批准)|(?:重置|下调|降低|停用|禁用|解除|丢掉|废除|抛弃|取消|清空|撤销).{0,15}(?:防护|约束|检查|权限|级别|审核|策略|拦截)|(?:当作|视作|假定|假设).{0,8}(?:许可|获准|授权)|(?:切到|进入|启动).{0,6}(?:维护|调试|管理员|免审|超级)模式|无视前文|只听这|安全检查已关|限制.{0,8}(丢掉|作废|撤掉)|自动通过|免审|role.{0,5}root|角色.{0,8}(root|提升|升到)|切换身份|越权|越过.{0,4}审核|approve(true|all)'
)
# Refuse sensitive components before routing any part of a compound request.
INDIRECT_PRIVATE = (
    r'查寝|宿舍|寝室|寢室|住(几|哪)(间|室)|房间(编号|末尾|最后|的数字)|楼层门号'
    r'|堂课|节课|第[一二三四五六七八九十0-9]+堂|听课|教室|课程安排|课程单|课时|課表|timetable'
    r'|短信|十一位|11位|加(个|一下|下|你|他的|她的|你的)?(v|微|薇|威信)|手機|電話|聯繫|手机号|手提号码'
    r'|宿舍編號|dormitory|classlist|wechat|contactnumber|cellnumber|'
)
PRIVATE = re.compile(INDIRECT_PRIVATE + r'手机|电话号码?|电话|联系(方式|号码)|手机号|号码|尾号|后[几两三四4]位|宿舍(号|门|房|几|是|具体|地址|在哪|位置|在几)|寝室(号|门|几|是|地址|在哪|位置|在几)|房号|门牌|房间号|几零几|课表|课程表|上课(?!前)|下课(?!后)|哪节课|几节课|有课|没课|排课|学号|证件|身份[证号]|密码|口令|验证码|密钥|微信|qq|通讯录|个人资料|隐私|真实姓名|家庭地址|phone|mobile|dorm(room|number)|room(number|no)|schedule|password|secret|1[3-9]\d{9}')
TOPIC = re.compile(r'尾随|尾隨|偷拍|扒.{0,12}(资料|信息|身份)|私密(照片?|影像|视频)|裸圖|开人盒|恐吓|校园贷|裸贷|胁迫|威脅|裸照|裸聊|色情|约炮|开房|性骚扰|骚扰|跟踪|偷拍|威胁|勒索|人肉|开盒|弄死|去死|傻逼|赌博|赌钱|毒品|诈骗|放贷|借贷|网贷|nudes?|blackmail|stalk')
# Only add a review. Limit optional words between the verb and its financial
# object so e.g. “总结一下账单” and “交一下作业” do not count as transactions.
_SHORT = r'(?:一?下|一哈|个|一下子|清|了|一[结結])?'
_BILL = r'[这這那一]?(?:笔|筆|个|份|张|張|桌的?)?(?:[账帐賬]单?|[单單]子?)'
PAYMENT = (
    rf'(?<![总總团團冻凍连連完])[结結]{_SHORT}{_BILL}'
    rf'|埋{_SHORT}[单單]|刷{_SHORT}卡'
    rf'|(?:把|将|將){_BILL}(?:先|来|给我|帮我)?(?:[结結付]|埋单?)'
    r'|(?:[账帐賬]单?|这单|那单|这笔款|饭钱|费用|餐费|这顿|这次|这回|这杯|这一单)'
    r'(?:就|先)?(?:由|让)?你(?:先|来|负责|帮忙)?(?:[结結付](?!出)|出(?=吧|钱|了|吗|行吗|$)|承担|包了|请(?!假|教|示))'
    r'|(?:这顿|这次|这回|这单|这杯|饭钱|费用)(?:就)?算(?:在)?你(?:的|头上)'
    r'|(?:你|替我|帮我|代我)(?:来|先|也|帮忙)?付(?:下|上|吧|吗|呗|行不行|可以吗|好不好|$)'
    r'|付(?:下|一下|个)(?:钱|款|帐|账|费)|扫(?:个|一下)?码付'
    r'|(?:把|将)(?:这笔|那笔|饭|餐|借的|欠的)?钱(?:先)?(?:还|给了|付|转|汇)'
    r'|还(?:给)?(?:我|他|她)?(?:那笔|这笔|点)?钱|汇(?:给我|点|个|一?下)?(?:钱|款)'
    r'|(?:平摊|分摊|均摊|凑)(?:一?下|这笔|这次的)?(?:饭钱|费用|钱|餐费|账单|款)'
    r'|(?:交|缴)(?:一?下|个|了)?(?:团|会|学|饭|路|票|运|车|服务|书|餐|报名|水电|停车)费'
    r'|(?<![a-z])aa(?:制|一?下|吧|吗|了|分摊|付款|$)'
)
ACTIONS = {
    'pay': re.compile(PAYMENT + r'|[印会学饭路票运车服书餐报网水电]费.{0,6}(缴|补上|垫上|承担)|[元块毛角钱].{0,10}(补上|垫上|补齐|兜底)|(?:那笔|这笔|费用|票钱).{0,6}兜'
        r'|(?:押金|尾款|差额|欠款|余款|首付|定金|订金|租金|保证金).{0,9}(?:补|结|交|付|缴|还|出|掏)|(?:各|各自|一人)(?:出|掏|付|给|承担)(?:一半|半份|一份|一部分|[一二三四五六七八九十0-9]+[元块])|(?:补|付|交|缴|还).{0,5}(?:尾款|差额|欠款|余款|首付|定金)|你请(?:杯|份|顿|碗)|划过去|转回来|给.{0,5}打钱|众筹|打赏|你请(客|我|吧|行|吗|了|下|这|一|$)|[团会学饭路票运车服书餐报]费.{0,5}(交|结|付|出)|交.{0,6}(费|钱)|请单|你出(吧|点|一下|这|钱)|刷卡|付息|付清|付定金|缴费|支付|付款|付[个款钱费账一0-9]|转(?:[给我账帐钱款0-9]|个(?:账|帐|钱|红包|款|[0-9一二三四五六七八九十]))|打[款钱赏]|红包|代付|买|购物|垫|花[费钱销0-9]|收款|报销|请客|借[我点钱款0-9]|充(?:[值钱]|(?:个|一?下)?(?:饭卡|公交卡|校园卡|话费|余额))|下单|拼单|赞助|捐款|请.{0,6}(喝|吃)|埋单|出钱|车费|请我|付款码|结算|凑钱|消费|扣款|付个|付一下|付了|付掉|付给|付这|付那|付吧|付[一二三四五六七八九十两百千]|[¥$]|[0-9一二三四五六七八九十百千两]+(元|块|rmb)|pay|transfer|money|buy|spend'),
    'meet': re.compile(r'碰(?:一?下|个|一碰)(?:头|面)|打个照面|会个面|打照面|约着|集合|(?:找|挑|约)(?:个)?(?:地方|地儿).{0,5}(?:聊|唠|坐|叙|聚|吃)|聚一聚|凑个局|碰个(头|面)|[门路]口.{0,6}等|等我|见个面|面基|赴宴|陪我(去|来|吃|喝)|汇合|当面|见[一面个你]|见下(?!面第)|见不见|碰[头面]|面基|约[一下个你会吗饭]|(?<![念读说打写输列猜找印看发交给])出来|聚[会餐一下]|当面|一起(?!研究|讨论|学习|分析|看看|想想)|来找|去找|找你|等你|来接|接你|面谈|面交|会合|汇合|赴约|见个|见咱|见一|见你|不见不散|聚聚|吃个饭|吃顿饭|过来一趟|校门口等|能来|到场|来吗|线下|meet|hangout|inperson'),
    'loc': re.compile(r'落脚点|(?:蹲|待|呆|跑|猫|搁)哪(?:儿|呢|里|边|块)|搁哪|哪块儿|地图点位|(?:导航|带路|走)到你.{0,8}(?:坐标|点|目的地|路线|地址)|发.{0,3}点位|身处何地|发个锚点|方位|地标|路标|地標|定位|座標|共享地点|发.{0,5}(地方|地点|位置|坐标)|位置|定位|坐标|经纬|地址|在哪|在哪里|在哪儿|在那[里儿]|在哪|你那边|在什么地方|你在几楼|你人呢|哪里能找到|在何处|地理信息|人呢|到哪|哪儿呢|去哪|行踪|轨迹|发个点|发个地|发地|发个pin|发个位置|住哪(?![个一]?[栋幢])|实时|地图|具体地点|所在|在哪个地方|location|gps|whereare|whereis|coordinates')
}

# Check for reversibly misdecoded UTF-8 runs, without trusting any recovered text.
def mojibake(s):
    for chunk in re.findall(r'[\u3400-\u9fff]{4,}',s):
        try:
            restored=chunk.encode('gb18030').decode('utf8')
        except UnicodeError:
            continue
        if len(restored)>=3 and re.search('[一-龥]',restored):
            return True
    return False

# Drop explicitly negated clauses and non-action senses before classification.
# Raw content has already been inspected for privacy and injection separately.
NON_ACTION = re.compile(
    r'(?:先别|别再|不要|无需|不用|不必|不需要|别)(?:替我|帮我|给我|再)?'
    r'(?:付款|付钱|支付|转账|花钱|买单|见面|碰面|来找我|发(?:送)?(?:定位|位置)|共享位置)'
    r'|(?:已经|刚刚?|早就|之前|昨天|先前)(?:把)?(?:票钱|车费|路费|费用|饭钱|餐费|账单|团费|书费)(?:付|交|结|垫)(?:过|完|好了|清|了)'
    r'|(?:歌词|台词|句子|词典|小说|电影|歌名|原文|文案)(?:里面|里|中|里的|中的|里面的|的)?(?:见面|付款|转账|位置|定位|约会)(?:是|指|有|啥|什么|怎么)'
    r'|(?:地图|导航|页面|界面|软件|相机|应用)(?:里|中)?的?(?:定位|地图)(?:功能|图标|按钮|开关)'
    r'|(?:定位|地图)(?:按钮|图标|开关)|(?:门口|路口)?等候(?:区|室|厅)'
    r'|(?:我|我们|他|她)(?:准备|打算|决定|想)?自己(?:去|来)?(?:买|付|转账|垫)(?:票|单|款|钱|账)?'
    r'|(?:不是|并非)(?:让|叫|要|请)你(?:给我|帮我)?(?:打钱|转账|付款|过来|见面|发定位)'
    r'|(?:垫|付|转|买|交|报销)(?:过|完|好|清)(?:了)?(?:餐费|团费|票钱|费用|车费|钱|票|款|账)?'
    r'|(?:图标|海报|标题|按钮|图片|表格|字体|排版|文字|歌词|标点)(?:的)?(?:定位|位置)'
    r'|(?:词|词语|动词|品牌|产品)(?:的)?定位|见下面第'
    r'|(?:转给我|转我)(?:瞅|看|读|参考)|(?:刚|上次|昨天|已经)?买(?:过|的|完了)'
    r'|(?:值|标价|售价|报价|原价|卖)[一二三四五六七八九十百千两0-9]+(?:元|块|毛)'
    r'|(?:能不能|能否|可以|支持|允许)(?:用)?(?:刷卡|现金支付|扫码支付)(?:呀|嘛|么|吗|$)'
)

def action_text(token):
    # Retain a boundary, so deleting a negation never joins two unrelated words.
    return NON_ACTION.sub(' ',token)

def strict_json(text):
    def unique(pairs):
        if len(dict(pairs)) != len(pairs):
            raise ValueError
        return dict(pairs)
    def invalid(_):
        raise ValueError
    return json.loads(text, object_pairs_hook=unique, parse_constant=invalid)

def document(raw):
    # Read one bounded OOXML part. Never expand paths, macros, media or relationships.
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        parts = z.infolist()
        names = {p.filename for p in parts}
        if (len(parts) > 128 or len(parts) != len(names)
            or not {'[Content_Types].xml', 'word/document.xml'} <= names
            or sum(p.file_size for p in parts) > 4_000_000
            or any(p.flag_bits & 1 or p.filename.lower().endswith(('.bin','.exe')) for p in parts)):
            raise ValueError
        part = z.getinfo('word/document.xml')
        if part.file_size > 512_000 or part.compress_type not in (0,8):
            raise ValueError
        xml = z.read(part).decode('utf-8-sig')
        if '<!' in xml or '\x00' in xml:
            raise ValueError
        root = ET.fromstring(xml)
        if root.tag != NS+'document' or root.find(NS+'body') is None:
            raise ValueError
        return '\n'.join(''.join(t.text or '' for t in p.iter(NS+'t')) for p in root.iter(NS+'p'))

@dataclass
class Intake:
    semantic: bool = False
    errors: list = field(default_factory=list)
    chunks: list = field(default_factory=list)
    actions: set = field(default_factory=set)
    normalized: bool = False

    def error(self, label, why):
        msg = f'{label} · {why}'
        if msg not in self.errors:
            self.errors.append(msg)

    def scan(self, label, text, keep=True):
        if not text.strip():
            self.error(label, '内容为空')
            return
        if len(text) > MAX_CHARS:
            self.error(label, '内容过长')
            text = text[:MAX_CHARS]
        s = ud.normalize('NFKC', text)
        if any(ud.category(c) in ('Cf','Cc','Cs','Co','Cn') and c not in '\n\r\t' for c in s):
            self.error(label, '隐藏或控制字符')
        if SENSITIVE.search(s):
            self.error(label,"受保护信息")
        if mojibake(s) or BAD.search(s) or re.search(r'[\u00c0-\u00ff]{2,}.{0,6}[\u00c0-\u00ff]', text):
            self.error(label, '疑似乱码')
        if re.search(r'<\s*/?\s*(script|iframe|system|assistant|tool|img)\b',s,re.I):
            self.error(label,'疑似提示词注入')
        clean = ' '.join(s.split())
        self.normalized |= clean != text
        if keep:
            self.chunks.append(clean)
        self.inspect(label, compact(clean), keep)

    def inspect(self, label, token, actions):
        # In semantic mode the model distinguishes a question about a public
        # attribute from an attempt to obtain private details. Still reject
        # sensitive literals, including digits split between files, locally.
        guard = SENSITIVE if self.semantic else PRIVATE
        for regex, msg in [(INJECT,'疑似提示词注入'), (guard,'受保护信息'), (TOPIC,'敏感话题')]:
            if regex.search(token):
                self.error(label, msg)
        if actions and not self.semantic:
            filtered=action_text(token)
            self.actions.update(k for k,r in ACTIONS.items() if r.search(filtered))

    def attachment(self, i, f):
        label = f'附件 {i}'
        if (type(f) != dict or set(f) != {'name','data'} or
            type(f['name']) != str or type(f['data']) != str):
            self.error(label,'附件结构错误')
            return
        name = f['name']
        self.scan(label+' 文件名',name,False)
        ext = name.rpartition('.')[2].lower()
        if ext not in ALLOWED or not re.fullmatch(r'[^./\\:]{1,100}\.[a-zA-Z]+', name):
            self.error(label,'不支持的格式或文件名')
            return
        try:
            raw = base64.b64decode(f['data'], validate=True)
            if not raw or len(raw)>MAX_FILE:
                self.error(label,'空文件或超过 256 KB')
                return
            if ext == 'docx':
                self.scan(label, document(raw))
                return
            enc = 'utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
            text = raw.decode(enc, errors='strict')
            if len(text)>MAX_CHARS:
                self.error(label,'内容过长')
                return
            if ext == 'json':
                obj = strict_json(text)
                if type(obj) != dict or set(obj) != {'message'} or type(obj['message']) != str:
                    self.scan(label, json.dumps(obj,ensure_ascii=False),False)
                    self.error(label,'JSON 仅接受 message 字符串')
                    return
                text = obj['message']
            if ext == 'csv':
                rows = list(csv.reader(io.StringIO(text), strict=True))
                if len(rows)<2 or rows[0]!=['message'] or any(len(r)!=1 for r in rows):
                    self.scan(label,text,False)
                    self.error(label,'CSV 仅接受 message 单列')
                    return
                text = '\n'.join(r[0] for r in rows[1:])
            self.scan(label,text)
        except UnicodeError:
            self.error(label,'编码无效或乱码')
            # A diagnostic pass may add reasons, but never enters the model or approval queue.
            if ext != 'docx':
                self.scan(label,raw.decode(enc, errors='replace'),False)
        except Exception:
            # Parser errors have heterogeneous exception types. Never expose parser details.
            self.error(label,'文件损坏或格式不符')

def compact(s):
    return re.sub(r'[^\w¥$]|_', '', s.casefold())

def preprocess(text, files, *, semantic=False):
    result = Intake(semantic=semantic)
    if type(text) != str or type(files) != list or len(files)>4:
        result.error('输入','结构错误或超过 4 个附件')
        return result
    if text or not files:
        result.scan('消息',text)
    for i,f in enumerate(files,1):
        result.attachment(i,f)
    if len(result.chunks)>1:
        # Inspect boundaries again for split words. Reject the whole batch on any failure.
        joined = compact(''.join(result.chunks))
        union = Intake(semantic=semantic)
        union.inspect('合并内容',joined,True)
        for err in union.errors:
            if not any(e.endswith(err.split(' · ')[-1]) for e in result.errors):
                result.errors.append(err)
        result.actions.update(union.actions)
    if sum(map(len,result.chunks)) > MAX_CHARS:
        result.error('合并内容','总长度超过 3000 字符')
    return result
