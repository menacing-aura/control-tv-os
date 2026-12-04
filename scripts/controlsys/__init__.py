"""Control OS system services behind the launch bridge's /sys/<name> routes.

The bridge (scripts/launch-bridge.py, 127.0.0.1 only) hands GET /sys/<name>?... and POST /sys/<name>
{json} here. Each module answers with (status, json). Only the names in ROUTES exist. The one network-
facing piece, the phone remote (remote.py), is off until the user turns it on.
"""
from . import android, backup, bluetooth, cast, cec, dev, display, files, game, guest, hdmi, photos, shares, speech, storage, sync, updates, input as keyboard_input, network, remote, search, voice

ROUTES = {
    "android": android,
    "backup": backup,
    "bluetooth": bluetooth,
    "cast": cast,
    "cec": cec,
    "dev": dev,
    "display": display,
    "files": files,
    "game": game,
    "guest": guest,
    "hdmi": hdmi,
    "input": keyboard_input,
    "network": network,
    "photos": photos,
    "remote": remote,
    "search": search,
    "shares": shares,
    "speech": speech,
    "storage": storage,
    "sync": sync,
    "updates": updates,
    "voice": voice,
}


def handle(method, name, query, payload):
    module = ROUTES.get(name)
    if module is None:
        return 404, {"ok": False, "error": "not found"}
    if method == "GET":
        handler = getattr(module, "get", None)
        return handler(query) if handler else (405, {"ok": False, "error": "method not allowed"})
    handler = getattr(module, "post", None)
    if handler is None:
        return 405, {"ok": False, "error": "method not allowed"}
    if not isinstance(payload, dict):
        return 400, {"ok": False, "error": "invalid body"}
    try:
        return handler(payload)
    except (OSError, ValueError) as error:
        return 500, {"ok": False, "error": f"{type(error).__name__}"}


def names():
    return sorted(ROUTES)


def start():
    """Things that come back on by themselves when the bridge starts (a phone remote left on)."""
    remote.autostart()
    cast.autostart()
    guest.autostart()
    shares.autostart()
