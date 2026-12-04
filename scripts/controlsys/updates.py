"""System Update Center: check, download, install, and roll back Control Room TV OS updates.

Updates are the project's release packages (control-os_<version>_all.deb) published as GitHub releases of
CONTROL_UPDATE_REPO (default menacing-aura/control-tv-os), with the release notes as the changelog. A
download is checked against the release's .sha256 file when there is one and kept in
$XDG_DATA_HOME/control-os/updates, so the previous version stays available for rollback. Installing
needs root, so it goes through scripts/control-update.sh with `sudo -n`; the image allows that for the
control-os group (packaging/sudoers/control-os). Debian system updates are counted with apt.

GET  /sys/updates                         installed version, saved packages, settings, last check
POST /sys/updates {"action": "check"} | {"action": "download"} | {"action": "install", "version": "0.8.4"}
                  {"action": "rollback"} | {"action": "settings", "auto": true}
"""
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

from .common import ROOT, data_dir, read_json, run, which, write_json

STATE = "updates.json"
DEB = re.compile(r"^control-os_(\d+\.\d+\.\d+)_all\.deb$")
HELPER = ROOT / "scripts" / "control-update.sh"
OPENER = urllib.request.build_opener()


def installed():
    try:
        return (ROOT / "VERSION").read_text().strip()
    except OSError:
        return "0.0.0"


def key(version):
    return tuple(int(part) for part in version.split("."))


def folder():
    path = data_dir() / "updates"
    path.mkdir(parents=True, exist_ok=True)
    return path


def saved():
    found = []
    for path in folder().glob("control-os_*_all.deb"):
        match = DEB.match(path.name)
        if match:
            found.append({"version": match.group(1), "path": str(path), "size": path.stat().st_size})
    return sorted(found, key=lambda item: key(item["version"]), reverse=True)


def api_url():
    repo = os.environ.get("CONTROL_UPDATE_REPO", "menacing-aura/control-tv-os")
    return os.environ.get("CONTROL_UPDATE_URL") or f"https://api.github.com/repos/{repo}/releases?per_page=10"


def fetch(url, limit):
    request = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "ControlRoomTVOS-Updater"})
    with OPENER.open(request, timeout=30) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("response too large")
    return data


def releases():
    data = json.loads(fetch(api_url(), 2_000_000))
    found = []
    for release in data if isinstance(data, list) else []:
        if release.get("draft"):
            continue
        assets = {asset.get("name"): asset.get("browser_download_url") for asset in release.get("assets", [])}
        deb = next((name for name in assets if name and DEB.match(name)), None)
        if not deb:
            continue
        version = DEB.match(deb).group(1)
        found.append({"version": version, "notes": (release.get("body") or "")[:6000], "name": release.get("name") or version,
                      "published": release.get("published_at", ""), "deb": assets[deb], "sha256": assets.get(f"{deb}.sha256"),
                      "prerelease": bool(release.get("prerelease"))})
    return sorted(found, key=lambda item: key(item["version"]), reverse=True)


def system_updates():
    if which("apt") is None:
        return None
    _, out, _ = run(["apt", "list", "--upgradable"], 30)
    return len([line for line in out.splitlines() if "/" in line and "upgradable" in line])


def status():
    state = read_json(STATE, {})
    current = installed()
    latest = state.get("latest")
    return {"ok": True, "installed": current, "latest": latest, "available": bool(latest and key(latest["version"]) > key(current)),
            "saved": saved(), "checked": state.get("checked", 0), "auto": state.get("auto") is True, "system": state.get("system"),
            "canInstall": HELPER.exists() and which("sudo") is not None, "error": state.get("error")}


def can_root():
    if which("sudo") is None or not HELPER.exists():
        return False
    code, _, _ = run(["sudo", "-n", str(HELPER), "--check"], 10)
    return code == 0


def get(_query):
    return 200, status()


def post(payload):
    action = payload.get("action")
    state = read_json(STATE, {})
    if action == "settings":
        if isinstance(payload.get("auto"), bool):
            state["auto"] = payload["auto"]
            write_json(STATE, state)
        return 200, status()
    if action == "check":
        try:
            found = releases()
            state.update({"checked": int(time.time()), "error": None,
                          "latest": next((item for item in found if not item["prerelease"]), found[0] if found else None)})
        except (urllib.error.URLError, OSError, ValueError) as error:
            state.update({"checked": int(time.time()), "error": f"Could not check for updates ({type(error).__name__})"})
        state["system"] = system_updates()
        write_json(STATE, state)
        return 200, status()
    if action == "download":
        latest = state.get("latest")
        if not latest:
            return 409, {"ok": False, "error": "Check for updates first"}
        if not latest["deb"].startswith("https://"):
            return 400, {"ok": False, "error": "Updates download over https only"}
        try:
            data = fetch(latest["deb"], 200_000_000)
            if latest.get("sha256"):
                expected = fetch(latest["sha256"], 4096).decode().split()[0].lower()
                if hashlib.sha256(data).hexdigest() != expected:
                    return 200, {**status(), "ok": False, "error": "The download did not match its checksum and was thrown away"}
        except (urllib.error.URLError, OSError, ValueError) as error:
            return 200, {**status(), "ok": False, "error": f"Download failed ({type(error).__name__})"}
        target = folder() / f"control-os_{latest['version']}_all.deb"
        target.write_bytes(data)
        return 200, status()
    if action in ("install", "rollback"):
        packages = saved()
        if action == "install":
            choice = next((item for item in packages if item["version"] == payload.get("version")), None)
        else:
            choice = next((item for item in packages if key(item["version"]) < key(installed())), None)
        if choice is None:
            return 404, {"ok": False, "error": "That version is not downloaded" if action == "install" else "No earlier version is saved on this TV"}
        if not can_root():
            return 403, {"ok": False, "error": "Installing needs the TV's update permission (the control-os group). Control Room TV OS images set it up."}
        code, out, err = run(["sudo", "-n", str(HELPER), "install", choice["path"]], 600)
        if code != 0:
            return 200, {**status(), "ok": False, "error": ((err or out).strip().splitlines() or ["Install failed"])[-1]}
        return 200, {**status(), "ok": True, "restart": True, "version": choice["version"]}
    return 400, {"ok": False, "error": "invalid action"}
