"""Remote Control App: control the TV from a phone on the same network.

Off until it is turned on (Settings › Phone remote). Then a second, small web server listens on the
local network (port 8790; CONTROL_REMOTE_PORT / CONTROL_REMOTE_HOST change it) and serves one page,
ui/phone/remote.html. A phone pairs by typing the six-digit code the TV shows (or scanning the QR code,
which carries the address and the code); five wrong codes lock pairing for a minute and make a new
code. Paired phones get a random token (only its SHA-256 is saved). They can send remote keys, text
for the focused field (Phone keyboard), and spoken or typed commands; nothing else. The TV interface
reads them from the 127.0.0.1 bridge (GET /sys/remote?since=N) and acts on them like remote presses.
"""
import collections
import hashlib
import json
import os
import secrets
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .common import ROOT, clean_text, read_json, run, which, write_json

PAGE = ROOT / "ui" / "phone" / "remote.html"
KEYS = {"up", "down", "left", "right", "ok", "back", "home", "menu", "search", "info", "playPause", "volumeUp",
        "volumeDown", "mute", "rewind", "fastForward", "channelUp", "channelDown", "recent", "enter", "backspace"}
TYPES = {"key", "text", "command"}
MAX_BODY = 2048
STATE_FILE = "remote.json"


def token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def lan_addresses():
    addresses = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("192.0.2.1", 9))  # TEST-NET address: picks the outgoing interface, sends nothing
            addresses.append(probe.getsockname()[0])
    except OSError:
        pass
    return [address for address in addresses if not address.startswith("127.")]


class Hub:
    def __init__(self):
        self.lock = threading.Lock()
        self.server = None
        self.events = collections.deque(maxlen=200)
        self.seq = 0
        self.code = None
        self.failures = 0
        self.locked_until = 0
        saved = read_json(STATE_FILE, {})
        self.tokens = {k: v for k, v in saved.get("tokens", {}).items() if isinstance(v, dict)}
        self.wanted = saved.get("enabled") is True

    @property
    def port(self):
        return int(os.environ.get("CONTROL_REMOTE_PORT", "8790"))

    def save(self):
        write_json(STATE_FILE, {"enabled": self.server is not None, "tokens": self.tokens})

    def new_code(self):
        self.code = f"{secrets.randbelow(1000000):06d}"
        self.failures = 0

    def start(self):
        with self.lock:
            if self.server is not None:
                return True
            host = os.environ.get("CONTROL_REMOTE_HOST", "0.0.0.0")  # noqa: S104 - the phone page is for the LAN
            try:
                server = ThreadingHTTPServer((host, self.port), PhoneHandler)
            except OSError as error:
                sys.stderr.write(f"control-remote: could not listen on {self.port}: {error}\n")
                return False
            server.daemon_threads = True
            self.server = server
            self.new_code()
            threading.Thread(target=server.serve_forever, daemon=True).start()
        self.save()
        return True

    def stop(self):
        with self.lock:
            server, self.server = self.server, None
        if server is not None:
            server.shutdown()
            server.server_close()
        self.save()

    def pair(self, code, name):
        with self.lock:
            if self.server is None:
                return None, "Phone remote is off"
            if time.time() < self.locked_until:
                return None, "Too many wrong codes. Wait a minute and use the new code on the TV."
            if not isinstance(code, str) or not secrets.compare_digest(code.strip(), self.code or ""):
                self.failures += 1
                if self.failures >= 5:
                    self.locked_until = time.time() + 60
                    self.new_code()
                return None, "That code is not right"
            token = secrets.token_urlsafe(24)
            self.tokens[token_hash(token)] = {"name": clean_text(name, 40) or "Phone", "added": int(time.time())}
            self.new_code()
            self.push_locked("paired", self.tokens[token_hash(token)]["name"])
        self.save()
        return token, None

    def known(self, token):
        return isinstance(token, str) and token_hash(token) in self.tokens

    def push_locked(self, kind, value):
        self.seq += 1
        self.events.append({"seq": self.seq, "type": kind, "value": value, "at": int(time.time() * 1000)})

    def push(self, kind, value):
        if kind not in TYPES:
            return "invalid type"
        if kind == "key" and value not in KEYS:
            return "invalid key"
        if kind in ("text", "command") and (not isinstance(value, str) or len(value) > 200
                                            or any(ord(c) < 32 or ord(c) == 127 for c in value)):
            return "invalid text"
        with self.lock:
            self.push_locked(kind, value)
        return None

    def since(self, seq):
        with self.lock:
            return [event for event in self.events if event["seq"] > seq], self.seq

    def qr(self, url):
        if which("qrencode") is None:
            return None
        code, out, _ = run(["qrencode", "-t", "SVG", "-m", "1", "-o", "-", url], 5)
        start = out.find("<svg")
        return out[start:] if code == 0 and start >= 0 and "<script" not in out.lower() else None

    def status(self):
        addresses = lan_addresses()
        urls = [f"http://{address}:{self.port}/" for address in addresses]
        state = {"ok": True, "enabled": self.server is not None, "port": self.port, "urls": urls,
                 "phones": [{"id": key[:12], **value} for key, value in self.tokens.items()], "seq": self.seq}
        if self.server is not None:
            state["code"] = self.code
            state["qr"] = self.qr(f"{urls[0]}#pair={self.code}") if urls else None
            if not urls:
                state["reason"] = "This TV is not on a network. Connect to Wi-Fi or a cable first."
        return state


HUB = Hub()


class PhoneHandler(BaseHTTPRequestHandler):
    server_version = "ControlOSRemote/1.0"

    def log_message(self, format, *args):  # noqa: A002
        return

    def reply(self, status, payload, kind="application/json"):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if kind.startswith("text/html"):
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            try:
                self.reply(200, PAGE.read_bytes(), "text/html; charset=utf-8")
            except OSError:
                self.reply(500, {"ok": False})
            return
        if path == "/api/info":
            token = self.headers.get("Authorization", "").removeprefix("Bearer ").strip()
            self.reply(200, {"ok": True, "name": "Control OS", "paired": HUB.known(token)})
            return
        self.reply(404, {"ok": False, "error": "not found"})

    def do_POST(self):  # noqa: N802
        origin = self.headers.get("Origin")
        if origin and origin.split("://", 1)[-1] != self.headers.get("Host", ""):
            self.reply(403, {"ok": False, "error": "origin not allowed"})
            return
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            self.reply(415, {"ok": False, "error": "expected application/json"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length)) if 0 < length <= MAX_BODY else None
        except (ValueError, UnicodeDecodeError):
            payload = None
        if not isinstance(payload, dict):
            self.reply(400, {"ok": False, "error": "invalid body"})
            return
        if self.path == "/api/pair":
            token, error = HUB.pair(payload.get("code"), payload.get("name"))
            self.reply(200 if token else 403, {"ok": True, "token": token} if token else {"ok": False, "error": error})
            return
        if self.path != "/api/send":
            self.reply(404, {"ok": False, "error": "not found"})
            return
        token = self.headers.get("Authorization", "").removeprefix("Bearer ").strip()
        if not HUB.known(token):
            self.reply(401, {"ok": False, "error": "pair this phone first"})
            return
        error = HUB.push(payload.get("type"), payload.get("value"))
        self.reply(400 if error else 200, {"ok": not error, **({"error": error} if error else {})})


def get(query):
    since = (query.get("since") or [""])[0]
    if since.isdigit():
        events, seq = HUB.since(int(since))
        return 200, {"ok": True, "enabled": HUB.server is not None, "events": events, "seq": seq}
    return 200, HUB.status()


def post(payload):
    action = payload.get("action")
    if action == "enable":
        return (200, HUB.status()) if HUB.start() else (500, {"ok": False, "error": f"Port {HUB.port} is busy"})
    if action == "disable":
        HUB.stop()
        return 200, HUB.status()
    if action == "new-code" and HUB.server is not None:
        with HUB.lock:
            HUB.new_code()
        return 200, HUB.status()
    if action == "forget-phones":
        HUB.tokens = {}
        HUB.save()
        return 200, HUB.status()
    return 400, {"ok": False, "error": "invalid action"}


def autostart():
    if HUB.wanted:
        HUB.start()
