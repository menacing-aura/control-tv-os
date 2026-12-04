"""Cloud Sync (opt-in, free): keeps profiles, People, settings, favorites, installed apps, and watch
progress the same on every Control Room TV OS device you point at the same place. No Control Room
account or paid service: the place is yours, either

  a folder: a network share mounted in Settings › Network shares, a USB drive, or a folder another
            sync tool (Syncthing, Nextcloud desktop) keeps in step, or
  WebDAV:   your own Nextcloud, ownCloud, NAS, or any WebDAV server, with your user name and password.

Each device stores one file there, control-room-sync.json; the interface merges by newest change per
setting (ui/core/sync.js). GET /sys/sync; POST /sys/sync {"action": "configure", "kind": "folder" | "webdav" | "off", ...}
| {"action": "pull"} | {"action": "push", "doc": {...}}. The WebDAV password stays on this device (0600) and is
never sent back to the interface.
"""
import base64
import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from .common import clean_text, data_dir, inside_roots, read_json, write_json

SETTINGS = "sync.json"
NAME = "control-room-sync.json"
MAX_DOC = 3 * 1024 * 1024
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def config():
    return read_json(SETTINGS, {"kind": "off"})


def public(values):
    shown = {key: value for key, value in values.items() if key != "password"}
    shown["hasPassword"] = bool(values.get("password"))
    return shown


def webdav_request(values, method, body=None):
    url = values["url"].rstrip("/") + "/" + NAME
    request = urllib.request.Request(url, data=body, method=method)
    token = base64.b64encode(f"{values.get('user', '')}:{values.get('password', '')}".encode()).decode()
    request.add_header("Authorization", f"Basic {token}")
    if body is not None:
        request.add_header("Content-Type", "application/json")
    with OPENER.open(request, timeout=20) as response:
        return response.read(MAX_DOC + 1)


def pull(values):
    if values["kind"] == "folder":
        path = Path(values["path"]) / NAME
        if not path.exists():
            return None
        raw = path.read_bytes()
    else:
        try:
            raw = webdav_request(values, "GET")
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            raise
    if len(raw) > MAX_DOC:
        raise ValueError("sync file is too large")
    return json.loads(raw)


def push(values, doc):
    body = json.dumps(doc).encode()
    if len(body) > MAX_DOC:
        raise ValueError("too much to sync")
    if values["kind"] == "folder":
        target = Path(values["path"]) / NAME
        temporary = target.with_suffix(".tmp")
        temporary.write_bytes(body)
        os.replace(temporary, target)
    else:
        webdav_request(values, "PUT", body)


def get(_query):
    return 200, {"ok": True, "config": public(config())}


def post(payload):
    action = payload.get("action")
    if action == "configure":
        kind = payload.get("kind")
        if kind == "off":
            write_json(SETTINGS, {"kind": "off"})
            return 200, {"ok": True, "config": public(config())}
        if kind == "folder":
            path = inside_roots(payload.get("path"))
            if path is None or not path.is_dir() or not os.access(path, os.W_OK):
                return 400, {"ok": False, "error": "Choose a folder you can write to on a USB drive, a network share, or in your folders"}
            write_json(SETTINGS, {"kind": "folder", "path": str(path)})
            return 200, {"ok": True, "config": public(config())}
        if kind == "webdav":
            url = clean_text(payload.get("url"), 500)
            parts = urlsplit(url or "")
            if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
                return 400, {"ok": False, "error": "Enter the WebDAV folder address, starting with https://"}
            user = clean_text(payload.get("user"), 120) or ""
            password = payload.get("password") if isinstance(payload.get("password"), str) and len(payload["password"]) <= 200 else ""
            if not password and config().get("url") == url:
                password = config().get("password", "")
            write_json(SETTINGS, {"kind": "webdav", "url": url, "user": user, "password": password})
            return 200, {"ok": True, "config": public(config()), **({"warning": "This address is not encrypted (http)."} if parts.scheme == "http" else {})}
        return 400, {"ok": False, "error": "invalid kind"}
    values = config()
    if values.get("kind") not in ("folder", "webdav"):
        return 409, {"ok": False, "error": "Sync is off"}
    try:
        if action == "pull":
            return 200, {"ok": True, "doc": pull(values)}
        if action == "push":
            doc = payload.get("doc")
            if not isinstance(doc, dict):
                return 400, {"ok": False, "error": "invalid document"}
            push(values, doc)
            return 200, {"ok": True}
    except urllib.error.HTTPError as error:
        return 200, {"ok": False, "error": "The WebDAV server refused the user name or password" if error.code in (401, 403) else f"The server answered {error.code}"}
    except (urllib.error.URLError, OSError, ValueError) as error:
        return 200, {"ok": False, "error": f"Could not reach the sync place ({type(error).__name__})"}
    return 400, {"ok": False, "error": "invalid action"}
