"""Local demonstration. External model access requires an explicit opt-in and server credential."""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
WHEEL = ROOT / "vendor" / "qrcode-8.2-py3-none-any.whl"
if WHEEL.is_file():
    sys.path.insert(0, str(WHEEL))

if __name__ == "__main__":
    if sys.version_info < (3, 11):
        sys.exit("Please use Python 3.11 or later.")
    from server import launch

    parser = argparse.ArgumentParser(description="T02 local demonstration")
    parser.add_argument("--port", type=int, default=19502)
    parser.add_argument("--data", type=Path, default=ROOT / "state")
    parser.add_argument(
        "--with-model",
        action="store_true",
        help="Use a private server-side model credential and open the integrated experience.",
    )
    args = parser.parse_args()
    if not 1024 <= args.port <= 65531:
        parser.error("Choose a starting port between 1024 and 65531.")
    if not args.with_model:
        print(
            f"Offline guide: http://127.0.0.1:{args.port}/t02/explain.html (local root opens the classic archive)"
        )
    launch(args.port, args.data, local_model=args.with_model)
