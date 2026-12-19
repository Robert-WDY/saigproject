"""Local demonstration and integration API. Bind to loopback only."""
import asyncio
import os
import secrets
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import Agent, Conflict, Flash, Store, examples
from .engine import compact

HERE = Path(__file__).resolve().parent


class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=800)
    mode: str = Field(default="auto", pattern="^(auto|local|model)$")


def create_app(agent=None):
    @asynccontextmanager
    async def lifespan(app):
        client = None
        if agent is None:
            if os.getenv("SAIG_API_KEY"):
                client = Flash()
            path = os.getenv("SAIG_CORE_DB") or HERE / "state" / "sessions.sqlite3"
            app.state.core = Agent(examples(), Store(path), client)
        else:
            app.state.core = agent
        try:
            yield
        finally:
            if client:
                await client.close()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1","localhost","testserver"])

    @app.middleware("http")
    async def local(request: Request, next_handler):
        origin = request.headers.get("origin")
        if origin and origin != f"{request.url.scheme}://{request.headers['host']}":
            return JSONResponse({"error": "只接受同源请求"}, 403)
        if request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"error": "跨站请求"}, 403)
        response = await next_handler(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    def scope(scene, request):
        core = app.state.core
        if scene not in core.scenes:
            raise HTTPException(404)
        token = request.headers.get("x-session", "")
        if len(token) != 43 or not token.replace("-", "").replace("_", "").isalnum():
            raise HTTPException(401, "请创建会话")
        return core, token

    @app.get("/")
    async def home():
        return FileResponse(HERE / "index.html")

    @app.post("/api/session")
    async def start():
        return {"session": secrets.token_urlsafe(32)}

    @app.get("/api/scenes")
    async def config():
        core = app.state.core
        return {"model": core.model.name if core.model else None,
                "scenes": {k: v.name for k, v in core.scenes.items()}}

    @app.get("/api/{scene}/history")
    async def history(scene: str, request: Request):
        core, token = scope(scene, request)
        return core.history(scene, token)

    @app.delete("/api/{scene}/history")
    async def reset(scene: str, request: Request):
        core, token = scope(scene, request)
        core.clear(scene, token)
        return {"cleared": True}

    @app.post("/api/{scene}/chat")
    async def answer(scene: str, request: Request, body: Ask):
        core, token = scope(scene, request)
        try:
            return await core.chat(scene, token, body.question, mode=body.mode)
        except Conflict as exc:
            raise HTTPException(409, str(exc)) from None
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from None

    @app.post("/api/{scene}/stream")
    async def stream(scene: str, request: Request, body: Ask):
        core, token = scope(scene, request)
        queue = asyncio.Queue()

        async def emit(kind, data):
            queue.put_nowait(f"event: {kind}\ndata: {compact(data)}\n\n")

        async def produce():
            try:
                result = await core.chat(scene, token, body.question, emit, mode=body.mode)
                await emit("done", result)
            except (ValueError, Conflict) as exc:
                await emit("error", {"message": str(exc)})
            except Exception:
                await emit("error", {"message": "本轮失败，请重试。"})
            finally:
                queue.put_nowait(None)

        async def output():
            task = asyncio.create_task(produce())
            try:
                while (line := await queue.get()) is not None:
                    yield line
            finally:
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task

        return StreamingResponse(output(), media_type="text/event-stream",
                                 headers={"X-Accel-Buffering": "no"})

    return app


app = create_app()
