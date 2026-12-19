"""Verify the launcher, restart, and LAN switching without exposing a network interface in tests."""

import asyncio
import ipaddress
from pathlib import Path
import socket
import sys
import tempfile
import unittest
from unittest.mock import patch

import aiohttp

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import launch


class DesktopTest(unittest.IsolatedAsyncioTestCase):
    async def test_local_second_binding_and_reopen(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            controller = launch.Desktop(folder)
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                preferred = sock.getsockname()[1]
            task = asyncio.create_task(controller.serve("local", False, preferred))
            try:
                for _ in range(60):
                    if task.done():
                        task.result()
                    if controller.file.is_file():
                        break
                    await asyncio.sleep(0.03)
                info = await launch.existing(controller.file, "status")
                self.assertFalse(info["share"])
                self.assertNotIn("control", info)
                local = info["local"]
                async with aiohttp.ClientSession() as session:
                    async with session.post(local + "_local", json={"mode": "stop"}) as r:
                        self.assertEqual(r.status, 403)
                    async with session.post(local + "api/create", json={"sample": False}) as r:
                        credentials = await r.json()
                    url = f"api/{credentials['shop']}/owner/state"
                    headers = {"Authorization": "Bearer " + credentials["token"]}
                    async with session.ws_connect(local + "api/watch") as sock:
                        await sock.send_json(
                            {
                                "shop": credentials["shop"],
                                "role": "owner",
                                "token": credentials["token"],
                            }
                        )
                        self.assertIn("rev", await sock.receive_json(timeout=4))
                        with (
                            patch.object(launch, "lan_ip", return_value="127.0.0.2"),
                            patch.object(
                                launch,
                                "PRIVATE",
                                (ipaddress.ip_network("127.0.0.0/8"),),
                            ),
                        ):
                            enabled = await launch.existing(controller.file, "lan")
                        self.assertIn("127.0.0.2", enabled["share"])
                        self.assertTrue((await sock.receive_json(timeout=4))["network"])
                        async with session.get(enabled["share"] + "api/health") as r:
                            self.assertEqual((await r.json())["service"], "t03")
                        async with session.get(local + url, headers=headers) as r:
                            self.assertEqual((await r.json())["share"], enabled["share"])
                        back = await launch.existing(controller.file, "local")
                        self.assertEqual(back["share"], "")
                        self.assertTrue((await sock.receive_json(timeout=4))["network"])
                        async with session.get(local + url, headers=headers) as r:
                            self.assertFalse((await r.json())["share"])
                        async with aiohttp.ClientSession() as fresh:
                            with self.assertRaises(aiohttp.ClientConnectorError):
                                await fresh.get(enabled["share"] + "api/health")
            finally:
                if controller.file.exists():
                    await launch.existing(controller.file, "stop")
                await asyncio.wait_for(task, timeout=8)
            self.assertFalse(controller.file.exists())
            self.assertTrue((folder / "shop.db").exists())
            fresh = launch.Desktop(folder)
            task = asyncio.create_task(fresh.serve("local", False, preferred))
            try:
                for _ in range(80):
                    if task.done():
                        task.result()
                    if fresh.file.exists():
                        break
                    await asyncio.sleep(0.025)
                info = await launch.existing(fresh.file, "status")
                async with aiohttp.ClientSession() as session:
                    async with session.get(info["local"] + url, headers=headers) as r:
                        self.assertEqual((await r.json())["info"]["id"], credentials["shop"])
            finally:
                fresh.stop.set()
                await task
