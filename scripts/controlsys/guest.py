"""Guest Mode sessions: while a guest session runs, the full-screen apps and web pages open in separate
"guest" browser profiles (scripts/lib/browser.sh checks the session file), so a guest's sign-ins,
cookies, and history never mix with yours. Ending the session (or a timeout, standby, or restart)
deletes those profiles.

GET  /sys/guest                   {"active": bool, "endsAt": epoch seconds or 0}
POST /sys/guest {"action": "start", "minutes": 0 | 60 | 120 | 240}   0 means until you leave Guest Mode
                {"action": "end"}
"""
import json
import shutil
import time

from .common import data_dir, home

LENGTHS = (0, 60, 120, 240)


def flag():
    return data_dir() / "guest-session"


def guest_profiles():
    user = home()
    return [data_dir() / "guest-profiles", user / ".var/app/org.chromium.Chromium/data/control-os/guest-profiles",
            user / "snap/chromium/common/control-os/guest-profiles"]


def state():
    try:
        saved = json.loads(flag().read_text())
    except (OSError, ValueError):
        return {"ok": True, "active": False, "endsAt": 0}
    return {"ok": True, "active": True, "startedAt": saved.get("startedAt", 0), "endsAt": saved.get("endsAt", 0)}


def end():
    removed = 0
    for folder in guest_profiles():
        if folder.is_dir() and not folder.is_symlink():
            shutil.rmtree(folder, ignore_errors=True)
            removed += 1
    try:
        flag().unlink()
    except OSError:
        pass
    return removed


def get(_query):
    current = state()
    if current["active"] and current["endsAt"] and time.time() > current["endsAt"]:
        end()
        return 200, {"ok": True, "active": False, "endsAt": 0, "expired": True}
    return 200, current


def post(payload):
    action = payload.get("action")
    if action == "start":
        minutes = payload.get("minutes", 0)
        if minutes not in LENGTHS or isinstance(minutes, bool):
            return 400, {"ok": False, "error": "invalid length"}
        end()  # A new guest never inherits the last guest's sign-ins.
        now = int(time.time())
        flag().write_text(json.dumps({"startedAt": now, "endsAt": now + minutes * 60 if minutes else 0}))
        return 200, state()
    if action == "end":
        return 200, {"ok": True, "active": False, "endsAt": 0, "cleared": end()}
    return 400, {"ok": False, "error": "invalid action"}


def autostart():
    """A guest session left over from a crash or power cut is ended and cleaned when the bridge starts."""
    if flag().exists():
        end()
