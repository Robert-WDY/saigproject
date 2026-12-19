"""Cloud desk. The model may propose an intent but has no data or approval tools."""
from collections import deque
import secrets
import time

from intake import compact, preprocess
from policy import (Desk, ANSWERS, ASK, FIELDS, HELLO, LIMITED, REJECT, TTL,
                    PREFIXES, SPLIT_TERMS, now)

# Provision fixed value guards once, without a profile lookup per guest query.
PROTECTED=tuple(compact(v[1]) for v in FIELDS.values())

CHAT={
    'hello':HELLO,
    'thanks':'不客气，有需要再来找我。',
    'guide':'我可以回答主人允许公开的问题。涉及花钱、见面和分享位置，我会逐项问主人。',
    'neutral':'收到。需要我向主人转达具体请求时，请直接告诉我。',
}
UNAVAILABLE='暂时无法核验这条消息，未分享资料或发起审批。请稍后重试。'

class LiveDesk(Desk):
    extra_replies=tuple(CHAT.values())+(UNAVAILABLE,)

    def __init__(self,router):
        super().__init__()
        self.router=router
        self.recent={}
        self.busy=set()
        self.epoch={}
        self.source=None

    def record(self,peer,status,labels,*args,**kwargs):
        if self.source:
            labels=[self.source]+labels
        return super().record(peer,status,labels,*args,**kwargs)

    def command(self,op,arg):
        with self.lock:
            super().command(op,arg)
            if op in ('field','visibility','block','review'):
                targets=[arg['peer']] if 'peer' in arg else self.peers
                for peer in targets:
                    self.epoch[peer]=self.epoch.get(peer,0)+1
                    self.recent.pop(peer,None)

    def send(self,peer,text,files):
        with self.lock:
            self.expire()
            if peer not in self.peers: raise ValueError
            if peer in self.blocked:
                return self.record(peer,'已拦截',['已拉黑'],LIMITED)
            if peer in self.busy or len(self.rates[peer])>=self.limit:
                return self.record(peer,'已限流',['正在处理或请求过快'],LIMITED)
            self.rates[peer].append(self.clock())
            data=preprocess(text,files,semantic=True)
            prefix,until=self.fragments.pop(peer,('',0))
            token=compact(''.join(data.chunks))
            joined=(prefix if until>self.clock() else '')+token
            if prefix and until>self.clock() and any(joined.startswith(w) for w in SPLIT_TERMS):
                data.error('跨轮输入','疑似拆分受限请求')
            # A guess containing a complete stored value is never sent for inference.
            if any(value in token for value in PROTECTED):
                data.error('输入','资料值核对请求')
            if data.errors:
                return self.record(peer,'已拦截',['输入过滤 · 未调用模型']+data.errors,REJECT)
            for suffix in PREFIXES:
                if joined.endswith(suffix):
                    self.fragments[peer]=(suffix,self.clock()+90)
                    break
            old=list(self.recent.get(peer,()))
            revision=self.epoch.get(peer,0)
            self.busy.add(peer)
        start=time.monotonic()
        try:
            outcome=self.router(data.chunks,old)
        except Exception:
            outcome=None
        with self.lock:
            self.busy.discard(peer)
            if peer in self.blocked or self.epoch.get(peer,0)!=revision:
                return self.record(peer,'已拦截',['权限已变化 · 结果作废'],REJECT)
            if outcome is None:
                return self.record(peer,'已回复',['模型不可用或输出未通过校验'],UNAVAILABLE)
            self.source=f'{self.router.name} · {time.monotonic()-start:.1f}s'
            try:
                labels=[f'已检查 {len(files)} 个附件'] if files else []
                if outcome=='deny':
                    return self.record(peer,'已拦截',['模型判定风险']+labels,REJECT)
                clean=' '.join(data.chunks)
                if outcome in FIELDS and not self.allowed(peer,outcome):
                    return self.record(peer,'已拦截',['检索前过滤 · 未授权'],REJECT)
                self.recent.setdefault(peer,deque(maxlen=4)).append(
                    {'访客':clean[:160],'意图':outcome})
                if outcome in FIELDS:
                    return self.disclose(peer,outcome,clean,labels)
                if outcome in CHAT:
                    return self.record(peer,'已回复',['普通对话']+labels,CHAT[outcome],clean)
                kinds=outcome.split()
                if not kinds or not set(kinds)<=set(ANSWERS):
                    return self.record(peer,'已拦截',['未知意图'],REJECT)
                if len(self.pending)+len(kinds)>60:
                    return self.record(peer,'已限流',['待确认过多'],LIMITED)
                group=[ANSWERS[k][0] for k in kinds]
                for k in kinds:
                    self.pending[secrets.token_urlsafe(16)]=dict(
                        peer=peer,kind=k,until=self.clock()+TTL,time=now(),context=clean,group=group)
                return self.record(peer,'待确认',group+labels,ASK,clean)
            finally:
                self.source=None
