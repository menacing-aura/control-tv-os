"""Storage Manager: what uses the space and cleaning up.

GET  /sys/storage        disks (df), and the size of your media folders, downloads, Control Room TV OS app
                         caches, thumbnails, trash, saved updates, and backups
POST /sys/storage {"action": "clean", "target": "cache" | "thumbnails" | "trash" | "downloads" | "updates"}
"cache" removes only the browser caches inside the Control Room TV OS app profiles (Cache, Code Cache,
GPUCache, Service Worker caches), never sign-ins or settings. "downloads" empties ~/Downloads.
"updates" keeps the two newest saved update packages.
"""
import os
import shutil
from pathlib import Path

from .common import cache_dir, data_dir, home, run

CACHE_NAMES = {"Cache", "Code Cache", "GPUCache", "CacheStorage", "ScriptCache", "GrShaderCache", "ShaderCache", "DawnCache"}
MAX_FILES = 200000


def size_of(path):
    total, seen = 0, 0
    if not path.exists():
        return 0
    if path.is_file():
        return path.stat().st_size
    for folder, dirs, files in os.walk(path, followlinks=False):
        for name in files:
            try:
                total += os.lstat(os.path.join(folder, name)).st_size
            except OSError:
                continue
            seen += 1
            if seen > MAX_FILES:
                return total
    return total


def profile_roots():
    user = home()
    return [data_dir() / "profiles", data_dir() / "guest-profiles", user / ".var/app/org.chromium.Chromium/data/control-os/profiles",
            user / "snap/chromium/common/control-os/profiles"]


def cache_folders():
    found = []
    for root in profile_roots():
        if not root.is_dir():
            continue
        for folder, dirs, _ in os.walk(root):
            for name in list(dirs):
                if name in CACHE_NAMES:
                    found.append(Path(folder) / name)
                    dirs.remove(name)
    return found


def targets():
    user = home()
    return {
        "cache": cache_folders(),
        "thumbnails": [cache_dir() / "thumbnails"],
        "trash": [user / ".local/share/Trash/files", user / ".local/share/Trash/info"],
        "downloads": [user / "Downloads"],
        "updates": sorted((data_dir() / "updates").glob("control-os_*.deb"), key=lambda p: p.stat().st_mtime)[:-2] if (data_dir() / "updates").is_dir() else [],
    }


def disks():
    _, out, _ = run(["df", "-B1", "--output=source,fstype,size,used,avail,target"], 10)
    found = []
    for line in out.splitlines()[1:]:
        fields = line.split()
        if len(fields) < 6:
            continue
        local = fields[0].startswith("/dev/") and fields[1] not in ("squashfs", "iso9660")
        network = fields[1] in ("nfs", "nfs4", "cifs", "smb3")
        if local or network:
            found.append({"device": fields[0], "type": fields[1], "size": int(fields[2]), "used": int(fields[3]), "free": int(fields[4]),
                          "mount": " ".join(fields[5:])})
    return found


def get(_query):
    user = home()
    usage = [{"id": name.lower(), "name": name, "bytes": size_of(user / name)} for name in ("Videos", "Music", "Pictures", "Documents")]
    found = targets()
    cleanable = [{"id": key, "bytes": sum(size_of(path) for path in paths)} for key, paths in found.items()]
    usage.append({"id": "backups", "name": "Backups", "bytes": size_of(data_dir() / "backups")})
    usage.append({"id": "apps", "name": "App sign-ins and data", "bytes": sum(size_of(p) for p in profile_roots())})
    return 200, {"ok": True, "disks": disks(), "usage": usage, "cleanable": cleanable}


def empty(path):
    if path.is_symlink() or not path.exists():
        return
    if path.is_file():
        path.unlink()
        return
    for child in path.iterdir():
        if child.is_dir() and not child.is_symlink():
            shutil.rmtree(child, ignore_errors=True)
        else:
            child.unlink(missing_ok=True)


def post(payload):
    if payload.get("action") != "clean":
        return 400, {"ok": False, "error": "invalid action"}
    target = payload.get("target")
    found = targets()
    if target not in found:
        return 400, {"ok": False, "error": "invalid target"}
    freed = sum(size_of(path) for path in found[target])
    for path in found[target]:
        if target in ("cache", "updates"):
            if path.is_dir():
                shutil.rmtree(path, ignore_errors=True)
            else:
                path.unlink(missing_ok=True)
        else:
            empty(path)
    return 200, {"ok": True, "freed": freed}
