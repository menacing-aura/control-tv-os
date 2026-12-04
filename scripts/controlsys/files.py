"""File Manager (0.8.5): browse, open, rename, copy, move, make folders in, and delete files in the media
folders, Downloads, USB drives, and network shares (common.media_roots). Deleting moves to the Trash
(freedesktop spec) so it can be undone from a computer; nothing outside those folders is ever listed or changed.
Drives and mounted shares themselves cannot be renamed, moved, or deleted; a USB drive can be ejected
(`gio mount -e`).

GET  /sys/files                 the places (Videos, Music, Pictures, Downloads, Documents, USB drives, shares)
GET  /sys/files?path=...        a folder's contents (folders first, then by name; at most 500)
POST /sys/files {"action": "mkdir", "path": folder, "name": "New"}
               {"action": "rename", "path": item, "name": "Better name"}
               {"action": "copy" | "move", "path": item, "to": folder}
               {"action": "trash", "path": item}
               {"action": "eject", "path": drive}           a USB drive under /media/$USER
"""
import os
import shutil
import time
from pathlib import Path
from urllib.parse import quote, unquote

from .common import clean_text, data_dir, home, inside_roots, kind_of, media_roots, run, which

LIMIT = 500


def usb_bases():
    """Folders whose children are removable drives: /media/$USER, /run/media/$USER (and CONTROL_USB_ROOTS)."""
    login = os.environ.get("USER") or home().name
    bases = [Path("/media") / login, Path("/run/media") / login]
    bases += [Path(item) for item in os.environ.get("CONTROL_USB_ROOTS", "").split(":") if item]
    found = []
    for base in bases:
        try:
            found.append(base.resolve())
        except OSError:
            continue
    return found


def share_bases():
    """Folders whose children are mounted network shares: gvfs (gio mount) and Control OS's own shares folder."""
    return [root for root in media_roots() if root.name == "gvfs" or root == (data_dir() / "shares").resolve()]


def share_name(folder):
    """smb-share:server=nas,share=media -> media on nas; nfs:host=nas,prefix=%2Fexport -> /export on nas."""
    name = folder.name
    if "=" not in name:
        return name
    fields = dict(part.split("=", 1) for part in name.split(":", 1)[-1].split(",") if "=" in part)
    server = fields.get("server") or fields.get("host") or ""
    share = fields.get("share") or unquote(fields.get("prefix", "")) or name
    return f"{share} on {server}" if server else share


def children(folder):
    try:
        return sorted((p for p in folder.iterdir() if p.is_dir() and not p.name.startswith(".")), key=lambda p: p.name.casefold())
    except OSError:
        return []


def places():
    usb, shares, found = usb_bases(), share_bases(), []
    for root in media_roots():
        if root in usb:
            found += [{"name": drive.name, "path": str(drive), "kind": "usb"} for drive in children(root)]
        elif root in shares:
            found += [{"name": share_name(share), "path": str(share), "kind": "share"} for share in children(root)]
        else:
            found.append({"name": root.name, "path": str(root), "kind": "downloads" if root.name == "Downloads" else "folder"})
    return found


def mount_point(path):
    """True for a drive or share itself (a child of /media/$USER or of gvfs), which only ejecting may touch."""
    return path.parent in usb_bases() or path.parent in share_bases()


def listing(path):
    entries = []
    with os.scandir(path) as items:
        for item in items:
            if item.name.startswith("."):
                continue
            try:
                stat = item.stat()
            except OSError:
                continue
            is_dir = item.is_dir()
            entries.append({"name": item.name, "path": os.path.join(path, item.name), "folder": is_dir,
                            "kind": "folder" if is_dir else kind_of(item.path), "size": 0 if is_dir else stat.st_size, "modified": int(stat.st_mtime)})
    entries.sort(key=lambda entry: (not entry["folder"], entry["name"].casefold()))
    return entries[:LIMIT], len(entries)


def valid_name(name):
    name = clean_text(name, 120)
    return name if name and name not in (".", "..") and "/" not in name else None


def trash(path):
    base = home() / ".local/share/Trash"
    (base / "files").mkdir(parents=True, exist_ok=True)
    (base / "info").mkdir(parents=True, exist_ok=True)
    target, counter = path.name, 1
    while (base / "files" / target).exists():
        target = f"{path.stem}.{counter}{path.suffix}"
        counter += 1
    (base / "info" / f"{target}.trashinfo").write_text(
        f"[Trash Info]\nPath={quote(str(path))}\nDeletionDate={time.strftime('%Y-%m-%dT%H:%M:%S')}\n")
    shutil.move(str(path), str(base / "files" / target))


def get(query):
    raw = (query.get("path") or [""])[0]
    if not raw:
        return 200, {"ok": True, "places": places()}
    path = inside_roots(raw)
    if path is None or not path.is_dir():
        return 404, {"ok": False, "error": "That folder is not available"}
    entries, total = listing(path)
    top = path in media_roots() or mount_point(path)
    return 200, {"ok": True, "path": str(path), "name": share_name(path) if mount_point(path) else path.name,
                 "parent": None if top else str(path.parent), "entries": entries, "total": total}


def post(payload):
    action = payload.get("action")
    path = inside_roots(payload.get("path"))
    if path is None or not path.exists():
        return 404, {"ok": False, "error": "That item is not available"}
    if action == "eject":
        if path.parent not in usb_bases():
            return 400, {"ok": False, "error": "Only USB drives can be ejected"}
        if which("gio") is None:
            return 503, {"ok": False, "available": False, "error": "Ejecting needs gio (the gvfs tools)"}
        code, _, error = run(["gio", "mount", "-e", str(path)], 30)
        return (200, {"ok": True}) if code == 0 else (409, {"ok": False, "error": (error.strip() or "The drive is busy")[:200]})
    if (path in media_roots() or mount_point(path)) and action != "mkdir":
        return 403, {"ok": False, "error": "Main folders, drives, and shares cannot be changed"}
    if action == "mkdir":
        name = valid_name(payload.get("name"))
        if not name or not path.is_dir():
            return 400, {"ok": False, "error": "Choose a folder name"}
        (path / name).mkdir(exist_ok=False)
        return 200, {"ok": True, "path": str(path / name)}
    if action == "rename":
        name = valid_name(payload.get("name"))
        if not name or (path.parent / name).exists():
            return 400, {"ok": False, "error": "Choose a new name that is not taken"}
        path.rename(path.parent / name)
        return 200, {"ok": True, "path": str(path.parent / name)}
    if action in ("copy", "move"):
        folder = inside_roots(payload.get("to"))
        if folder is None or not folder.is_dir() or folder == path or path in folder.parents:
            return 400, {"ok": False, "error": "Choose a different folder"}
        target = folder / path.name
        if target.exists():
            return 409, {"ok": False, "error": f"{path.name} is already there"}
        if action == "move":
            shutil.move(str(path), str(target))
        elif path.is_dir():
            shutil.copytree(path, target, symlinks=True)
        else:
            shutil.copy2(path, target)
        return 200, {"ok": True, "path": str(target)}
    if action == "trash":
        trash(path)
        return 200, {"ok": True}
    return 400, {"ok": False, "error": "invalid action"}
