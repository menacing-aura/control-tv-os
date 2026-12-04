"""Wi-Fi manager extras next to the bridge's /wifi (scan and connect): saved networks, forgetting one,
connection details, and a troubleshooter. NetworkManager's nmcli does the work.

GET  /sys/network                      saved Wi-Fi networks and details of the active connection
POST /sys/network {"action": "forget", "name": "Home"}
                  {"action": "troubleshoot"}   step-by-step checks, each with a plain-language result
                  {"action": "fix"}            turns Wi-Fi off and on again and reconnects the last network
"""
import socket
import time

from .common import run, which


def terse(line):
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


def saved_networks():
    _, out, _ = run(["nmcli", "--terse", "--escape", "yes", "--fields", "NAME,TYPE,DEVICE,TIMESTAMP-REAL", "connection", "show"], 10)
    networks = []
    for line in out.splitlines():
        fields = terse(line)
        if len(fields) >= 4 and fields[1] in ("802-11-wireless", "wifi"):
            networks.append({"name": fields[0], "active": bool(fields[2]), "lastUsed": fields[3] if fields[3] != "never" else ""})
    return networks


def details():
    _, out, _ = run(["nmcli", "--terse", "--fields", "DEVICE,TYPE,STATE", "device"], 10)
    device = next((f for f in (terse(line) for line in out.splitlines()) if len(f) >= 3 and f[2] == "connected"
                   and f[1] in ("wifi", "ethernet")), None)
    if device is None:
        return None
    _, out, _ = run(["nmcli", "--terse", "device", "show", device[0]], 10)
    info = {"device": device[0], "type": device[1], "addresses": [], "dns": []}
    for line in out.splitlines():
        key, _, value = line.partition(":")
        if key.startswith("IP4.ADDRESS"):
            info["addresses"].append(value)
        elif key == "IP4.GATEWAY" and value:
            info["gateway"] = value
        elif key.startswith("IP4.DNS"):
            info["dns"].append(value)
        elif key == "GENERAL.CONNECTION":
            info["connection"] = value
        elif key == "GENERAL.HWADDR":
            info["mac"] = value
    if device[1] == "wifi":
        _, out, _ = run(["nmcli", "--terse", "--fields", "IN-USE,SIGNAL,RATE", "device", "wifi", "list", "--rescan", "no"], 10)
        for line in out.splitlines():
            fields = terse(line)
            if len(fields) >= 3 and fields[0].strip() == "*":
                info["signal"], info["rate"] = fields[1], fields[2]
    return info


def reachable(host, port, timeout=3):
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def troubleshoot():
    steps = []

    def step(name, ok, detail, fix=None):
        steps.append({"name": name, "ok": ok, "detail": detail, **({"fix": fix} if fix and not ok else {})})
        return ok

    if not step("Network service", which("nmcli") is not None, "NetworkManager is running" if which("nmcli") else "NetworkManager is not installed"):
        return steps
    _, out, _ = run(["nmcli", "--terse", "radio", "wifi"], 10)
    radio = out.strip() == "enabled"
    step("Wi-Fi radio", radio, "On" if radio else "Wi-Fi is turned off", "Turn Wi-Fi on in Settings › Network")
    info = details()
    if not step("Connection", info is not None, f"Connected by {info['type']} ({info.get('connection', '')})" if info else "Not connected to a network",
                "Choose a network in Settings › Network"):
        return steps
    step("Address", bool(info["addresses"]), ", ".join(info["addresses"]) or "No IP address from the router", "Restart the router, then run Fix")
    gateway = info.get("gateway")
    if gateway:
        code, _, _ = run(["ping", "-c", "1", "-W", "2", gateway], 5)
        step("Router", code == 0, f"{gateway} answers" if code == 0 else f"{gateway} does not answer", "Move closer to the router or restart it")
    try:
        socket.getaddrinfo("debian.org", 443)
        dns = True
    except OSError:
        dns = False
    step("Name lookup (DNS)", dns, "Working" if dns else "Names cannot be looked up", "Restart the router, or set DNS on the router")
    online = reachable("debian.org", 443) if dns else reachable("1.1.1.1", 443)
    step("Internet", online, "Online" if online else "The internet cannot be reached", "Check the router's internet connection")
    if info.get("signal"):
        strong = int(info["signal"] or 0) >= 40
        step("Signal", strong, f"{info['signal']}%", "Weak signal: move the TV or router, or use a cable")
    return steps


def get(_query):
    if which("nmcli") is None:
        return 200, {"ok": True, "available": False, "reason": "NetworkManager is not installed"}
    return 200, {"ok": True, "available": True, "saved": saved_networks(), "details": details()}


def post(payload):
    if which("nmcli") is None:
        return 503, {"ok": False, "error": "NetworkManager is not installed"}
    action = payload.get("action")
    if action == "forget":
        name = payload.get("name")
        if name not in {network["name"] for network in saved_networks()}:
            return 404, {"ok": False, "error": "That network is not saved"}
        code, _, _ = run(["nmcli", "connection", "delete", "id", name], 15)
        return 200, {"ok": code == 0, "saved": saved_networks()}
    if action == "troubleshoot":
        return 200, {"ok": True, "steps": troubleshoot()}
    if action == "fix":
        last = next((network["name"] for network in saved_networks() if network["active"]), None)
        run(["nmcli", "radio", "wifi", "off"], 10)
        time.sleep(1)
        run(["nmcli", "radio", "wifi", "on"], 10)
        time.sleep(3)
        if last:
            run(["nmcli", "connection", "up", "id", last], 45)
        return 200, {"ok": True, "steps": troubleshoot()}
    return 400, {"ok": False, "error": "invalid action"}
