"""Local launcher. One app, one SQLite database, optional LAN binding on request."""

import argparse
import asyncio
import ipaddress
import json
from pathlib import Path
import secrets
import sys
import webbrowser

import aiohttp
from aiohttp import web
from server import application, as_json, lan_ip

ROOT = Path(__file__).resolve().parent
ADDRESS = "127.0.0.1"
PRIVATE = tuple(ipaddress.ip_network(x) for x in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def report(info, open_browser):
    print(f"店主电脑  {info['local']}", flush=True)
    if info.get("share"):
        print(
            f"手机同网  {info['share']}\n请在店主工作台打开「体验各端」并使用对应的二维码。只在可信的同一局域网使用。",
            flush=True,
        )
    else:
        print("当前只允许本机访问。双击「手机同网启动.cmd」可打开同网入口。", flush=True)
    if open_browser:
        webbrowser.open(info["local"])


class Desktop:
    def __init__(self, folder):
        self.file = folder / "instance.json"
        self.secret = secrets.token_urlsafe(24)
        self.lan = None
        self.share = ""
        self.port = 0
        self.stop = asyncio.Event()
        self.lock = asyncio.Lock()
        self.app = application(str(folder / "shop.db"))
        self.app["desktop"] = self
        self.app.middlewares.insert(0, self.restrict)
        self.app.router.add_post("/_local", self.change)
        self.runner = web.AppRunner(self.app, access_log=None, shutdown_timeout=2)

    @property
    def info(self):
        return {"local": f"http://{ADDRESS}:{self.port}/", "share": self.share}

    @web.middleware
    async def restrict(self, req, handler):
        # The desktop edition has no reverse proxy. Stop existing keep-alive
        # connections from reading after the operator switches back to local mode.
        if req.remote != ADDRESS and (not self.share or req.path == "/_local"):
            raise web.HTTPForbidden()
        return await handler(req)

    async def change(self, req):
        if not secrets.compare_digest(req.headers.get("X-Local-Control", "").encode(), self.secret.encode()):
            raise web.HTTPForbidden()
        mode = (await req.json()).get("mode")
        if mode == "stop":
            asyncio.get_running_loop().call_later(0.15, self.stop.set)
            return as_json({"stopping": True})
        async with self.lock:
            try:
                if mode in ("local", "lan"):
                    await self.bind_lan(mode == "lan")
            except (OSError, RuntimeError) as exc:
                return as_json({"failed": str(exc)})
        return as_json(self.info)

    async def bind_lan(self, enable):
        ip = lan_ip() if enable else None
        if enable and (not ip or not any(ipaddress.ip_address(ip) in n for n in PRIVATE)):
            raise RuntimeError("没有检测到可用的局域网地址，请连接可信的 Wi-Fi 后重试。")
        share = f"http://{ip}:{self.port}/" if ip else ""
        if share == self.share:
            return
        new_site = None
        if ip:
            new_site = web.TCPSite(self.runner, ip, self.port, reuse_address=False)
            await new_site.start()
        previous = self.lan
        self.lan, self.share = new_site, share
        if previous:
            await previous.stop()
        for group in list(self.app["listeners"].values()):
            for ws, (role, actor) in list(group.items()):
                peer = ws.get_extra_info("peername") or ()
                try:
                    if previous and peer and peer[0] != ADDRESS:
                        await ws.close(code=1001)
                    elif role == "owner":
                        await ws.send_json({"network": True})
                except (ConnectionError, RuntimeError):
                    pass

    async def serve(self, mode, open_browser, preferred):
        await self.runner.setup()
        try:
            for port in range(preferred, preferred + 10):
                try:
                    site = web.TCPSite(self.runner, ADDRESS, port, reuse_address=False)
                    await site.start()
                    self.port = port
                    break
                except OSError:
                    continue
            if not self.port:
                raise RuntimeError("本机端口已占用，请检查其他门店窗口。")
            if mode == "lan":
                await self.bind_lan(True)
            record = json.dumps({"port": self.port, "control": self.secret})
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(record, encoding="ascii")
            tmp.replace(self.file)
            report(self.info, open_browser)
            print("保持此窗口开启。需要关闭时，请双击「停止门店.cmd」。", flush=True)
            await self.stop.wait()
        finally:
            try:
                if (
                    self.file.exists()
                    and json.loads(self.file.read_text("ascii")).get("control") == self.secret
                ):
                    self.file.unlink()
            finally:
                await self.runner.cleanup()


async def existing(path, mode):
    if not path.is_file():
        return None
    try:
        record = json.loads(path.read_text("ascii"))
        url = f"http://{ADDRESS}:{int(record['port'])}/_local"
        timeout = aiohttp.ClientTimeout(total=6)
        async with aiohttp.ClientSession(timeout=timeout, trust_env=False) as client:
            async with client.post(
                url,
                headers={"X-Local-Control": record["control"]},
                json={"mode": mode},
                allow_redirects=False,
            ) as r:
                if r.status != 200:
                    return None
                data = await r.json()
    except (ValueError, KeyError, OSError, aiohttp.ClientConnectorError):
        return None
    if data.get("failed"):
        raise RuntimeError(data["failed"])
    return data


async def main(args):
    folder = args.data.resolve()
    record = await existing(folder / "instance.json", args.mode)
    if args.mode == "stop":
        print(
            "正在关闭门店，数据保留。" if record else "当前目录没有正在运行的门店。",
            flush=True,
        )
        return
    if record:
        report(record, not args.no_browser and args.mode != "status")
    elif args.mode == "status":
        print("当前目录没有正在运行的门店。")
    else:
        await Desktop(folder).serve(args.mode, not args.no_browser, args.port)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("local", "lan", "stop", "status"), nargs="?", default="local")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=18303)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    try:
        asyncio.run(main(args))
    except KeyboardInterrupt:
        pass
    except (OSError, RuntimeError, aiohttp.ClientError) as err:
        print("未能完成切换，请确认电脑连接并重试。", err, file=sys.stderr)
        sys.exit(1)
