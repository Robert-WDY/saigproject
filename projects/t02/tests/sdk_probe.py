"""Independent A2A Python SDK integration. pip install a2a-sdk==1.4.1 httpx"""

import asyncio
import json
import sys
import uuid
import importlib.metadata

import httpx
from a2a.client import ClientConfig, ClientFactory, A2ACardResolver
from a2a import types
from google.protobuf.json_format import ParseDict, MessageToDict


async def probe(base):
    log = {}
    async with httpx.AsyncClient(
        trust_env=False, timeout=25, headers={"A2A-Version": "1.0"}
    ) as http:
        result = await http.post(base + "api/lab", json={})
        result.raise_for_status()
        http.headers["Authorization"] = "Bearer " + result.json()["token"]
        path = base + "agents/2"
        card = await A2ACardResolver(http, path).get_agent_card()
        assert card.supported_interfaces[0].protocol_version == "1.0"
        assert card.supported_interfaces[0].url == path + "/rpc"
        ParseDict(
            (await http.get(path + "/.well-known/agent-card.json")).json(),
            types.AgentCard(),
        )
        log.update(
            sdk=importlib.metadata.version("a2a-sdk"),
            base=base,
            agent=card.name,
            discovery=True,
        )
        c = ClientFactory(
            ClientConfig(
                streaming=False,
                httpx_client=http,
                accepted_output_modes=["application/json", "text/plain"],
            )
        ).create(card)
        terms = dict(
            item="热干面", kind="带饭", place="图书馆门口", time="12:30", fee="4"
        )

        def request(task=None):
            d = dict(action="revise" if task else "ask", terms=terms)
            m = dict(
                messageId=str(uuid.uuid4()),
                role="ROLE_USER",
                parts=[dict(data=d, mediaType="application/json")],
            )
            if task:
                m.update(contextId=task.context_id, taskId=task.id)
            return ParseDict({"message": m}, types.SendMessageRequest())

        first = request()

        async def send(r):
            stream = [ev async for ev in c.send_message(r)]
            assert len(stream) == 1
            return stream[0].task

        t = await send(first)
        log["send"] = MessageToDict(t)
        assert MessageToDict(t)["status"]["state"] == "TASK_STATE_INPUT_REQUIRED"
        assert (
            MessageToDict(t)["status"]["message"]["parts"][1]["data"]["proposal"]["fee"]
            == "6"
        )
        again = await send(first)
        assert again.id == t.id and again == t
        log["duplicate"] = "same receipt"
        terms.update(fee="6", time="12:22")
        u = await send(request(t))
        assert u.id == t.id and u.context_id == t.context_id
        log["revise"] = MessageToDict(u)["status"]
        x = await c.get_task(types.GetTaskRequest(id=u.id, history_length=2))
        assert len(x.history) == 2
        log["get"] = len(x.history)
        listed = await c.list_tasks(
            types.ListTasksRequest(context_id=t.context_id, page_size=2)
        )
        assert listed.total_size == 1 and listed.tasks[0].id == u.id
        log["list"] = listed.total_size
        y = await c.cancel_task(types.CancelTaskRequest(id=u.id))
        log["cancel"] = MessageToDict(y)["status"]["state"]
        assert log["cancel"] == "TASK_STATE_CANCELED"
        final = await c.get_task(types.GetTaskRequest(id=u.id, history_length=0))
        assert not final.history and final.status.state == y.status.state
        log["readBack"] = True
    return log


if __name__ == "__main__":
    print(
        json.dumps(
            asyncio.run(
                probe(
                    sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19502/t02/"
                )
            ),
            ensure_ascii=False,
            indent=2,
        )
    )
