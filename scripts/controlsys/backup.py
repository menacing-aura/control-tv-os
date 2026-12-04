"""Backup & Restore: the whole setup in one file.

The interface sends its saved state (profiles, People, settings, Home, favorites, installed apps, app data,
watch progress) and this adds the device settings kept here (casting, HDMI-CEC, Ambient, remote cursor,
network shares, sync target without its password). Backups are kept in $XDG_DATA_HOME/control-os/backups
(newest 10) and can be copied to or restored from a USB drive.

GET  /sys/backup                                   saved backups and USB drives
POST /sys/backup {"action": "save", "snapshot": {...}, "label": "Before the move"}
                 {"action": "export", "id": "...", "drive": "/media/me/USB"}
                 {"action": "restore", "id": "..."} | {"action": "restore", "path": "/media/me/USB/....json"}
                 {"action": "delete", "id": "..."}
"""
import json
import os
import re
import shutil
import time
from pathlib import Path

from .common import clean_text, data_dir, home, inside_roots

FORMAT = "control-room-tv-os-backup"
DEVICE_FILES = ("cast.json", "cec.json", "cursor.json", "shares.json", "dev.json", "accessibility.json")
ID = re.compile(r"^\d{8}-\d{6}(-\d+)?$")
KEEP = 10
MAX_SNAPSHOT = 3 * 1024 * 1024


def folder():
    path = data_dir() / "backups"
    path.mkdir(parents=True, exist_ok=True)
    return path


def drives():
    login = os.environ.get("USER") or home().name
    found = []
    for base in (Path("/media") / login, Path("/run/media") / login, *[Path(p) for p in os.environ.get("CONTROL_USB_ROOTS", "").split(":") if p]):
        try:
            found += [str(child) for child in sorted(base.iterdir()) if child.is_dir() and os.access(child, os.W_OK)]
        except OSError:
            continue
    return found


def valid_snapshot(snapshot):
    if not isinstance(snapshot, dict) or len(json.dumps(snapshot)) > MAX_SNAPSHOT:
        return False
    return all(isinstance(k, str) and k.startswith("control-os.") and (v is None or isinstance(v, str)) for k, v in snapshot.items())


def listing():
    items = []
    for path in sorted(folder().glob("*.json"), reverse=True):
        try:
            data = json.loads(path.read_text())
        except (OSError, ValueError):
            continue
        items.append({"id": path.stem, "label": data.get("label", ""), "created": data.get("created", 0),
                      "version": data.get("version", ""), "size": path.stat().st_size})
    return items


def read_backup(path):
    data = json.loads(Path(path).read_text())
    if data.get("format") != FORMAT or not valid_snapshot(data.get("snapshot")):
        raise ValueError("not a Control Room TV OS backup")
    return data


def get(_query):
    usb = []
    for drive in drives():
        usb += [{"path": str(p), "name": p.name, "drive": drive} for p in sorted(Path(drive).glob("ControlRoomTVOS-backup-*.json"))[-10:]]
    return 200, {"ok": True, "backups": listing(), "drives": drives(), "usb": usb}


def post(payload):
    action = payload.get("action")
    if action == "save":
        snapshot = payload.get("snapshot")
        if not valid_snapshot(snapshot):
            return 400, {"ok": False, "error": "invalid snapshot"}
        device = {}
        for name in DEVICE_FILES:
            try:
                device[name] = json.loads((data_dir() / name).read_text())
            except (OSError, ValueError):
                continue
        stamp = time.strftime("%Y%m%d-%H%M%S")
        target = folder() / f"{stamp}.json"
        counter = 1
        while target.exists():
            target = folder() / f"{stamp}-{counter}.json"
            counter += 1
        version = (Path(__file__).resolve().parents[2] / "VERSION")
        target.write_text(json.dumps({"format": FORMAT, "created": int(time.time()), "label": clean_text(payload.get("label"), 60) or "",
                                      "version": version.read_text().strip() if version.exists() else "", "snapshot": snapshot,
                                      "device": device}))
        os.chmod(target, 0o600)
        for old in listing()[KEEP:]:
            (folder() / f"{old['id']}.json").unlink(missing_ok=True)
        return 200, {"ok": True, "id": target.stem, "backups": listing()}
    if action in ("export", "restore", "delete") and "id" in payload:
        if not isinstance(payload["id"], str) or not ID.match(payload["id"]) or not (folder() / f"{payload['id']}.json").is_file():
            return 404, {"ok": False, "error": "no such backup"}
        source = folder() / f"{payload['id']}.json"
        if action == "delete":
            source.unlink()
            return 200, {"ok": True, "backups": listing()}
        if action == "export":
            drive = payload.get("drive")
            if drive not in drives():
                return 400, {"ok": False, "error": "Choose a USB drive"}
            target = Path(drive) / f"ControlRoomTVOS-backup-{payload['id']}.json"
            shutil.copyfile(source, target)
            return 200, {"ok": True, "path": str(target)}
        return restore(source)
    if action == "restore" and "path" in payload:
        path = inside_roots(payload.get("path"))
        if path is None or path.suffix != ".json" or not path.is_file() or not any(str(path).startswith(d + "/") for d in drives()):
            return 403, {"ok": False, "error": "Choose a backup file on a USB drive"}
        return restore(path)
    return 400, {"ok": False, "error": "invalid action"}


def restore(path):
    try:
        data = read_backup(path)
    except (OSError, ValueError) as error:
        return 400, {"ok": False, "error": str(error)}
    for name, value in (data.get("device") or {}).items():
        if name in DEVICE_FILES and isinstance(value, dict):
            target = data_dir() / name
            target.write_text(json.dumps(value) + "\n")
            os.chmod(target, 0o600)
    return 200, {"ok": True, "snapshot": data["snapshot"], "created": data.get("created"), "version": data.get("version")}
