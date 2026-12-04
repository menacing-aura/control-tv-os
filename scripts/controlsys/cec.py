"""HDMI-CEC: control the TV and other HDMI devices over the HDMI cable with libcec's cec-client.

GET  /sys/cec           adapter, settings, and the devices last found on the CEC bus
POST /sys/cec {"action": "scan"}                       asks every device on the bus who it is
              {"action": "tv-on" | "tv-off" | "active" | "standby-all"}
              {"action": "volume", "direction": "up" | "down" | "mute"}   to the TV or AV receiver
              {"action": "switch", "address": "2.0.0.0"}                  shows that HDMI device
              {"action": "settings", "tvPower": true, "audio": false}
tvPower: the TV turns off when Control OS goes to standby and on (switched to Control OS) when it
wakes. audio: the remote's volume keys also go to the TV or AV receiver. Remote buttons over CEC
reach Control OS as key presses (docs/OEM-INTEGRATION.md, section 5).
"""
import re

from .common import read_json, run, which, write_json

SETTINGS = "cec.json"
PHYSICAL = re.compile(r"^(\d{1,2})\.(\d{1,2})\.(\d{1,2})\.(\d{1,2})$")
_cache = {"devices": []}


def settings():
    saved = read_json(SETTINGS, {})
    return {"tvPower": saved.get("tvPower") is True, "audio": saved.get("audio") is True}


def client(command, timeout=20):
    """Sends one command with `cec-client -s -d 1` (single command mode, quiet)."""
    return run(["cec-client", "-s", "-d", "1"], timeout, command + "\n")


def adapters():
    if which("cec-client") is None:
        return None
    _, out, _ = run(["cec-client", "-l"], 10)
    found = re.search(r"Found devices:\s*(\d+)", out)
    return int(found.group(1)) if found else 0


def parse_scan(text):
    devices, current = [], None
    for line in text.splitlines():
        header = re.match(r"^device #(\d+):\s*(.+)$", line.strip())
        if header:
            current = {"logical": int(header.group(1)), "type": header.group(2).strip()}
            devices.append(current)
            continue
        if current is None or ":" not in line:
            continue
        key, _, value = line.partition(":")
        key = key.strip().lower()
        if key in ("address", "vendor", "osd string", "power status", "active source", "cec version"):
            current[{"osd string": "name", "power status": "power", "active source": "active",
                     "cec version": "version"}.get(key, key)] = value.strip()
    for device in devices:
        device["active"] = device.get("active") == "yes"
    return devices


def status():
    count = adapters()
    if count is None:
        return {"ok": True, "available": False, "reason": "HDMI-CEC needs cec-client (the cec-utils package)."}
    if count == 0:
        return {"ok": True, "available": False, "installed": True,
                "reason": "No HDMI-CEC adapter was found. Most PC graphics cards do not carry CEC; a USB-CEC adapter (Pulse-Eight) or a board with CEC adds it."}
    return {"ok": True, "available": True, "adapters": count, "settings": settings(), "devices": _cache["devices"]}


def get(_query):
    return 200, status()


def post(payload):
    action = payload.get("action")
    if action == "settings":
        values = settings()
        for key in ("tvPower", "audio"):
            if isinstance(payload.get(key), bool):
                values[key] = payload[key]
        write_json(SETTINGS, values)
        return 200, {**status(), "settings": values}
    state = status()
    if not state["available"]:
        return 503, {"ok": False, "error": state["reason"]}
    if action == "scan":
        _, out, _ = client("scan", 40)
        _cache["devices"] = parse_scan(out)
        return 200, status()
    commands = {"tv-on": "on 0", "tv-off": "standby 0", "active": "as", "standby-all": "standby f"}
    if action in commands:
        code, _, _ = client(commands[action])
        return 200, {"ok": code == 0}
    if action == "volume":
        command = {"up": "volup", "down": "voldown", "mute": "mute"}.get(payload.get("direction"))
        if command is None:
            return 400, {"ok": False, "error": "invalid direction"}
        code, _, _ = client(command)
        return 200, {"ok": code == 0}
    if action == "switch":
        match = PHYSICAL.match(str(payload.get("address", "")))
        if not match or any(int(part) > 15 for part in match.groups()):
            return 400, {"ok": False, "error": "invalid physical address"}
        a, b, c, d = (int(part) for part in match.groups())
        code, _, _ = client(f"tx 4F:86:{a:X}{b:X}:{c:X}{d:X}")  # Set Stream Path, broadcast
        return 200, {"ok": code == 0}
    return 400, {"ok": False, "error": "invalid action"}
