#!/usr/bin/env python3
"""Control OS launch bridge.

A tiny local HTTP service that lets the Control OS interface start streaming apps full screen
through scripts/control-launch.sh, the Browser app open web pages through
scripts/control-browse.sh, and the Terminal app open the system terminal through
scripts/control-terminal.sh. It listens on 127.0.0.1 only and accepts these requests:

    POST /launch   {"id": "store-youtube"}
    POST /browse   {"url": "https://example.com/"}   http and https addresses only
    POST /terminal {}   opens the system terminal emulator full screen (fixed action; the body is
                        ignored, nothing in it is ever run). Off with --no-terminal.
    GET  /health
    POST /home     {}   the Home hotkey was pressed (scripts/control-os-home.sh sends this); counts it
    GET  /home          {"home": <count>}: the interface compares it when it gets focus back
    GET  /keymap        the TV maker's keymap override, if one exists (see docs/OEM-INTEGRATION.md)
    GET  /cursor        the remote cursor settings the launch scripts give the cursor extension
    POST /cursor   {"enabled": true, "speed": "normal", "hold": 600, "motion": "full", "keyboard": true}
                        saves them (Settings › Remote) to $XDG_DATA_HOME/control-os/cursor.json;
                        only these four values, checked against fixed choices, are ever written
    GET  /wifi          Wi-Fi state from NetworkManager (nmcli): radio on/off, the connected network,
                        and the networks in range. {"available": false} without nmcli or Wi-Fi.
    POST /wifi     {"action": "connect", "ssid": "Home", "password": "..."}   joins a network
                   {"action": "disconnect"} | {"action": "radio", "on": true}
                        (Settings › Network). The SSID (1-32 bytes, no control characters) and the
                        password (8-63 characters, or none for open and saved networks) are passed
                        to nmcli as separate arguments; no shell is involved. The password is never
                        logged or returned.
    GET  /sys/<name>?...   POST /sys/<name> {json}
                        Control OS system services (0.8): Android apps, phone remote, voice, search,
                        casting, Bluetooth, Wi-Fi tools, HDMI-CEC, storage, backups, updates, files,
                        network shares, and more. Each lives in scripts/controlsys/<name>.py and
                        documents what it runs; GET /health lists the names.
    GET  /sys/file?path=... plays or shows a file from the media folders (Videos, Music, Pictures,
                        Downloads, USB drives, mounted shares) with HTTP Range; never another path.
    GET  /dev/<id>/<file> a sideloaded dev app (Settings › Developer Mode), only while Developer Mode is on,
                        from $XDG_DATA_HOME/control-os/devapps/<id>/, with a sandbox Content-Security-Policy
                        so the app runs as an opaque origin and cannot use /sys (0.8.5)
    POST /exit     {}   only with --allow-exit: asks the Control OS session that started the
                        bridge (its parent process) to end, by sending it SIGUSR1

Only app ids listed in configs/apps.json are accepted. The id is checked against that list and
passed to the launch script as a single argument; no shell is involved, and no URL or command
from a /launch request is ever used. A /browse address is parsed with urllib.parse, must use
http or https, have a host, carry no user name or password, contain no spaces or control
characters, and be at most 2048 characters; anything else (file:, javascript:, chrome:, data:,
about:, ...) gets 403. The normalized address is passed to the browse script as one argument.
POST /terminal runs scripts/control-terminal.sh with no arguments at all: the request cannot name
a command, a terminal, or a path, and the terminal only ever starts the user's own login shell.

    python3 scripts/launch-bridge.py [--port 8787] [--allow-exit] [--no-terminal]

GET /keymap reads the first of $CONTROL_KEYMAP, /etc/control-os/keymap.json,
$XDG_CONFIG_HOME/control-os/keymap.json (~/.config), and configs/keymap.json that exists, at most
64 KB, and returns it only when it is a JSON object. It never reads any other path.

Set CONTROL_BRIDGE_DRY_RUN=1 to report the browser command without starting a browser
(POST /exit still ends the session).
Python 3.9+ standard library only.
"""

import argparse
import json
import mimetypes
import os
import re
import signal
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit, urlunsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import controlsys  # noqa: E402 - the /sys/<name> system services (scripts/controlsys)
from controlsys.common import inside_roots  # noqa: E402
from controlsys.dev import app_file  # noqa: E402

HOST = "127.0.0.1"  # Fixed on purpose: the bridge must never be reachable from the network.
ROOT = Path(__file__).resolve().parent.parent
LAUNCHER = ROOT / "scripts" / "control-launch.sh"
BROWSER = ROOT / "scripts" / "control-browse.sh"
TERMINAL = ROOT / "scripts" / "control-terminal.sh"
CONFIG = Path(os.environ.get("CONTROL_APPS_CONFIG", ROOT / "configs" / "apps.json"))
LOOPBACK = {"127.0.0.1", "localhost", "::1"}
ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
MAX_BODY = 4096
MAX_SYS_BODY = 4 * 1024 * 1024  # Backup & Restore imports a whole setup through POST /sys/backup.
MAX_KEYMAP = 65536
MAX_URL = 2048
WEB_SCHEMES = ("http", "https")
NMCLI_TIMEOUT = 45


CURSOR_SPEEDS = ("slow", "normal", "fast")
CURSOR_MOTION = ("full", "reduced", "off")
CURSOR_DEFAULTS = {"enabled": True, "speed": "normal", "hold": 600, "motion": "full", "keyboard": True}


def cursor_file():
    data_home = os.environ.get("XDG_DATA_HOME") or os.path.join(os.path.expanduser("~"), ".local", "share")
    return Path(data_home) / "control-os" / "cursor.json"


def clean_cursor(values):
    """The remote cursor settings, or None when any value is missing or not one of the fixed choices."""
    if not isinstance(values, dict) or set(values) - set(CURSOR_DEFAULTS):
        return None
    merged = {**CURSOR_DEFAULTS, **values}
    hold = merged["hold"]
    if (not isinstance(merged["enabled"], bool) or not isinstance(merged["keyboard"], bool) or merged["speed"] not in CURSOR_SPEEDS
            or merged["motion"] not in CURSOR_MOTION or isinstance(hold, bool) or not isinstance(hold, int)
            or not 300 <= hold <= 1500):
        return None
    return merged


def read_cursor():
    try:
        with open(cursor_file(), encoding="utf-8") as handle:
            return clean_cursor(json.load(handle)) or dict(CURSOR_DEFAULTS)
    except (OSError, ValueError):
        return dict(CURSOR_DEFAULTS)


def write_cursor(values):
    path = cursor_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(values) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def allowed_ids():
    """Read the whitelist fresh on each request so edits to apps.json apply without a restart."""
    with open(CONFIG, encoding="utf-8") as handle:
        apps = json.load(handle).get("apps", {})
    return {key for key in apps if isinstance(key, str) and ID_PATTERN.match(key)}


def keymap_candidates():
    """Where a keymap override may live, in order. Fixed paths only; nothing comes from a request."""
    config_home = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    paths = [os.environ.get("CONTROL_KEYMAP"), "/etc/control-os/keymap.json",
             config_home / "control-os" / "keymap.json", ROOT / "configs" / "keymap.json"]
    return [Path(path) for path in paths if path]


def read_keymap():
    """Return (keymap or None, source path or None, error or None)."""
    for path in keymap_candidates():
        try:
            if not path.is_file():
                continue
            if path.stat().st_size > MAX_KEYMAP:
                return None, str(path), "keymap file is larger than 64 KB"
            with open(path, encoding="utf-8") as handle:
                keymap = json.load(handle)
        except OSError:
            continue
        except ValueError:
            return None, str(path), "keymap file is not valid JSON"
        if not isinstance(keymap, dict):
            return None, str(path), "keymap file is not a JSON object"
        return keymap, str(path), None
    return None, None, None


def is_loopback_origin(origin):
    try:
        parts = urlsplit(origin)
    except ValueError:
        return False
    return parts.scheme in ("http", "https") and parts.hostname in LOOPBACK


def web_url(value):
    """Return the normalized http(s) address, or None when the address may not be opened."""
    if not isinstance(value, str) or not value or len(value) > MAX_URL:
        return None
    # No whitespace, control characters, or backslashes (which some parsers treat as slashes).
    if any(ord(ch) < 33 or ord(ch) == 127 or ch == "\\" for ch in value):
        return None
    try:
        parts = urlsplit(value)
        parts.port  # noqa: B018 - raises ValueError for an invalid port
    except ValueError:
        return None
    if parts.scheme.lower() not in WEB_SCHEMES or not parts.hostname:
        return None
    if parts.username is not None or parts.password is not None:
        return None
    normalized = urlunsplit(parts)
    return normalized if normalized.startswith(("http://", "https://")) else None


def launch(app_id, dry_run):
    return run_script(LAUNCHER, app_id, dry_run)


def browse(url, dry_run):
    return run_script(BROWSER, url, dry_run)


def terminal_available():
    """Return the terminal control-terminal.sh would open, or None. Runs the script's --check only."""
    if not TERMINAL.exists():
        return None
    try:
        result = subprocess.run([str(TERMINAL), "--check"], capture_output=True, text=True, timeout=5, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    if result.returncode != 0:
        return None
    first = result.stdout.strip().split()
    return os.path.basename(first[0]) if first else None


def open_terminal(dry_run):
    return run_script(TERMINAL, None, dry_run)


def run_script(script, argument, dry_run):
    # A fixed script path and at most one validated argument; never a shell.
    command = [str(script)] if argument is None else [str(script), argument]
    env = dict(os.environ)
    if dry_run:
        env["CONTROL_LAUNCH_DRY_RUN"] = "1"
        result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=10, check=False)
        return result.returncode == 0, result.stdout.strip() or result.stderr.strip()
    subprocess.Popen(  # noqa: S603 - fixed executable, whitelisted single argument, no shell
        command,
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        close_fds=True,
    )
    return True, ""


def nmcli_path():
    for folder in ("/usr/bin", "/bin", "/usr/sbin", "/sbin"):
        candidate = Path(folder) / "nmcli"
        if candidate.exists():
            return str(candidate)
    return None


def split_terse(line):
    """Split one line of `nmcli --terse --escape yes` output on unescaped colons."""
    fields, current, escaped = [], [], False
    for character in line:
        if escaped:
            current.append(character)
            escaped = False
        elif character == "\\":
            escaped = True
        elif character == ":":
            fields.append("".join(current))
            current = []
        else:
            current.append(character)
    fields.append("".join(current))
    return fields


def run_nmcli(arguments, timeout=NMCLI_TIMEOUT):
    nmcli = nmcli_path()
    if nmcli is None:
        return 127, "", "nmcli is not installed"
    try:
        result = subprocess.run(  # noqa: S603 - fixed executable, arguments are separate list items
            [nmcli, *arguments], capture_output=True, text=True, timeout=timeout, check=False,
            env={**os.environ, "LC_ALL": "C"},
        )
    except subprocess.TimeoutExpired:
        return 124, "", "timed out"
    return result.returncode, result.stdout, result.stderr


def wifi_state(rescan=True):
    if nmcli_path() is None:
        return {"ok": True, "available": False, "reason": "NetworkManager is not installed"}
    code, out, _ = run_nmcli(["--terse", "--escape", "yes", "--fields", "DEVICE,TYPE,STATE,CONNECTION", "device"], 10)
    devices = [split_terse(line) for line in out.splitlines() if line]
    wifi_devices = [d for d in devices if len(d) >= 4 and d[1] == "wifi"]
    ethernet = any(len(d) >= 3 and d[1] == "ethernet" and d[2].startswith("connected") for d in devices)
    code, out, _ = run_nmcli(["--terse", "radio", "wifi"], 10)
    enabled = out.strip() == "enabled"
    state = {"ok": True, "available": bool(wifi_devices), "enabled": enabled, "ethernet": ethernet,
             "connected": None, "networks": []}
    if not wifi_devices:
        state["reason"] = "No Wi-Fi adapter was found"
        return state
    for device in wifi_devices:
        if device[2] == "connected":
            state["connected"] = device[3]
    if not enabled:
        return state
    code, out, _ = run_nmcli(["--terse", "--fields", "NAME,TYPE", "connection", "show"], 10)
    known = {f[0] for f in (split_terse(line) for line in out.splitlines() if line)
             if len(f) >= 2 and f[1] in ("802-11-wireless", "wifi")}
    code, out, _ = run_nmcli(["--terse", "--escape", "yes", "--fields", "IN-USE,SSID,SIGNAL,SECURITY",
                              "device", "wifi", "list", "--rescan", "auto" if rescan else "no"], 30)
    networks = {}
    for line in out.splitlines():
        fields = split_terse(line)
        if len(fields) < 4 or not fields[1]:
            continue
        ssid = fields[1]
        try:
            signal_strength = int(fields[2])
        except ValueError:
            signal_strength = 0
        entry = {"ssid": ssid, "signal": signal_strength, "secure": fields[3] not in ("", "--"),
                 "active": fields[0].strip() == "*", "known": ssid in known}
        previous = networks.get(ssid)
        if previous is None or entry["active"] or (not previous["active"] and entry["signal"] > previous["signal"]):
            networks[ssid] = entry
    state["networks"] = sorted(networks.values(), key=lambda n: (not n["active"], -n["signal"], n["ssid"].lower()))[:30]
    return state


def valid_ssid(value):
    return (isinstance(value, str) and 1 <= len(value.encode("utf-8")) <= 32
            and not any(ord(c) < 32 or ord(c) == 127 for c in value))


def valid_password(value):
    return value is None or value == "" or (
        isinstance(value, str) and 8 <= len(value) <= 63 and not any(ord(c) < 32 or ord(c) == 127 for c in value))


def wifi_error(stderr):
    text = stderr.lower()
    if "secrets were required" in text or "802-1x" in text or "password" in text or "psk" in text:
        return "The password was not accepted"
    if "no network with ssid" in text:
        return "That network is out of range"
    if "not authorized" in text or "insufficient privileges" in text:
        return "This user may not change Wi-Fi"
    if "timed out" in text or "timeout" in text:
        return "The network did not answer in time"
    return "Could not connect"


def wifi_action(payload):
    action = payload.get("action") if isinstance(payload, dict) else None
    if nmcli_path() is None:
        return 503, {"ok": False, "error": "NetworkManager is not installed"}
    if action == "radio":
        on = payload.get("on")
        if not isinstance(on, bool):
            return 400, {"ok": False, "error": "invalid radio value"}
        code, _, err = run_nmcli(["radio", "wifi", "on" if on else "off"], 15)
        return (200, {"ok": True, "enabled": on}) if code == 0 else (500, {"ok": False, "error": wifi_error(err)})
    if action == "disconnect":
        state = wifi_state(rescan=False)
        if not state.get("connected"):
            return 200, {"ok": True, "connected": None}
        code, _, err = run_nmcli(["connection", "down", "id", state["connected"]], 20)
        return (200, {"ok": True, "connected": None}) if code == 0 else (500, {"ok": False, "error": wifi_error(err)})
    if action != "connect":
        return 400, {"ok": False, "error": "invalid action"}
    ssid, password = payload.get("ssid"), payload.get("password")
    if not valid_ssid(ssid):
        return 400, {"ok": False, "error": "invalid network name"}
    if not valid_password(password):
        return 400, {"ok": False, "error": "Wi-Fi passwords are 8 to 63 characters"}
    if password:
        # A new password replaces any saved profile of the same name.
        run_nmcli(["connection", "delete", "id", ssid], 15)
        code, _, err = run_nmcli(["device", "wifi", "connect", ssid, "password", password])
    else:
        code, out, _ = run_nmcli(["--terse", "--fields", "NAME", "connection", "show"], 10)
        known = {split_terse(line)[0] for line in out.splitlines() if line}
        if ssid in known:
            code, _, err = run_nmcli(["connection", "up", "id", ssid])
        else:
            code, _, err = run_nmcli(["device", "wifi", "connect", ssid])
    if code != 0:
        return 200, {"ok": False, "error": wifi_error(err), "needsPassword": "secrets were required" in err.lower()}
    return 200, {"ok": True, "connected": ssid}


class Handler(BaseHTTPRequestHandler):
    server_version = "ControlOSLaunchBridge/1.0"
    dry_run = False
    exit_pid = None  # The session to signal on POST /exit; None when exiting is not allowed.
    allow_terminal = True  # False with --no-terminal: POST /terminal answers 403.
    home_count = 0  # How many times the Home hotkey was pressed (POST /home).
    home_lock = threading.Lock()

    def log_message(self, format, *args):  # noqa: A002 - matches the base class signature
        if args and isinstance(args[0], str) and "/sys/remote?since=" in args[0]:
            return  # The interface polls the phone remote several times a second; keep the log readable.
        sys.stderr.write("launch-bridge: %s\n" % (format % args))

    # Reject requests whose Host is not this machine, which blocks DNS rebinding.
    def host_ok(self):
        host = self.headers.get("Host", "")
        name = urlsplit("//" + host).hostname
        return name in LOOPBACK

    def origin(self):
        return self.headers.get("Origin")

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = self.origin()
        if origin and is_loopback_origin(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def guard(self):
        if not self.host_ok():
            self.send_json(403, {"ok": False, "error": "host not allowed"})
            return False
        origin = self.origin()
        if origin is not None and not is_loopback_origin(origin):
            self.send_json(403, {"ok": False, "error": "origin not allowed"})
            return False
        return True

    def do_OPTIONS(self):  # noqa: N802
        if not self.guard():
            return
        self.send_response(204)
        origin = self.origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "POST, GET")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):  # noqa: N802
        if self.path.startswith("/dev/"):
            self.send_dev_app()
            return
        if not self.guard():
            return
        if self.path.startswith("/sys/file?"):
            self.send_file()
            return
        if self.path.startswith("/sys/"):
            self.system("GET")
            return
        if self.path == "/home":
            self.send_json(200, {"ok": True, "home": Handler.home_count})
            return
        if self.path == "/keymap":
            keymap, source, error = read_keymap()
            response = {"ok": error is None, "keymap": keymap, "source": source}
            if error:
                response["error"] = error
            self.send_json(200, response)
            return
        if self.path == "/cursor":
            self.send_json(200, {"ok": True, "cursor": read_cursor()})
            return
        if self.path == "/wifi":
            self.send_json(200, {"dryRun": True, "ok": True, "available": False} if self.dry_run else wifi_state())
            return
        if self.path != "/health":
            self.send_json(404, {"ok": False, "error": "not found"})
            return
        self.send_json(200, {
            "home": Handler.home_count,
            "ok": True,
            "apps": sorted(allowed_ids()),
            "dryRun": self.dry_run,
            "canExit": self.exit_pid is not None,
            "canBrowse": BROWSER.exists(),
            "canTerminal": self.allow_terminal and terminal_available() is not None,
            "cursor": True,
            "canWifi": nmcli_path() is not None,
            "system": controlsys.names(),
        })

    def do_POST(self):  # noqa: N802
        if not self.guard():
            return
        if self.path.startswith("/sys/"):
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self.send_json(415, {"ok": False, "error": "expected application/json"})
                return
            self.system("POST")
            return
        if self.path not in ("/launch", "/browse", "/exit", "/home", "/terminal", "/cursor", "/wifi"):
            self.send_json(404, {"ok": False, "error": "not found"})
            return
        # Requiring JSON also forces a CORS preflight, which guard() checks, for any cross-origin page.
        if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
            self.send_json(415, {"ok": False, "error": "expected application/json"})
            return
        if self.path == "/exit":
            self.exit_session()
            return
        if self.path == "/terminal":
            self.terminal()
            return
        if self.path == "/home":
            with Handler.home_lock:
                Handler.home_count += 1
                count = Handler.home_count
            self.send_json(200, {"ok": True, "home": count})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = -1
        if length <= 0 or length > MAX_BODY:
            self.send_json(400, {"ok": False, "error": "invalid body"})
            return
        try:
            payload = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            self.send_json(400, {"ok": False, "error": "invalid json"})
            return
        if self.path == "/browse":
            self.browse(payload)
            return
        if self.path == "/wifi":
            if self.dry_run:
                self.send_json(200, {"ok": True, "dryRun": True})
                return
            status, response = wifi_action(payload)
            self.send_json(status, response)
            return
        if self.path == "/cursor":
            values = clean_cursor(payload)
            if values is None:
                self.send_json(400, {"ok": False, "error": "invalid cursor settings"})
                return
            try:
                write_cursor(values)
            except OSError:
                self.send_json(500, {"ok": False, "error": "could not save"})
                return
            self.send_json(200, {"ok": True, "cursor": values})
            return
        app_id = payload.get("id") if isinstance(payload, dict) else None
        if not isinstance(app_id, str) or not ID_PATTERN.match(app_id):
            self.send_json(400, {"ok": False, "error": "invalid id"})
            return
        if app_id not in allowed_ids():
            self.send_json(403, {"ok": False, "error": "app not allowed"})
            return
        ok, output = launch(app_id, self.dry_run)
        if not ok:
            self.send_json(500, {"ok": False, "error": "launch failed"})
            return
        response = {"ok": True, "id": app_id, "dryRun": self.dry_run, "home": Handler.home_count}
        if self.dry_run:
            response["command"] = output
        self.send_json(200, response)

    def system(self, method):
        parts = urlsplit(self.path)
        name = parts.path[len("/sys/"):]
        payload = None
        if method == "POST":
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = -1
            if length <= 0 or length > MAX_SYS_BODY:
                self.send_json(400, {"ok": False, "error": "invalid body"})
                return
            try:
                payload = json.loads(self.rfile.read(length))
            except (ValueError, UnicodeDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid json"})
                return
        status, response = controlsys.handle(method, name, parse_qs(parts.query), payload)
        self.send_json(status, response)

    def send_dev_app(self):
        """GET /dev/<id>/<file>: a sideloaded dev app's own files, sandboxed (see scripts/controlsys/dev.py)."""
        origin = self.origin()
        if not self.host_ok() or (origin is not None and origin != "null" and not is_loopback_origin(origin)):
            self.send_json(403, {"ok": False, "error": "not allowed"})
            return
        parts = urlsplit(self.path).path.split("/", 3)
        app_id = parts[2] if len(parts) > 2 else ""
        if len(parts) == 3:  # /dev/<id> without the slash: relative links need it
            self.send_response(301)
            self.send_header("Location", f"/dev/{app_id}/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        path = app_file(app_id, unquote(parts[3]) if len(parts) > 3 else "")
        if path is None:
            self.send_json(404, {"ok": False, "error": "not found"})
            return
        body = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock; "
                         "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https:; connect-src 'self' https: wss:")
        if origin is not None:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self):
        """GET /sys/file?path=... plays a file from the media folders in the interface (Range supported)."""
        raw = (parse_qs(urlsplit(self.path).query).get("path") or [""])[0]
        path = inside_roots(raw)
        if path is None or not path.is_file():
            self.send_json(404, {"ok": False, "error": "not found"})
            return
        size = path.stat().st_size
        start, end = 0, size - 1
        ranged = self.headers.get("Range", "")
        match = re.match(r"^bytes=(\d*)-(\d*)$", ranged.strip())
        if match and (match.group(1) or match.group(2)):
            if match.group(1):
                start = int(match.group(1))
                end = min(int(match.group(2)), size - 1) if match.group(2) else size - 1
            else:
                start = max(0, size - int(match.group(2)))
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
        kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        self.send_response(206 if match else 200)
        self.send_header("Content-Type", kind)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if match:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("X-Content-Type-Options", "nosniff")
        origin = self.origin()
        if origin and is_loopback_origin(origin):  # 0.8.5: subtitle files are read with fetch()
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        with open(path, "rb") as handle:
            handle.seek(start)
            remaining = end - start + 1
            while remaining > 0:
                chunk = handle.read(min(65536, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    return
                remaining -= len(chunk)

    def browse(self, payload):
        raw = payload.get("url") if isinstance(payload, dict) else None
        if not isinstance(raw, str):
            self.send_json(400, {"ok": False, "error": "invalid url"})
            return
        url = web_url(raw)
        if url is None:
            self.send_json(403, {"ok": False, "error": "only http and https addresses can be opened"})
            return
        ok, output = browse(url, self.dry_run)
        if not ok:
            self.send_json(500, {"ok": False, "error": "browser failed"})
            return
        response = {"ok": True, "url": url, "dryRun": self.dry_run, "home": Handler.home_count}
        if self.dry_run:
            response["command"] = output
        self.send_json(200, response)

    def terminal(self):
        # The body is never used: there is nothing a request can choose about the terminal.
        if not self.allow_terminal:
            self.send_json(403, {"ok": False, "error": "terminal not allowed"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = -1
        if length < 0 or length > MAX_BODY:
            self.send_json(400, {"ok": False, "error": "invalid body"})
            return
        if length:
            self.rfile.read(length)  # Read and thrown away.
        name = terminal_available()
        if name is None:
            self.send_json(503, {"ok": False, "error": "no terminal emulator installed"})
            return
        ok, output = open_terminal(self.dry_run)
        if not ok:
            self.send_json(500, {"ok": False, "error": "terminal failed"})
            return
        response = {"ok": True, "terminal": name, "dryRun": self.dry_run, "home": Handler.home_count}
        if self.dry_run:
            response["command"] = output
        self.send_json(200, response)

    def exit_session(self):
        if self.exit_pid is None:
            self.send_json(403, {"ok": False, "error": "exit not allowed"})
            return
        self.send_json(200, {"ok": True})
        try:
            os.kill(self.exit_pid, signal.SIGUSR1)
        except OSError as error:
            sys.stderr.write(f"launch-bridge: could not end the session: {error}\n")


def main():
    parser = argparse.ArgumentParser(description="Control OS launch bridge (127.0.0.1 only)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("CONTROL_BRIDGE_PORT", "8787")))
    parser.add_argument(
        "--allow-exit",
        action="store_true",
        help="let POST /exit end the Control OS session that started this bridge (its parent process)",
    )
    parser.add_argument(
        "--no-terminal",
        action="store_true",
        help="refuse POST /terminal, for devices that must not offer a system terminal",
    )
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    for script in (LAUNCHER, BROWSER):
        if not script.exists():
            parser.error(f"launcher not found: {script}")
    allowed_ids()  # Fail early when apps.json is missing or invalid.

    Handler.dry_run = os.environ.get("CONTROL_BRIDGE_DRY_RUN") == "1"
    Handler.allow_terminal = not args.no_terminal and os.environ.get("CONTROL_NO_TERMINAL") != "1"
    parent = os.getppid()
    Handler.exit_pid = parent if args.allow_exit and parent > 1 else None
    server = ThreadingHTTPServer((HOST, args.port), Handler)
    controlsys.start()
    mode = " (dry run)" if Handler.dry_run else ""
    sys.stderr.write(f"launch-bridge: listening on http://{HOST}:{args.port}{mode}\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
