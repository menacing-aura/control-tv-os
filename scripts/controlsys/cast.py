"""Casting and Screen Mirroring receivers.

AirPlay (screen mirroring and audio from iPhone, iPad, and Mac) runs UxPlay; UPnP/DLNA media casting
(send a video, song, or photo from apps such as VLC or BubbleUPnP) runs gmediarender. Both are
Debian 12 packages. Google Cast (Chromecast) and Miracast receivers are not available as free
software in Debian, so the panel says so. Receivers are started and stopped here, the bridge keeps
them running, and "Start with Control OS" brings them back when the bridge starts.

POST /sys/cast {"action": "start", "service": "airplay" | "dlna"} | {"action": "stop", ...}
             {"action": "settings", "name": "Living room", "autostart": {"airplay": true}
              "resolution": "1920x1080", "fps": 30}
"""
import threading
import uuid

from .common import clean_text, read_json, spawn, which, write_json

SETTINGS = "cast.json"
RESOLUTIONS = ("1280x720", "1920x1080", "3840x2160")
FPS = (24, 30, 60)
PROGRAMS = {"airplay": "uxplay", "dlna": "gmediarender"}
_processes = {}
_lock = threading.Lock()


def settings():
    saved = read_json(SETTINGS, {})
    autostart = saved.get("autostart") if isinstance(saved.get("autostart"), dict) else {}
    return {
        "name": clean_text(saved.get("name"), 40) or "Control OS",
        "autostart": {service: autostart.get(service) is True for service in PROGRAMS},
        "resolution": saved.get("resolution") if saved.get("resolution") in RESOLUTIONS else "1920x1080",
        "fps": saved.get("fps") if saved.get("fps") in FPS else 30,
        "uuid": saved.get("uuid") if isinstance(saved.get("uuid"), str) and len(saved["uuid"]) == 36 else str(uuid.uuid4()),
    }


def command(service, values):
    if service == "airplay":
        return ["uxplay", "-n", values["name"], "-nh", "-fs", "-s", f"{values['resolution']}@{values['fps']}"]
    return ["gmediarender", "-f", values["name"], "-u", values["uuid"]]


def running(service):
    process = _processes.get(service)
    return process is not None and process.poll() is None


def start(service):
    values = settings()
    with _lock:
        if running(service):
            return True
        if which(PROGRAMS[service]) is None:
            return False
        process = spawn(command(service, values))
        if process is None:
            return False
        _processes[service] = process
    return True


def stop(service):
    with _lock:
        process = _processes.pop(service, None)
    if process is not None and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except Exception:  # noqa: BLE001 - make sure it is gone
            process.kill()


def status():
    values = settings()
    services = {}
    for service, program in PROGRAMS.items():
        services[service] = {"installed": which(program) is not None, "running": running(service),
                             "autostart": values["autostart"][service]}
    return {"ok": True, "settings": values, "services": services,
            "unsupported": ["Google Cast (Chromecast)", "Miracast (Android and Windows screen casting)"]}


def get(_query):
    return 200, status()


def post(payload):
    action = payload.get("action")
    service = payload.get("service")
    if action in ("start", "stop"):
        if service not in PROGRAMS:
            return 400, {"ok": False, "error": "invalid service"}
        if action == "stop":
            stop(service)
            return 200, status()
        if not start(service):
            return 503, {"ok": False, "error": f"{PROGRAMS[service]} is not installed"}
        return 200, status()
    if action == "settings":
        values = settings()
        name = payload.get("name", values["name"])
        if clean_text(name, 40) is None:
            return 400, {"ok": False, "error": "Names are 1 to 40 characters"}
        values["name"] = name
        autostart = payload.get("autostart", {})
        if isinstance(autostart, dict):
            for key, value in autostart.items():
                if key in PROGRAMS and isinstance(value, bool):
                    values["autostart"][key] = value
        if payload.get("resolution") in RESOLUTIONS:
            values["resolution"] = payload["resolution"]
        if payload.get("fps") in FPS:
            values["fps"] = payload["fps"]
        write_json(SETTINGS, values)
        for key in PROGRAMS:  # A running receiver restarts with the new name and options.
            if running(key):
                stop(key)
                start(key)
        return 200, status()
    return 400, {"ok": False, "error": "invalid action"}


def autostart():
    values = settings()
    for service, wanted in values["autostart"].items():
        if wanted:
            start(service)
