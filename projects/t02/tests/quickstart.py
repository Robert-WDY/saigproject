import json, uuid
from urllib.request import Request, urlopen

base = "https://projects.wuduoyi.cn/t02/"


def call(url, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    req = Request(url, data, headers or {})
    with urlopen(req, timeout=20) as reply:
        return json.load(reply)


card = call(base + "agents/2/.well-known/agent-card.json")
url = card["supportedInterfaces"][0]["url"]
assert url == base + "agents/2/rpc"
key = call(base + "api/lab", {}, {"Content-Type": "application/json"})
auth = {
    "Authorization": "Bearer " + key["token"],
    "A2A-Version": "1.0",
    "Content-Type": "application/json",
}


def rpc(method, params):
    body = dict(jsonrpc="2.0", id=str(uuid.uuid4()), method=method, params=params)
    response = call(url, body, auth)
    if "error" in response:
        raise RuntimeError(response["error"])
    return response["result"]


terms = dict(kind="带饭", item="热干面", time="12:30", place="图书馆门口", fee="4")


def ask(task=None):
    data = dict(action="revise" if task else "ask", terms=terms)
    msg = dict(
        role="ROLE_USER",
        messageId=str(uuid.uuid4()),
        parts=[dict(mediaType="application/json", data=data)],
    )
    if task:
        msg.update(taskId=task["id"], contextId=task["contextId"])
    return rpc("SendMessage", {"message": msg})["task"]


t = ask()
print(t["status"]["message"]["parts"])
terms.update(fee="6")
u = ask(t)
assert u["id"] == t["id"]
print(rpc("GetTask", {"id": u["id"]})["status"]["state"])
print(rpc("ListTasks", {"contextId": u["contextId"]})["totalSize"])
print(rpc("CancelTask", {"id": u["id"]})["status"]["state"])
