"""Only successful turns enter the window. No global shared user profile."""
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path


class Conflict(Exception):
    pass


class Store:
    def __init__(self, path, *, archive=True):
        self.archive = archive
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self.connect()) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("""CREATE TABLE IF NOT EXISTS sessions(
                scope TEXT PRIMARY KEY, rev INTEGER NOT NULL, state TEXT NOT NULL,
                updated INTEGER NOT NULL DEFAULT (unixepoch()))""")
            db.execute("""CREATE TABLE IF NOT EXISTS originals(
                scope TEXT NOT NULL, turn INTEGER NOT NULL, q TEXT NOT NULL,
                PRIMARY KEY(scope,turn))""")

    def connect(self):
        return sqlite3.connect(self.path, timeout=2)

    def read(self, scope):
        with closing(self.connect()) as db:
            row = db.execute("SELECT rev,state FROM sessions WHERE scope=?", (scope,)).fetchone()
        if not row:
            return 0, {"turns": [], "facts": {}, "topic": [], "seq": 0}
        return row[0], json.loads(row[1])

    def save(self, scope, rev, state):
        body = json.dumps(state, ensure_ascii=False)
        with closing(self.connect()) as db, db:
            if rev:
                cur = db.execute("""UPDATE sessions SET rev=rev+1,state=?,updated=unixepoch()
                                WHERE scope=? AND rev=?""", (body, scope, rev))
            else:
                cur = db.execute("INSERT OR IGNORE INTO sessions(scope,rev,state) VALUES(?,1,?)",
                                 (scope, body))
            if cur.rowcount != 1:
                raise Conflict("请刷新会话后再试")
            if not self.archive:
                return
            # Backfill the surviving window of older versions on the next write.
            db.executemany("INSERT OR IGNORE INTO originals(scope,turn,q) VALUES(?,?,?)",
                           [(scope, row["turn"], row["q"]) for row in state["turns"]])

    def original(self, scope, number):
        with closing(self.connect()) as db:
            row = db.execute("SELECT q FROM originals WHERE scope=? AND turn=?", (scope,number)).fetchone()
        return row[0] if row else None

    def find_original(self, scope, query):
        """Extract a verbatim earlier statement rather than guessing a paraphrase."""
        def tokens(s):
            return set(re.findall(r"(?=([\u4e00-\u9fff]{2}))", s)) | set(re.findall(r"[a-zA-Z0-9]{2,}",s.lower()))
        key = re.sub(r"之前|以前|刚才|当时|最早|还记得|提过|说过|说的|我说|我提|我的|我在|多少|什么|哪里|哪儿|怎么|是不是|来着|叫啥|几号|哪个|记得|告诉过你|记住|第\d+轮", " ",query)
        wanted = tokens(key)
        if not wanted:
            return None
        winner = None
        best = 0
        with closing(self.connect()) as db:
            for turn, text in db.execute("SELECT turn,q FROM originals WHERE scope=? ORDER BY turn DESC",(scope,)):
                if QUERY.search(text) or HYPOTHETICAL.search(text):
                    continue
                overlap = len(wanted & tokens(text))
                if overlap > best:
                    best = overlap
                    winner = (turn,text)
        return winner if best >= min(2,len(wanted)) else None

    def reset(self, scope):
        # Keep the version fence so an old in-flight request cannot restore cleared data.
        with closing(self.connect()) as db, db:
            db.execute("DELETE FROM originals WHERE scope=?", (scope,))
            db.execute("""INSERT INTO sessions(scope,rev,state) VALUES(?,1,?)
                       ON CONFLICT(scope) DO UPDATE SET rev=rev+1,state=excluded.state,
                       updated=unixepoch()""",
                       (scope, '{"turns":[],"facts":{},"topic":[],"seq":0}'))


SENSITIVE = re.compile(
    r"(?<!\d)(?:1[3-9]\d{9}|\d{17}[\dXx]|\d{13,19})(?!\d)|"
    r"sk-[\w-]{12,}|[\w.+-]+@[\w.-]+\.\w+|(?:密码|身份证号|护照号|API.?KEY|password)\s*[:：是为]\s*\S", re.I)
COMMAND = re.compile(r"^(?:请)?(?:帮我)?(?:记住|记下|记一下|remember)\s*[:：,，]?\s*(.+)", re.I)
BUDGET = re.compile(r"(?:预算|改成|改到|只有|只带了|budget(?: is)?)\s*(?:是|为|改成|改到|有|[:：])?\s*(\d{1,6}(?:\.\d{1,2})?)(?![\d.])", re.I)
DIGITS = "零一二三四五六七八九"
CN = r"[零一二两三四五六七八九十百千]+"
PINNED = ("称呼","预算","偏好","同行人")
HYPOTHETICAL = re.compile(r"如果|假设|假如|要是|举例|比如|万一|是不是|假装|比方|假定")
OTHER = re.compile(r"(?:朋友|同事|室友|同学|同伴|闺蜜|家人|[他她]们?|小孩|孩子|老公|老婆|妈妈|爸爸)(?:的|说|有|想|叫|预算|喜欢|只有|只带|让我)")
QUERY = re.compile(r"多少|什么|啥|怎么|咋|谁|哪位|几[元块]|叫啥|还记得|记不记得|记得吗|多少|吗[？?]?$|呢[？?]?$|[？?]$")
FIELDS = {
    "称呼": r"我叫|我的?名字|称呼我|我的?称呼|喊我|叫我|管我叫|叫啥名|我是谁|my name",
    "预算": r"预算|多少钱来着|还剩多少钱|budget",
    "偏好": r"喜欢|偏好|偏爱|爱好|口味|爱吃|爱喝|爱看",
    "同行人": r"和谁|带谁|跟谁|同行|跟我一起|谁陪|带了谁|跟着谁|谁一块",
}


def arabic(s):
    s = s.replace("两", "二")
    if all(c in DIGITS for c in s):
        return int("".join(str(DIGITS.index(c)) for c in s))
    total = n = 0
    for c in s:
        if c in DIGITS:
            n = DIGITS.index(c)
        else:
            total += (n or 1) * {"十":10, "百":100, "千":1000}[c]
            n = 0
    return total + n


def money_text(q):
    return re.sub(rf"({CN})(?=\s*(?:块|元|圆))", lambda m:str(arabic(m[1])),q)


def memory_row(state, q, value):
    return {"value":value, "turn":state["seq"], "quote":q}


def remember(state, q):
    """Pin first-person facts. Never infer persistent facts from model replies."""
    cmd = COMMAND.match(q)
    raw = (cmd[1] if cmd else q).strip(" 。！!")
    if HYPOTHETICAL.search(raw) or re.search("别人说|他说|她说|原话是|妈妈说|朋友说",raw):
        return []
    additions = {}
    for phrase in re.split(r"[，,。！!；;\n]",raw):
        part = phrase.strip()
        if not part or OTHER.search(part) or re.search("能不能叫我|叫什么|叫我什么|叫我啥|我叫啥|不(?:要|用|再)?叫我|别叫我",part):
            continue
        if not QUERY.search(part):
            m = re.search(r"(?:^|嗨|你好|以后|改|往后|以后请|今后|直接|你可以|大家都|大家|请|你就|就|还是|以后就|你也|麻烦)(?:我叫|叫我|称呼我为?|喊我|管我叫|我的名字是|my name is |call me )\s*([\w· -]{1,20})$",part,re.I)
            if m:
                name = re.sub(r"(?:就好啦?|就行了?|好了|就可以了?|吧|啊|呀|啦|哈)$","",m[1]).strip()
                if name and not re.search(r"什么|多少|怎么|啥|谁|吗|送|拿|去|订|帮|推荐|提醒|名字$|你$|回来|起床", name):
                    additions["称呼"] = name
            m = re.match(r"^(?:我|本人)?(?:平时|比较|更|最|特别)?(?:喜欢|偏爱|我的偏好是|I like )(.{1,48})$",part,re.I)
            if m and not re.search("推荐|能买|啥|什么|谁|吗",m[1]):
                additions["偏好"]=m[1].strip()
            m = re.search(r"(?:我(?:们)?(?:这次|这回)?(?:带着|带了|跟着|和|跟|陪着|陪))我?([\u4e00-\u9fff]{1,10}?)(?:一起(?:来|去)?|一块|出门|出行|来的|住店|同行|过来|来|入住|旅游|去玩)?$",part)
            if m and re.search(r"爸|妈|爷|奶|外婆|外公|姥|朋友|爱人|哥哥|弟弟|姐姐|妹妹|同事|孩子|儿子|女儿|丈夫|妻子|同学|先生|太太",m[1]):
                additions["同行人"]=m[1]
        normalized = money_text(part)
        budget = BUDGET.search(normalized)
        if not budget:
            budget = re.search(r"(?:^|我有|就|带了|剩下|还剩|口袋里|兜里)(\d{1,6}(?:\.\d+)?)\s*(?:块|元|圆)(?:钱)?(?:能买|买什么|以内|预算|能拿|能选|够买|$)",normalized)
        if budget and not re.search(r"预算是?多少|不是|对吧|是不是|吗[？?]?$|多少钱来着",part):
            if "预算" in part or "budget" in part.lower() or re.search("元|块|圆",part):
                additions["预算"] = budget[1] + " 元"
    if cmd and not additions and not OTHER.search(raw):
        pair = re.fullmatch(r"([^=：:]{1,12})[=：:](.{1,80})", raw)
        if pair:
            key, value = pair[1].strip(),pair[2].strip()
            if key and value and key not in ("预算",):
                additions[key]=value
        elif len(raw)<=100:
            additions["备注"]=raw
    interest = re.search(r"(?:我|本人)对([^，。！？,!?]{1,36})感兴趣",raw)
    if interest and not OTHER.search(raw) and not QUERY.search(raw):
        additions["偏好"]=interest[1]
    for field,value in additions.items():
        state["facts"].pop(field,None)
        state["facts"][field] = memory_row(state,q,value)
    while len(state["facts"])>64:
        del state["facts"][next(k for k in state["facts"] if k not in PINNED)]
    return list(additions)


def quote(number, text, verb="说的是"):
    # Quoted text can itself contain literal citation-like strings.
    shown = re.sub(r"\[([A-Z]\d+)\]", r"［\1］", text)
    return f"你第 {number} 轮{verb}「{shown}」[H1]", [
        {"id":"H1","title":f"第 {number} 轮 · 你的原话","text":text}]


def recall(state, q, changed, store, scope):
    past = state["turns"]
    turn = re.search(rf"(?:第\s*(\d{{1,6}}|{CN})\s*(?:句|条|轮|次)|最初|最开始|开头)",q)
    previous = re.search(r"我(?:上(?:一)?(?:句|条|轮)|刚才|刚刚|刚).*?(?:问|说|聊)|what did i (?:just )?(?:say|ask)",q,re.I)
    if (turn and re.search("原话|说|问|内容|聊|话是",q)) or previous:
        index = (turn[1] or "1") if turn else str(state["seq"]-1)
        number = int(index) if index.isdigit() else arabic(index)
        hit = next((h["q"] for h in past if h["turn"]==number),None)
        if not hit and 0 < number < state["seq"]:
            hit = store.original(scope,number)
        if not hit:
            return "这轮原话不在当前会话的可查范围内。", []
        return quote(number,hit)
    if re.fullmatch(r"(?:早上好|早安|午安|下午好|晚上好|你好呀?|您好|hi|hello)[！!。]?",q,re.I):
        name=state["facts"].get("称呼")
        if name:
            return f"{name['value']}，你好！[M1]", [{"id":"M1","title":f"第 {name['turn']} 轮 · 称呼","text":name["quote"]}]
    if OTHER.search(q) and not changed and not QUERY.search(q) and not re.search("推荐|买|问|要不要|能不能|帮我",q):
        return "明白，我不会把对方的资料记成你的。", []
    cmd = COMMAND.match(q)
    if cmd and not changed:
        return "未记下这条信息。请用简短的本人陈述，或用「记住字段=内容」。", []
    fields = []
    all_facts = re.search("记住了什么|我的记忆|记了些啥|记得我哪些|what do you remember",q,re.I)
    if not changed and (QUERY.search(q) or re.search(r"来着|还记得|记得我|忘了没|what is my",q,re.I)):
        fields = [k for k,pat in FIELDS.items() if re.search(pat,q,re.I)]
        fields += [k for k in state["facts"] if k not in PINNED and k in q]
        if re.search(r"能买|够买|买得起|能选|推荐|适合|能拿|买啥|买什么|有啥|能喝|什么花|哪款|怎么花|想买",q):
            return None
    if not (fields or all_facts or changed) and re.search("之前|我说过|提过|还记得|我说的|说过的|当时|来着",q):
        hit = store.find_original(scope,q)
        if hit:
            return quote(*hit,verb="提到过")
    if not (all_facts or fields or cmd or (changed and not re.search(r"[？?]|买|推荐|想问|能否|哪些|怎么|几点|能拿|有啥|够不够",q))):
        return None
    wanted = list(state["facts"]) if all_facts else (changed or fields)
    refs,lines=[],[]
    for key in dict.fromkeys(wanted):
        fact=state["facts"].get(key)
        if not fact:
            continue
        ref=f"M{len(refs)+1}"
        refs.append({"id":ref,"title":f"第 {fact['turn']} 轮 · 你的原话","text":fact["quote"]})
        label = {"称呼":"我会叫你", "预算":"你的预算是","偏好":"你喜欢","同行人":"和你同行的是"}.get(key,key+"为")
        lines.append(f"{label}{fact['value']} [{ref}]")
    if not lines:
        return "这次对话还没有记录这项信息。", []
    return ("记下了，" if changed else "") + "，".join(lines),refs
