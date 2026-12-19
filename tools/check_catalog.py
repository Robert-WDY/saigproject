"""Check staged catalog coverage and exclude common private runtime files."""
import re
import subprocess
from pathlib import PurePosixPath, Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT).decode("utf-8")


def main():
    files = set(git("ls-files", "-z").strip("\0").split("\0"))
    errors = []
    links = set()
    for doc in ("README.md", "CHANGELOG.md", "CONTRIBUTING.md", "BAGONG.md"):
        if doc not in files:
            errors.append(f"Missing {doc}")
            continue
        for url in re.findall(r"\]\(([^)]+)\)", git("show", ":" + doc)):
            parsed = urlsplit(url)
            if parsed.scheme or not parsed.path:
                continue
            path = unquote(parsed.path).rstrip("/")
            if path not in files and not any(f.startswith(path + "/") for f in files):
                errors.append(f"Broken link in {doc}: {path}")
            if doc == "README.md":
                links.add(path)
    projects = {p.split("/")[1] for p in files if p.startswith("projects/") and p.count("/") >= 2}
    for project in sorted(projects):
        if not any(p == f"projects/{project}" or p.startswith(f"projects/{project}/") for p in links):
            errors.append(f"Not listed: {project}")
    for n in range(12, 35):
        if not any(f.startswith(f"projects/SAIG1218/{n}/") for f in files):
            errors.append(f"Missing exercise {n}")
    for p in sorted(files):
        path = PurePosixPath(p.lower())
        if p == "projects/t05/demo/演练文件.zip":
            continue
        if (set(path.parts) & {"state", "project-memory", ".venv", "node_modules", "__pycache__"}
                or path.suffix in {".key", ".pem", ".pfx", ".zip", ".lnk", ".db", ".onnx", ".safetensors"}
                or path.name.startswith((".env", "credentials."))
                or path.name in {"instance.json", "sent.json", "subscriptions.json"}
                or ".sqlite" in path.name or p.startswith("projects/t03/data/")):
            errors.append(f"Check private or local file: {p}")
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"OK: {len(projects)} project directories, {len(links)} local catalog links, {len(files)} tracked files")


if __name__ == "__main__":
    main()
