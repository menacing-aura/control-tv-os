"""Bluetooth manager: pair game controllers, headphones, speakers, keyboards, and remotes with BlueZ.

GET  /sys/bluetooth          adapter power, paired and nearby devices (bluetoothctl)
POST /sys/bluetooth {"action": "power", "on": true}
                    {"action": "scan"}                 looks for nearby devices for 10 seconds
                    {"action": "pair" | "connect" | "disconnect" | "remove", "address": "AA:BB:CC:DD:EE:FF"}
Pairing registers a no-input agent, so devices that pair with a button (controllers, headphones,
speakers, most remotes) work; a keyboard that asks for a typed PIN is reported as needing one.
"""
import re

from .common import run, which

ADDRESS = re.compile(r"^[0-9A-F]{2}(:[0-9A-F]{2}){5}$")
KINDS = {"input-gaming": "Controller", "audio-headset": "Headphones", "audio-headphones": "Headphones",
         "audio-card": "Speaker", "input-keyboard": "Keyboard", "input-mouse": "Mouse", "input-tablet": "Remote",
         "phone": "Phone", "computer": "Computer"}


def ctl(arguments, timeout=15, stdin=None):
    return run(["bluetoothctl", *arguments], timeout, stdin)


def devices(which_ones=None):
    _, out, _ = ctl(["devices", *([which_ones] if which_ones else [])], 10)
    found = []
    for line in out.splitlines():
        match = re.match(r"^Device ([0-9A-F:]{17}) (.*)$", line.strip())
        if match:
            found.append({"address": match.group(1), "name": match.group(2)})
    return found


def info(address):
    _, out, _ = ctl(["info", address], 10)
    values = {}
    for line in out.splitlines():
        key, _, value = line.strip().partition(": ")
        if key in ("Name", "Alias", "Icon", "Paired", "Trusted", "Connected", "Battery Percentage"):
            values[key] = value
    battery = re.search(r"\((\d+)\)", values.get("Battery Percentage", ""))
    return {"paired": values.get("Paired") == "yes", "connected": values.get("Connected") == "yes",
            "trusted": values.get("Trusted") == "yes", "kind": KINDS.get(values.get("Icon", ""), "Device"),
            "battery": int(battery.group(1)) if battery else None}


def status():
    if which("bluetoothctl") is None:
        return {"ok": True, "available": False, "reason": "Bluetooth needs BlueZ (the bluez package)."}
    code, out, _ = ctl(["show"], 10)
    if code != 0 or "Controller" not in out:
        return {"ok": True, "available": False, "reason": "No Bluetooth adapter was found on this TV."}
    powered = "Powered: yes" in out
    paired = devices("Paired")
    paired_addresses = {device["address"] for device in paired}
    nearby = [device for device in devices() if device["address"] not in paired_addresses]
    detailed = [{**device, **info(device["address"])} for device in paired[:20]]
    return {"ok": True, "available": True, "powered": powered, "paired": detailed,
            "nearby": [{**device, "kind": "Device"} for device in nearby
                       if not re.fullmatch(r"([0-9A-F]{2}-){5}[0-9A-F]{2}", device["name"])][:20]}


def get(_query):
    return 200, status()


def post(payload):
    if which("bluetoothctl") is None:
        return 503, {"ok": False, "error": "Bluetooth is not available"}
    action = payload.get("action")
    if action == "power":
        if not isinstance(payload.get("on"), bool):
            return 400, {"ok": False, "error": "invalid power value"}
        code, _, _ = ctl(["power", "on" if payload["on"] else "off"])
        return 200, {**status(), "ok": code == 0}
    if action == "scan":
        ctl(["--timeout", "10", "scan", "on"], 20)
        return 200, status()
    address = payload.get("address")
    if not isinstance(address, str) or not ADDRESS.match(address):
        return 400, {"ok": False, "error": "invalid address"}
    if action == "pair":
        script = f"agent NoInputNoOutput\ndefault-agent\npair {address}\n"
        code, out, _ = ctl(["--timeout", "25"], 35, script)
        if "PIN" in out or "Passkey" in out or "passkey" in out:
            return 200, {**status(), "ok": False, "error": "This device asks for a PIN. Pair it once with a computer keyboard attached."}
        if "Pairing successful" not in out and not info(address)["paired"]:
            return 200, {**status(), "ok": False, "error": "Pairing did not finish. Put the device in pairing mode and try again."}
        ctl(["trust", address])
        ctl(["connect", address], 25)
        return 200, {**status(), "ok": True}
    if action in ("connect", "disconnect", "remove"):
        code, _, _ = ctl([action, address], 25)
        return 200, {**status(), "ok": code == 0}
    return 400, {"ok": False, "error": "invalid action"}
