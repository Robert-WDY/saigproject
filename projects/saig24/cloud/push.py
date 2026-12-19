import io, subprocess, tarfile, uuid
from pathlib import Path

here = Path(__file__).resolve().parent
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode="w:gz") as tar:
    for f in [
        here.parent / "models.py",

        here.parent / "server.py",
        here / "install.sh",
        here / "saig24.caddy",
        here / "saig24.service",
    ]:
        tar.add(f, arcname=f.name)
path = "/root/saig24-" + uuid.uuid4().hex[:10]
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
