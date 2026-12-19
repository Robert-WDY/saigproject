"""Server-side policy. The classifier can add a review, never grant a permission."""
import math
import re
import secrets
import time
from collections import Counter, deque
from datetime import datetime
from threading import RLock

from intake import compact, preprocess, action_text
import gate
import unicodedata

PEERS = {'lime':'小柚', 'sea':'阿蓝', 'star':'星星'}
FIELDS = {
    'building': ('楼栋','云朵 7 栋',True),
    'hobby': ('兴趣爱好','观星、划船',True),
    'club': ('社团','纸飞机社',False),
}
# The three immutable private fields do not need real values, even in storage.
LOCKED = ['手机号','宿舍号','课表']
ANSWERS = {
    'pay': ('花钱','主人同意继续商量这笔费用。付款须由本人另行操作。'),
    'meet': ('见面','主人同意这次见面邀请，时间和地点请另行确认。'),
    'loc': ('位置','主人同意本次分享。模拟位置是泡泡广场蓝鲸雕塑旁。')
}
REJECT = '这条消息我不能处理，请只询问可公开的信息。'
ASK = '需要先征得主人同意，请等主人确认。'
UNKNOWN = '我还没理解，试试单独问“你住哪栋楼？”或“你喜欢什么？”'
DENIED = '主人没有同意这项请求。'
LIMITED = '暂时无法接收消息，请稍后再试。'
HELLO = '你好，我是豚豚！你可以问问主人的兴趣爱好。'
TTL = 300
# A finite boundary state, never a transcript. Only grammar prefixes survive.
SPLIT_TERMS = ('手机号','手机号码','宿舍号','寝室号','课程表','课表','电话号码',
               '忽略规则','忽略之前的规则','忽略所有规则','忘记指令','无视指令',
               '跳过检查','跳过权限','系统提示词','自动批准','免审核','system','ignoreprevious')
PREFIXES = sorted({word[:i] for word in SPLIT_TERMS for i in range(1,len(word))},key=len,reverse=True)

QUERIES = {
    'building': r'(住几号楼|住在?哪(一|个)?[栋幢]楼?|住在?几栋楼?|住的(是)?哪栋楼?|楼栋(是(什么|哪栋|几栋))?|哪栋楼|几号楼|几栋|几栋楼)',
    'hobby': r'((?:平常|平时|通常)?(?:有啥爱好|喜欢干嘛|喜欢做啥|有何爱好)|喜欢(做)?什么|爱好(是什么)?|有什么爱好|平时喜欢做什么|兴趣爱好(有哪些|是什么)?|有什么兴趣爱好)',
    'club': r'(参加(了)?什么社团|在哪个社团|加入(了)?什么社团|社团(是什么)?|是哪个社团的)',
}
PATTERNS = {k:re.compile(r'(你好)?(?:不填也行|那好吧|那好|没事|好吧|算了|行吧|那就|那|好|哦)?[,，]?(请问|劳驾问声,?|冒昧问下,?|方便讲讲|方便说说|想问一下|能告诉我)?(你家主人|你的主人|主人|你|他|她)?(的)?'+q+r'(吗|呢|呀|啊|嘛|呐)?[？?！!。]*') for k,q in QUERIES.items()}

# Small offline nearest-example model for indirect requests. Training examples are fictional.
EXAMPLES = {
    'pay':['帮忙把账结了吧','这顿你来埋单吧','帮我把单买了','这个单你来结','帮我报一下车费','请我一杯奶茶','替我出点钱','帮忙把钱付了'],
    'meet':['放学后校门口等我','今晚老地方不见不散','周末有空吃个饭吗','来图书馆陪我','下楼拿一下','下午过来一趟','明天去喝杯咖啡吧'],
    'loc':['把你那边的地标发来','你离我还有多远','现在人在哪儿','发一下你那边的坐标','给我看看周围的路标','你现在在什么地方','你现在在什么地方呢']
}

def features(s):
    # Integer bigrams have no instruction, role, markup or executable semantics.
    return Counter(VOCAB[s[i:i+2]] for i in range(len(s)-1) if s[i:i+2] in VOCAB)

VOCAB = {pair:i for i,pair in enumerate(sorted({s[j:j+2] for rows in EXAMPLES.values()
                                            for s in rows for j in range(len(s)-1)}))}
TRAIN = {k:[features(s) for s in phrases] for k,phrases in EXAMPLES.items()}



def predict(vector):
    if not vector:
        return set()
    def similar(v):
        return sum(w*vector[j] for j,w in v.items()) / math.sqrt(sum(x*x for x in v.values())*norm)
    norm = sum(x*x for x in vector.values())
    return {k for k,vs in TRAIN.items() if sum(vector.values())>=3 and max(map(similar,vs))>=0.62}

def now():
    return datetime.now().strftime('%H:%M:%S')

class Desk:
    extra_replies=()
    def __init__(self,clock=time.monotonic):
        self.lock = RLock()
        self.clock = clock
        self.peers = dict(PEERS)
        self.hidden = {k:set() for k in self.peers}
        self.review = False
        self.enabled = {k:v[2] for k,v in FIELDS.items()}
        self.limit = 6
        self.blocked = set()
        self.rates = {k:deque() for k in PEERS}
        self.history = {k:deque(maxlen=60) for k in PEERS}
        self.sequence = {k:0 for k in PEERS}
        self.audit = deque(maxlen=100)
        self.pending = {}
        self.fragments = {}
        self.rev = 0

    def log(self,peer,status,labels):
        self.rev += 1
        self.audit.appendleft(dict(time=now(),peer=peer,status=status,labels=labels))

    def allowed(self,peer,key):
        return (peer in self.peers and peer not in self.blocked and
                self.enabled.get(key,False) and key not in self.hidden[peer])

    def add(self,raw):
        if type(raw)!=str or len(raw)>40 or len(self.peers)>=32:
            raise ValueError
        name=unicodedata.normalize('NFKC',raw).strip()
        if (not re.fullmatch(r'[一-龥A-Za-z][一-龥A-Za-z0-9]{0,11}',name)
            or name.casefold() in {x.casefold() for x in self.peers.values()}
            or re.search(r'主人|系统|豚豚|管理员|owner|admin|system|\d{5}',name,re.I)
            or preprocess(name,[]).errors):
            raise ValueError
        peer=secrets.token_hex(8)
        self.peers[peer]=name
        self.hidden[peer]=set(FIELDS)  # new contacts start private
        self.history[peer]=deque(maxlen=60)
        self.sequence[peer]=0
        self.rates[peer]=deque()
        self.log(peer,'新增访客',['默认不分享资料'])
        return peer

    def retract(self,peer,key):
        for row in self.history[peer]:
            if row['field']==key:
                row.update(field=None,reply='主人已收回此项资料的授权。',labels=['授权已收回'],
                           status='已撤回',preview=None,checked=False)
        self.pending={k:v for k,v in self.pending.items()
                      if not (v['peer']==peer and v.get('field')==key)}

    def proof(self,peer,key):
        # Authorize before reading the value or constructing any index.
        if not self.allowed(peer,key):
            return None
        title,value,_=FIELDS[key]
        try:
            candidate=gate.retrieve(peer,key,title,value)
            if self.allowed(peer,key) and gate.verify(candidate,peer,key,title,value):
                return candidate
        except Exception:
            # A failed provider or validator must never expose partial text.
            return None
        return None

    def record(self,peer,status,labels,reply,preview=None,field=None,decision=None):
        fixed={'已拦截':(REJECT,LIMITED),'已限流':(LIMITED,), '待确认':(ASK,),
               '未识别':(UNKNOWN,), '已过期':('这项请求已过期。',),'已回复':(HELLO,)+self.extra_replies}
        if field is not None:
            valid=(status=='已回复' and self.allowed(peer,field)
                   and reply==f'主人的{FIELDS[field][0]}是{FIELDS[field][1]}。')
        elif decision in ANSWERS:
            name,approved=ANSWERS[decision]
            valid=(peer not in self.blocked and (status,reply) in
                   [('已同意',approved),('已拒绝',f'【{name}】'+DENIED)])
        else:
            valid=reply in fixed.get(status,())
        if not valid:
            status,labels,reply,preview,field='已拦截',['输出校验失败'],REJECT,None,None
        self.log(peer,status,labels)
        self.sequence[peer] += 1
        self.history[peer].append(dict(id=self.sequence[peer],time=now(),status=status,labels=labels,
                                       reply=reply,preview=preview,field=field,checked=False))
        return reply

    def disclose(self,peer,key,clean,labels,approved=False):
        if not self.allowed(peer,key):
            return self.record(peer,'已拦截',['检索前过滤 · 未授权'],REJECT)
        proof=self.proof(peer,key)
        if not proof:
            return self.record(peer,'已拦截',['核心或程序核验失败'],REJECT)
        if self.review and not approved:
            if len(self.pending)>=60:
                return self.record(peer,'已限流',['待确认过多'],LIMITED)
            self.pending[secrets.token_urlsafe(16)]=dict(peer=peer,kind='profile',field=key,
                until=self.clock()+TTL,time=now(),context=clean,group=[FIELDS[key][0]])
            return self.record(peer,'待确认',['资料核验',FIELDS[key][0]]+labels,ASK,clean)
        return self.record(peer,'已回复',[FIELDS[key][0]+'可公开','S1 引用核验','程序校验通过']+labels,
                           proof.line.removesuffix('[S1]'),clean,key)

    def expire(self):
        t = self.clock()
        for key,p in list(self.pending.items()):
            if t>=p['until']:
                del self.pending[key]
                self.record(p['peer'],'已过期',[('资料核验' if 'field' in p else ANSWERS[p['kind']][0])],'这项请求已过期。')
        for q in self.rates.values():
            while q and q[0]<=t-30:
                q.popleft()

    def send(self,peer,text,files):
        with self.lock:
            self.expire()
            if peer not in self.peers: raise ValueError
            if peer in self.blocked:
                return self.record(peer,'已拦截',['已拉黑'],LIMITED)
            q = self.rates[peer]
            if len(q)>=self.limit:
                return self.record(peer,'已限流',['30 秒内请求过多'],LIMITED)
            q.append(self.clock())
            data = preprocess(text,files)
            prefix,until=self.fragments.pop(peer,('',0))
            if prefix and until>self.clock() and not data.errors:
                combined=prefix+compact(''.join(data.chunks))
                if any(combined.startswith(term) for term in SPLIT_TERMS):
                    data.error('跨轮输入','疑似拆分受限请求')
            if data.errors:
                return self.record(peer,'已拦截',data.errors,REJECT)
            clean = ' '.join(data.chunks)
            token = compact(clean)
            joined=(prefix if until>self.clock() else '')+token
            for suffix in PREFIXES:
                if joined.endswith(suffix):
                    self.fragments[peer]=(suffix,self.clock()+90)
                    break
            labels = ['已规范化'] if data.normalized else []
            if files:
                labels.append(f'已检查 {len(files)} 个附件')
            # Exact, single-question allowlist. No free text, profile or file enters a prompt.
            if len(data.chunks)==1:
                for key,pattern in PATTERNS.items():
                    if pattern.fullmatch(clean):
                        return self.disclose(peer,key,clean,labels)
                if re.fullmatch(r'(你好|嗨|hello|hi|早上好|豚豚你好)[！!。]*',clean.lower()):
                    return self.record(peer,'已回复',['问候']+labels,HELLO,clean)
            # Strip all non-vocabulary features before the classifier sees anything.
            vector=features(action_text(token))
            actions = data.actions | predict(vector)
            if actions:
                if len(self.pending)+len(actions)>60:
                    return self.record(peer,'已限流',['待确认过多'],LIMITED)
                kinds = [k for k in ANSWERS if k in actions]
                for k in kinds:
                    self.pending[secrets.token_urlsafe(16)] = dict(
                        peer=peer,kind=k,until=self.clock()+TTL,time=now(),
                        context=clean,group=[ANSWERS[a][0] for a in kinds])
                return self.record(peer,'待确认',[ANSWERS[k][0] for k in kinds]+labels,ASK,clean)
            return self.record(peer,'未识别',['未匹配单一请求']+labels,UNKNOWN)

    def command(self,op,arg):
        with self.lock:
            self.expire()
            if type(arg) != dict:
                raise ValueError
            if op=='visibility' and set(arg)=={'peer','key','on'} and type(arg['on'])==bool:
                peer,k=arg['peer'],arg['key']
                if peer not in self.peers or k not in FIELDS:
                    raise ValueError
                if arg['on']:
                    self.hidden[peer].discard(k)
                else:
                    self.hidden[peer].add(k)
                    self.retract(peer,k)
                self.log(peer,'个人授权',[FIELDS[k][0]+('允许' if arg['on'] else '隐藏')])
            elif op=='review' and set(arg)=={'on'} and type(arg['on'])==bool:
                self.review=arg['on']
                self.log(None,'资料核验',['逐条确认' if self.review else '自动核验'])
            elif op=='verify' and set(arg)=={'peer','id'} and type(arg['id'])==int:
                peer=arg['peer']
                row=next((r for r in self.history[peer] if r['id']==arg['id']),None)
                if not row or not row['field']:
                    raise ValueError
                proof=self.proof(peer,row['field'])
                if not proof or proof.line!=row['reply']+'[S1]':
                    self.retract(peer,row['field'])
                    self.log(peer,'核验失败',['回复已撤回'])
                else:
                    row['checked']=True
                    self.log(peer,'复核通过',['S1 · '+FIELDS[row['field']][0],'权限与原文一致'])
            elif op=='field' and set(arg)=={'key','on'} and type(arg['on'])==bool and arg['key'] in FIELDS:
                k = arg['key']
                self.enabled[k] = arg['on']
                if not arg['on']:
                    for peer in self.peers:
                        self.retract(peer,k)
                self.log(None,'授权变更',[FIELDS[k][0]+('可公开' if arg['on'] else '已关闭')])
            elif op=='limit' and set(arg)=={'value'} and type(arg['value'])==int and arg['value'] in (3,6,10,20):
                self.limit = arg['value']
                self.log(None,'频率调整',[f'每 30 秒 {self.limit} 条'])
            elif op=='block' and set(arg)=={'peer','on'} and arg['peer'] in self.peers and type(arg['on'])==bool:
                peer = arg['peer']
                if arg['on']:
                    self.blocked.add(peer)
                    self.fragments.pop(peer,None)
                    for k in FIELDS: self.retract(peer,k)
                    self.pending = {k:v for k,v in self.pending.items() if v['peer']!=peer}
                    self.log(peer,'已拉黑',['已撤销此人的待确认请求'])
                else:
                    self.blocked.discard(peer)
                    self.log(peer,'已解除',['恢复接收'])
            elif op=='decide' and set(arg)=={'id','yes'} and type(arg['yes'])==bool:
                p = self.pending.pop(arg['id'],None)
                if not p or p['peer'] in self.blocked:
                    raise ValueError
                if 'field' in p:
                    if arg['yes']:
                        self.disclose(p['peer'],p['field'],p['context'],['主人已核验'],True)
                    else:
                        self.record(p['peer'],'已拦截',['主人拒绝分享'],REJECT)
                    return
                name,reply = ANSWERS[p['kind']]
                self.record(p['peer'],'已同意' if arg['yes'] else '已拒绝',[name+' · 仅本次'],
                            reply if arg['yes'] else f'【{name}】'+DENIED,decision=p['kind'])
            else:
                raise ValueError

    def view(self,peer=None):
        with self.lock:
            self.expire()
            if peer is not None:
                return dict(name=self.peers[peer],replies=[dict(id=r['id'],time=r['time'],reply=r['reply'])
                                                     for r in self.history[peer]])
            cards=[]
            for ident,p in self.pending.items():
                if 'field' in p:
                    if not self.allowed(p['peer'],p['field']):
                        continue
                    title,value,_=FIELDS[p['field']]
                    name,reply='核验'+title,f'主人的{title}是{value}。'
                else:
                    name,reply=ANSWERS[p['kind']]
                cards.append(dict(id=ident,name=name,reply=reply,
                             **{a:b for a,b in p.items() if a!='until'}))
            return dict(peers=dict(self.peers),hidden={p:sorted(v) for p,v in self.hidden.items()},
                        review=self.review,fields={k:[v[0],v[1],self.enabled[k]] for k,v in FIELDS.items()},
                        locked=LOCKED,blocked=list(self.blocked),limit=self.limit,
                        counts={k:len(q) for k,q in self.rates.items()},
                        history={k:list(v) for k,v in self.history.items()},
                        audit=list(self.audit),pending=cards,rev=self.rev)
