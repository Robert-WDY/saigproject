"""Start the actual loopback gateway and four workers, without external requests or credentials."""

from pathlib import Path
from urllib.request import build_opener, ProxyHandler
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json, os, runpy, socket, sys, threading

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))


def five_ports():
    for offset in range(0, 1000, 5):
        sockets = []
        try:
            start = 23500 + offset
            for port in range(start, start + 5):
                sock = socket.socket()
                sockets.append(sock)
                sock.bind(("127.0.0.1", port))
            return start
        except OSError:
            continue
        finally:
            for sock in sockets:
                sock.close()
    raise IOError("No five consecutive loopback ports are available")


def test():
    import server

    old = server.LocalHTTP.serve_forever
    fetch = build_opener(ProxyHandler({})).open
    checks = []

    def inspect(gateway):
        srv = threading.Thread(target=old, args=(gateway,), daemon=True)
        srv.start()
        try:
            url = gateway.base
            with fetch(url + "/api/health", timeout=10) as res:
                health = json.load(res)
            assert (
                health["ok"]
                and health["agents"] == 22
                and health["hosts"] == 4
                and health["model"] == model
            )
            with fetch(url + "/", timeout=5) as page:
                assert page.url == url + ("/meal.html" if model else "/")
            with fetch(url + "/?classic", timeout=5) as page:
                assert page.url.endswith("/?classic")
            for topic in range(11, 17):
                with fetch(f"{url}/{topic}/", timeout=5) as page:
                    assert f'data-topic="{topic}"' in page.read().decode()
                with fetch(f"{url}/{topic}/site.js", timeout=5) as site:
                    assert f'"id": {topic}' in site.read().decode()
            with fetch(url + "/explain.html", timeout=5) as page:
                assert "实际" in page.read().decode("utf8")
            with fetch(url + "/.well-known/agent-card.json", timeout=5) as res:
                assert json.load(res)["supportedInterfaces"][0]["url"].startswith(
                    url + "/"
                )
            checks.append(
                {
                    "local": True,
                    "modelFlag": model,
                    "directory": "temporary",
                    "workers": health["hosts"],
                    "externalCalls": 0,
                }
            )
        finally:
            gateway.shutdown()
            srv.join(4)

    for model in [False, True]:
        with TemporaryDirectory() as tmp:
            args = ["start.py", "--port", str(five_ports()), "--data", tmp]
            # Startup configuration only. There is no provider key or inference call.
            if model:
                (Path(tmp) / "contest.key").write_text(
                    "local-startup-placeholder", "utf8"
                )
                args += ["--with-model"]
            with (
                patch.dict(os.environ),
                patch.object(sys, "argv", args),
                patch.object(server.LocalHTTP, "serve_forever", inspect),
            ):
                if model:
                    os.environ["CREDENTIALS_DIRECTORY"] = tmp
                else:
                    os.environ.pop("CREDENTIALS_DIRECTORY", None)
                runpy.run_path(str(root / "start.py"), run_name="__main__")
    print(checks)
    return checks


if __name__ == "__main__":
    test()
