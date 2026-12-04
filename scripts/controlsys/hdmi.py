"""HDMI device detection: displays on the HDMI (and DisplayPort) outputs, their names and modes from EDID,
HDMI audio outputs, and HDMI-CEC devices (game consoles, soundbars, players) last found by cec.py.

GET /sys/hdmi -> {"displays": [...], "audio": [...], "cec": [...]}. The interface polls it to tell you
when a display or device is plugged in or out. CONTROL_DRM_ROOT replaces /sys/class/drm for tests.
"""
import os
import re
from pathlib import Path

from . import cec
from .common import run, which


def edid_name(data):
    for start in (54, 72, 90, 108):
        block = data[start:start + 18]
        if len(block) == 18 and block[0:3] == b"\x00\x00\x00" and block[3] == 0xFC:
            return block[5:18].split(b"\n")[0].decode("ascii", "replace").strip()
    return None


def edid_maker(data):
    if len(data) < 10 or data[0:8] != b"\x00\xff\xff\xff\xff\xff\xff\x00":
        return None
    value = (data[8] << 8) | data[9]
    letters = [(value >> 10) & 31, (value >> 5) & 31, value & 31]
    return "".join(chr(64 + letter) for letter in letters if 1 <= letter <= 26) or None


def displays():
    root = Path(os.environ.get("CONTROL_DRM_ROOT", "/sys/class/drm"))
    found = []
    try:
        entries = sorted(root.iterdir())
    except OSError:
        return found
    for entry in entries:
        match = re.match(r"^card\d+-((HDMI|DP|eDP|DVI)[-A-Z]*-\d+)$", entry.name)
        if not match:
            continue
        try:
            connected = (entry / "status").read_text().strip() == "connected"
        except OSError:
            continue
        display = {"port": match.group(1), "kind": match.group(2), "connected": connected}
        if connected:
            try:
                data = (entry / "edid").read_bytes()
            except OSError:
                data = b""
            display["name"] = edid_name(data) or "Display"
            display["maker"] = edid_maker(data)
            try:
                modes = [line for line in (entry / "modes").read_text().split() if line]
            except OSError:
                modes = []
            display["modes"] = list(dict.fromkeys(modes))[:8]
        found.append(display)
    return found


def audio_outputs():
    if which("aplay") is None:
        return []
    _, out, _ = run(["aplay", "-l"], 5)
    return [line.split(":", 1)[1].strip() for line in out.splitlines() if line.startswith("card ") and "HDMI" in line.upper()][:8]


def get(_query):
    shown = displays()
    return 200, {"ok": True, "displays": shown, "connected": [d["port"] for d in shown if d["connected"]],
                 "audio": audio_outputs(), "cec": cec.status().get("devices", [])}
