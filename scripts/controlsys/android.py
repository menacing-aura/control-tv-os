"""Android apps through Waydroid (https://waydro.id), when it is installed.

Waydroid is not part of Debian 12; it comes from the Waydroid repository and needs a kernel with binder
support. Control OS detects it, starts its session, lists, installs (.apk files from Downloads or a USB
drive), opens, and removes Android apps. On X11 an app opens inside `cage`, a full-screen Wayland
kiosk compositor. Without Waydroid or binder the panel says plainly that Android apps are not available.
"""
import os
import re
from pathlib import Path

from .common import inside_roots, kind_of, media_roots, run, spawn, which

PACKAGE = re.compile(r"^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$")


def binder_supported():
    if Path("/dev/binderfs").exists() or Path("/dev/binder").exists() or Path("/dev/anbox-binder").exists():
        return True
    try:
        return "binder" in Path("/proc/filesystems").read_text()
    except OSError:
        return False


def parse_apps(text):
    apps, current = [], {}
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("Name:"):
            if current.get("package"):
                apps.append(current)
            current = {"name": line[5:].strip()}
        elif line.lower().startswith("packagename:"):
            current["package"] = line.split(":", 1)[1].strip()
    if current.get("package"):
        apps.append(current)
    return [app for app in apps if PACKAGE.match(app["package"])][:200]


def apk_files():
    found = []
    for root in media_roots():
        for folder, dirs, files in os.walk(root):
            depth = len(Path(folder).relative_to(root).parts)
            if depth >= 3:
                dirs[:] = []
            dirs[:] = [d for d in dirs if not d.startswith(".")]
            for name in files:
                if name.lower().endswith(".apk"):
                    found.append({"name": name, "path": str(Path(folder) / name)})
            if len(found) >= 50:
                return found
    return found


def status():
    if which("waydroid") is None:
        return {"ok": True, "available": False, "reason": "Android apps need Waydroid, which is not installed on this device.",
                "binder": binder_supported()}
    if not binder_supported():
        return {"ok": True, "available": False, "installed": True,
                "reason": "This device's kernel has no binder support, so Android apps cannot run on this hardware."}
    code, out, _ = run(["waydroid", "status"], 15)
    session = "RUNNING" in out.split("Session:", 1)[-1].split("\n", 1)[0] if "Session:" in out else False
    initialized = "not initialized" not in out.lower() and code == 0
    state = {"ok": True, "available": True, "initialized": initialized, "session": bool(session), "apps": [],
             "apks": apk_files(), "display": "wayland" if os.environ.get("WAYLAND_DISPLAY") else ("cage" if which("cage") else None)}
    if not initialized:
        state["reason"] = "Waydroid is installed but not set up yet. Run `sudo waydroid init` once."
    elif session:
        code, out, _ = run(["waydroid", "app", "list"], 20)
        state["apps"] = parse_apps(out)
    if state["display"] is None:
        state["note"] = "Install cage to open Android apps full screen in the Control OS session."
    return state


def get(_query):
    return 200, status()


def post(payload):
    action = payload.get("action")
    if which("waydroid") is None:
        return 503, {"ok": False, "error": "Waydroid is not installed"}
    if action == "start":
        process = spawn(["waydroid", "session", "start"])
        return (200, {"ok": True}) if process else (500, {"ok": False, "error": "Could not start Android"})
    if action == "stop":
        code, _, _ = run(["waydroid", "session", "stop"], 30)
        return 200, {"ok": code == 0}
    package = payload.get("package")
    if action in ("launch", "remove"):
        if not isinstance(package, str) or not PACKAGE.match(package):
            return 400, {"ok": False, "error": "invalid package"}
        if action == "remove":
            code, _, err = run(["waydroid", "app", "remove", package], 60)
            return 200, {"ok": code == 0, "error": None if code == 0 else "Could not remove the app"}
        if os.environ.get("WAYLAND_DISPLAY"):
            process = spawn(["waydroid", "app", "launch", package])
        else:
            process = spawn(["cage", "-d", "--", "waydroid", "app", "launch", package]) if which("cage") else None
        return (200, {"ok": True}) if process else (503, {"ok": False, "error": "No Wayland display or cage to show Android apps"})
    if action == "install":
        path = inside_roots(payload.get("path"))
        if path is None or kind_of(path) != "apk" or not path.is_file():
            return 403, {"ok": False, "error": "Choose an .apk file from Downloads or a USB drive"}
        code, _, err = run(["waydroid", "app", "install", str(path)], 180)
        return 200, {"ok": code == 0, "error": None if code == 0 else "The app could not be installed"}
    return 400, {"ok": False, "error": "invalid action"}
