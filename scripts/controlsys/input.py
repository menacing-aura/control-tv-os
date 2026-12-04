"""Phone keyboard and phone remote keys for apps in front of Control OS.

When a full-screen app or web page (not the Control OS interface) has the focus, the interface hands
phone-remote keys and typed text here, and they are sent to that window with xdotool on the X display.
POST /sys/input {"action": "type", "text": "hello"} | {"action": "key", "key": "up"}
Home runs scripts/control-os-home.sh, the same path as the remote's Home button.
"""
import os

from .common import ROOT, run, spawn, which

XKEYS = {"up": "Up", "down": "Down", "left": "Left", "right": "Right", "ok": "Return", "enter": "Return",
         "back": "Escape", "backspace": "BackSpace", "playPause": "XF86AudioPlay", "volumeUp": "XF86AudioRaiseVolume",
         "volumeDown": "XF86AudioLowerVolume", "mute": "XF86AudioMute", "rewind": "Left", "fastForward": "Right",
         "channelUp": "Prior", "channelDown": "Next", "search": "slash", "menu": "Menu", "info": "i"}


def status():
    available = which("xdotool") is not None and bool(os.environ.get("DISPLAY"))
    return {"ok": True, "available": available,
            **({} if available else {"reason": "Typing into other apps needs xdotool and the Control OS display."})}


def get(_query):
    return 200, status()


def post(payload):
    action = payload.get("action")
    if action == "key" and payload.get("key") == "home":
        script = ROOT / "scripts" / "control-os-home.sh"
        return (200, {"ok": True}) if script.exists() and spawn([str(script)]) else (503, {"ok": False})
    if not status()["available"]:
        return 503, {"ok": False, "error": status()["reason"]}
    if action == "type":
        text = payload.get("text")
        if not isinstance(text, str) or not 1 <= len(text) <= 200 or any(ord(c) < 32 or ord(c) == 127 for c in text):
            return 400, {"ok": False, "error": "invalid text"}
        code, _, _ = run(["xdotool", "type", "--delay", "12", "--", text], 30)
        return 200, {"ok": code == 0}
    if action == "key":
        key = XKEYS.get(payload.get("key"))
        if key is None:
            return 400, {"ok": False, "error": "invalid key"}
        code, _, _ = run(["xdotool", "key", "--", key], 5)
        return 200, {"ok": code == 0}
    return 400, {"ok": False, "error": "invalid action"}
