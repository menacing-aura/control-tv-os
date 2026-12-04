"""Your photos for the screensaver, Ambient Mode, and the photo frame: pictures in ~/Pictures and on
USB drives (common.media_roots), newest first. GET /sys/photos -> {"photos": [{"name", "path"}]}.
"""
import os
from pathlib import Path

from .common import MEDIA_KINDS, home, media_roots

LIMIT = 200


def find():
    extra = {str(Path(item).resolve()) for item in os.environ.get("CONTROL_MEDIA_ROOTS", "").split(":") if item}
    roots = [root for root in media_roots() if root == (home() / "Pictures").resolve()
             or str(root).startswith(("/media/", "/run/media/")) or str(root) in extra]
    found = []
    for root in roots:
        for folder, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if not d.startswith(".")] if len(Path(folder).relative_to(root).parts) < 4 else []
            for name in files:
                path = Path(folder) / name
                if path.suffix.lower() in MEDIA_KINDS["image"] and not name.startswith("."):
                    try:
                        found.append((path.stat().st_mtime, name, str(path)))
                    except OSError:
                        continue
            if len(found) >= LIMIT * 3:
                break
    found.sort(reverse=True)
    return [{"name": name, "path": path} for _, name, path in found[:LIMIT]]


def get(_query):
    return 200, {"ok": True, "photos": find()}
