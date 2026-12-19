import io, subprocess, tarfile, uuid
from pathlib import Path

here = Path(__file__).resolve().parent
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode="w:gz") as tar:
    for f in [
        here.parent / "market.py",
        here.parent / "shop_agent.py",
        here.parent / "illustrations.py",
        here.parent / "server.py",
        here.parent / "core_chat.py",
        here / "install.sh",
        here / "saig30.caddy",
        here / "saig30.service",
    ]:
        tar.add(f, arcname=f.name)
    for name in ("__init__.py","memory.py","scenes.py","local.py","portable.py"):
        tar.add(here.parents[1]/"saig_core"/name,arcname="saig_core/"+name)
path = "/root/saig30-" + uuid.uuid4().hex[:10]
subprocess.run(
    [
        "ssh",
        "-o",
        "BatchMode=yes",
        "isif-admin",
        f"set -e; umask 077; mkdir {path}; cd {path}; tar xzf -; bash install.sh",
    ],
    input=buf.getvalue(),
    check=True,
)
