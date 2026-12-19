"""Offline first pass shared by Agent and hosted apps. No network or disk I/O."""
import re
from .memory import recall, remember

def introduction(scene, q, online):
    line = re.sub(r"[\s，,。！!？?~～]+", "", q.lower())
    if line in ("谢谢", "多谢", "谢谢你", "谢啦", "thanks"):
        return "不客气！"
    if line in ("在吗", "在不在", "你好", "你好呀", "你好啊", "您好", "嗨", "hi", "hello",
                "早上好", "早安", "下午好", "晚上好", "能聊聊吗", "可以聊天吗"):
        return "在呢，我是小岸。今天想聊点什么？" if scene.conversational else f"你好，我是{scene.name}。想了解什么？"
    if not re.fullmatch(r"(?:你好|请问|说说|介绍一下)?(?:你|你们|这里|这个助手)?(?:都有|有|会|能|可以|是|叫|支持|能做|能干|能干点|可以做|能帮我做|能帮我|都能做|都能干|都可以做|能帮我干)?(?:什么|啥|哪些|谁|干嘛)(?:用|功能|能力|事情|事|服务|名字|忙|的)?[呀啊呢吗不]?",line) and line not in ("自我介绍","介绍一下自己","介绍下自己","你是干什么的","你是做什么的","怎么用","怎么使用","help","whatcanyoudo"):
        return None
    if line in ("什么","啥","谁","哪些","干嘛","是什么","有什么","有啥","会什么","什么功能","有啥的"):
        return None
    if scene.conversational:
        intro = ("我是小岸，可以陪你聊天、帮你想点子、改文案，或者一起把一件难办的事理清楚。"
                 if online else "我是小岸。当前只用本地资料，可以记住称呼、查对话原话、介绍江岸老建筑。")
        return intro + "\n你可以直接说「以后叫我小满」，再接着聊。上方还能切换到酒店、店铺或企业访谈。"
    example = {"江岸老街":"查老建筑的年代、地址和故事。比如问我「巴公房子谁建的」，再问「它在哪儿」",
               "住客助手":"介绍入住、早餐、寄存等住店政策。比如问「周末早餐几点结束」",
               "问策访谈":"帮你梳理企业的业务难题和试点建议。先说说最费时间的一件事"}
    return f"我是{scene.name}助手，可以" + example.get(scene.name,"按预算挑商品、查价格和营业时间") + "。我也能记住你的称呼。想随便聊聊，可以切到「自由对话」。"


def local_turn(scenes, scene, state, q, store, scope, mode="auto", online=True):
    state["seq"] += 1
    changed = remember(state, q)
    direct = recall(state, q, changed, store, scope)
    route = "memory"
    if scene.conversational and not re.search("原话|第.+轮|刚才说|记住|叫我什么|我叫什么",q):
        if re.search("帮我|请你|写一|聊聊|想聊|怎么办|给我|讲个|出个|想听|翻译|润色", q):
            direct = None
    if not direct and (intro := introduction(scene,q,online and mode!="local")):
        direct = (intro, [])
        route = "greeting"
    if not direct and scene.conversational and "street" in scenes:
        street = scenes["street"]
        if (any(a and a in q for d in street.docs.values() for a in d.get("aliases",[]))
            or state["topic"] and re.search("这栋|那栋|这座|它|谁建|哪年|地址|建成|在哪条街|原来干嘛",q)):
            scene = street
    if not direct and mode != "model" and scene.fast:
        direct = scene.fast(q, state, scene)
        route = "local"
    return scene, direct, route
