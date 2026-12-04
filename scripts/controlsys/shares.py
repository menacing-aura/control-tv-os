"""Network shares (0.8.5): find, browse, and connect to Windows/Samba (SMB) and NFS shares with `gio mount`
(gvfs). A connected share appears under /run/user/<uid>/gvfs (gvfs-fuse), which the File Manager, Search,
Photos, and the media viewer can then read like any other folder.

GET  /sys/shares                 gio and avahi availability, shares found on the network (avahi-browse
                                 _smb._tcp and _nfs._tcp), connected shares (gio mount -l), saved shares
POST /sys/shares {"action": "browse", "url": "smb://nas"}            lists a server's shares
                                                                     (gio mount -a + gio list; NFS: showmount -e)
                 {"action": "mount", "url": "smb://nas/media", "user": "", "domain": "", "password": "",
                  "save": true, "auto": true}                        connects (gio mount; answers its prompts on stdin)
                 {"action": "unmount", "url": "smb://nas/media"}     gio mount -u
                 {"action": "forget", "url": "smb://nas/media"}      removes a saved share and its password

The list of saved shares is shares.json (no passwords; part of Backup & Restore). A password you choose to
remember is kept only on this TV, in share-secrets.json (0600), which backups and Cloud Sync never include and
the bridge never returns. Passwords reach gio on stdin, never on a command line.
"""
import re
import threading
from urllib.parse import unquote, urlsplit

from .common import clean_text, read_json, run, which, write_json

HOST = re.compile(r"^[A-Za-z0-9]([A-Za-z0-9.-]{0,252})?$|^\[[0-9A-Fa-f:]+\]$")
SAVED = "shares.json"
SECRETS = "share-secrets.json"
MAX_SAVED = 20


def share_url(raw):
    """smb://host[/share[/folder]] or nfs://host/export, normalized; None for anything else."""
    text = clean_text(raw, 300)
    if not text:
        return None
    text = text.strip()
    if text.startswith("\\\\"):  # \\nas\media, as Windows writes it
        text = "smb://" + text[2:].replace("\\", "/")
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in ("smb", "nfs") or not parts.hostname or parts.username or parts.password or parts.query or parts.fragment:
        return None
    host = parts.hostname
    if not HOST.match(host) or ".." in parts.path or any(c in parts.path for c in "\"'`$;|&<>"):
        return None
    path = "/" + "/".join(segment for segment in parts.path.split("/") if segment)
    if parts.scheme == "nfs" and path == "/":
        return None
    return f"{parts.scheme}://{host}{f':{port}' if port else ''}{path if path != '/' else '/'}"


def name_of(url):
    parts = urlsplit(url)
    path = unquote(parts.path.strip("/"))
    return f"{path.split('/')[0] if parts.scheme == 'smb' else '/' + path} on {parts.hostname}" if path else parts.hostname


def decode_avahi(value):
    return re.sub(r"\\(\d{3})", lambda match: chr(int(match.group(1))), value)


def discover():
    """Shares that announce themselves (avahi-browse -tpr): Samba servers, NAS boxes, Macs, NFS exports."""
    if which("avahi-browse") is None:
        return None
    found, seen = [], set()
    for service in ("_smb._tcp", "_nfs._tcp"):
        _, out, _ = run(["avahi-browse", "-tpr", service], 8)
        for line in out.splitlines():
            fields = line.split(";")
            if len(fields) < 9 or fields[0] != "=":
                continue
            host = fields[6].rstrip(".")
            if not HOST.match(host):
                host = fields[7]
            if service == "_smb._tcp":
                url = f"smb://{host}/"
            else:
                path = re.search(r'"path=([^"]+)"', fields[9] if len(fields) > 9 else "")
                url = share_url(f"nfs://{host}{path.group(1) if path else '/'}") if path else None
                if url is None:
                    continue
            if url in seen:
                continue
            seen.add(url)
            found.append({"name": decode_avahi(fields[3]), "host": host, "kind": "smb" if service == "_smb._tcp" else "nfs", "url": url})
    return found


def mounted():
    """Connected SMB and NFS shares (gio mount -l), with the folder each one can be browsed in."""
    if which("gio") is None:
        return []
    _, out, _ = run(["gio", "mount", "-l"], 10)
    found = []
    for line in out.splitlines():
        match = re.match(r"^\s*Mount\(\d+\): (.+?) -> ((?:smb|nfs)://\S+)$", line)
        if match:
            url = match.group(2)
            found.append({"name": match.group(1), "url": url, "path": local_path(url)})
    return found


def local_path(url):
    _, out, _ = run(["gio", "info", url], 10)
    match = re.search(r"^local path: (.+)$", out, re.MULTILINE)
    return match.group(1).strip() if match else None


def saved():
    items = read_json(SAVED, {}).get("shares", [])
    return [item for item in items if isinstance(item, dict) and share_url(item.get("url")) == item.get("url")]


def secrets():
    return read_json(SECRETS, {})


def get(_query):
    gio = which("gio") is not None
    secret = secrets()
    shares = [{**item, "hasPassword": item["url"] in secret} for item in saved()]
    result = {"ok": True, "available": gio, "discovered": discover(), "mounted": mounted(), "saved": shares,
              "canDiscover": which("avahi-browse") is not None, "canNfs": which("showmount") is not None}
    if not gio:
        result["reason"] = "Network shares need gio and gvfs-backends (the gvfs tools)."
    return 200, result


def mount(url, user="", domain="", password=""):
    """gio mount; credentials go on stdin in the order gio asks (user, domain, password). Returns (ok, error)."""
    if user or password:
        answers = f"{user}\n{domain or 'WORKGROUP'}\n{password}\n" if url.startswith("smb:") else f"{password}\n"
        code, _, error = run(["gio", "mount", url], 45, stdin=answers)
    else:
        code, _, error = run(["gio", "mount", "-a", url], 45)
        if code != 0 and "already mounted" not in error.lower():
            # Not open to guests: gio asks for a user name. An empty answer fails fast instead of waiting.
            code, _, error = run(["gio", "mount", url], 45, stdin="\n\n\n")
    if code == 0 or "already mounted" in error.lower():
        return True, None
    text = error.strip().splitlines()[-1] if error.strip() else "The share did not answer"
    if re.search(r"password|denied|logon|authenticat|permission", text, re.IGNORECASE):
        text = "The share refused the user name or password"
    return False, text[:200]


def post(payload):
    action = payload.get("action")
    if action not in ("browse", "mount", "unmount", "forget"):
        return 400, {"ok": False, "error": "invalid action"}
    url = share_url(payload.get("url"))
    if url is None:
        return 400, {"ok": False, "error": "Type an address like smb://nas/media or nfs://nas/export"}
    if action == "forget":
        write_json(SAVED, {"shares": [item for item in saved() if item["url"] != url]})
        secret = secrets()
        secret.pop(url, None)
        write_json(SECRETS, secret)
        return 200, {"ok": True}
    if action == "browse" and url.startswith("nfs:"):
        if which("showmount") is None:
            return 503, {"ok": False, "available": False, "error": "Listing NFS exports needs showmount (nfs-common)"}
        host = urlsplit(url).hostname
        code, out, _ = run(["showmount", "-e", "--no-headers", host], 20)
        exports = [line.split()[0] for line in out.splitlines() if line.startswith("/")]
        if code != 0:
            return 502, {"ok": False, "error": f"{host} did not list its exports"}
        return 200, {"ok": True, "shares": [{"name": path, "url": f"nfs://{host}{path}"} for path in exports]}
    if which("gio") is None:
        return 503, {"ok": False, "available": False, "error": "Network shares need gio and gvfs-backends (the gvfs tools)."}
    if action == "unmount":
        code, _, error = run(["gio", "mount", "-u", url], 30)
        return (200, {"ok": True}) if code == 0 else (409, {"ok": False, "error": (error.strip() or "The share is busy")[:200]})
    if action == "browse":
        server = "smb://" + urlsplit(url).netloc + "/"
        ok, error = mount(server)
        code, out, _ = run(["gio", "list", server], 20)
        if code != 0:
            return 502, {"ok": False, "error": error or "That server did not list its shares; type the share name instead"}
        names = [line.strip().rstrip("/") for line in out.splitlines() if line.strip() and not line.strip().endswith("$")]
        return 200, {"ok": True, "shares": [{"name": name, "url": share_url(f"{server}{name}")} for name in names if share_url(f"{server}{name}")]}
    user = clean_text(payload.get("user"), 120) or ""
    domain = clean_text(payload.get("domain"), 120) or ""
    password = payload.get("password") if isinstance(payload.get("password"), str) and len(payload["password"]) <= 256 else ""
    if "\n" in password or "\r" in password:
        return 400, {"ok": False, "error": "invalid password"}
    secret = secrets()
    if not password and url in secret and secret[url].get("user") == user:
        password = secret[url].get("password", "")
    ok, error = mount(url, user, domain, password)
    if not ok:
        return 502, {"ok": False, "error": error}
    if payload.get("save"):
        items = [item for item in saved() if item["url"] != url]
        items.insert(0, {"url": url, "name": name_of(url), "user": user, "domain": domain, "auto": payload.get("auto") is not False})
        write_json(SAVED, {"shares": items[:MAX_SAVED]})
        if password:
            secret[url] = {"user": user, "password": password}
            write_json(SECRETS, secret)
    return 200, {"ok": True, "url": url, "path": local_path(url)}


def reconnect():
    secret = secrets()
    for item in saved():
        if item.get("auto"):
            stored = secret.get(item["url"], {})
            mount(item["url"], item.get("user", ""), item.get("domain", ""), stored.get("password", "") if stored.get("user") == item.get("user") else "")


def autostart():
    """Reconnect saved shares marked to reconnect, in the background, when the bridge starts."""
    if which("gio") is not None and any(item.get("auto") for item in saved()):
        threading.Thread(target=reconnect, daemon=True).start()
