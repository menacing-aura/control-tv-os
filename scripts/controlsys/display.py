"""Turns the picture off for standby and back on when Control Room TV OS wakes (DPMS via xset), so the
sleep timer and standby really darken the screen on a device. POST /sys/display {"action": "off" | "on"}.
"""
import os

from .common import run, which


def get(_query):
    return 200, {"ok": True, "available": which("xset") is not None and bool(os.environ.get("DISPLAY"))}


def post(payload):
    action = payload.get("action")
    if action not in ("off", "on"):
        return 400, {"ok": False, "error": "invalid action"}
    if which("xset") is None or not os.environ.get("DISPLAY"):
        return 503, {"ok": False, "error": "Screen power needs xset and the Control Room TV OS display"}
    if action == "off":
        code, _, _ = run(["xset", "dpms", "force", "off"], 5)
    else:
        run(["xset", "dpms", "force", "on"], 5)
        code, _, _ = run(["xset", "s", "reset"], 5)
    return 200, {"ok": code == 0}
