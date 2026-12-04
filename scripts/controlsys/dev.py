"""Developer Mode (0.8.5): session logs, performance stats, and sideloaded local web apps.

GET  /sys/dev                     whether Developer Mode is on, performance stats (CPU, memory, load, temperature,
                                  uptime, the bridge's own memory), the session logs, and the installed dev apps
GET  /sys/dev?log=session.log     the last 400 lines of one of those logs
POST /sys/dev {"action": "enable" | "disable"}
              {"action": "install", "path": "/home/me/Downloads/my-app"}   a folder with index.html, or a .zip of
                                  one, from the media folders, Downloads, or a USB drive (copied, at most 50 MB)
              {"action": "sample"}                 installs a small example app to start from
              {"action": "remove", "id": "my-app"}

Dev apps live in $XDG_DATA_HOME/control-os/devapps/<id>/ and the launch bridge serves them, only while
Developer Mode is on, at http://127.0.0.1:<port>/dev/<id>/ with a sandbox Content-Security-Policy: they run as
an opaque origin, so they cannot call the bridge's /sys services or read Control Room TV OS settings.
"""
import json
import os
import re
import shutil
import time
import zipfile
from pathlib import Path

from .common import clean_text, data_dir, inside_roots, read_json, write_json

ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
LOG = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
MAX_APP = 50 * 1024 * 1024
MAX_FILES = 2000
STATE = "dev.json"
_last_cpu = {"sample": None}
SAMPLE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Hello TV</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 1.5rem; background: #07111c; color: #e8f6ff;
    font: 1.6rem/1.4 system-ui, sans-serif; text-align: center; }
  button { font: inherit; padding: 0.8rem 1.6rem; border-radius: 0.8rem; border: 2px solid #38e1ff55; background: #0d2233; color: inherit; }
  button:focus { outline: 4px solid #38e1ff; outline-offset: 4px; }
  .row { display: flex; gap: 1rem; justify-content: center; }
</style></head>
<body>
  <h1>Hello, TV</h1>
  <p>Edit <code>index.html</code> in this app's folder and reload. Arrows move, OK presses.</p>
  <div class="row"><button autofocus>One</button><button>Two</button><button>Three</button></div>
  <p id="out" role="status">Press a button.</p>
  <script>
    const buttons = [...document.querySelectorAll('button')];
    buttons.forEach((b) => b.addEventListener('click', () => { document.getElementById('out').textContent = `You pressed ${b.textContent}.`; }));
    addEventListener('keydown', (e) => {
      const i = buttons.indexOf(document.activeElement);
      if (e.key === 'ArrowRight') buttons[Math.min(buttons.length - 1, i + 1)].focus();
      if (e.key === 'ArrowLeft') buttons[Math.max(0, i - 1)].focus();
    });
  </script>
</body></html>
"""


def apps_dir():
    return data_dir() / "devapps"


def logs_dir():
    return data_dir() / "logs"


def enabled():
    return bool(read_json(STATE, {}).get("enabled"))


def read_file(path, limit=65536):
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            return handle.read(limit)
    except OSError:
        return ""


def cpu_percent():
    fields = read_file("/proc/stat", 4096).split("\n", 1)[0].split()[1:]
    if not fields:
        return None
    values = [int(value) for value in fields[:8]]
    idle, total = values[3] + values[4], sum(values)
    last, _last_cpu["sample"] = _last_cpu["sample"], (idle, total)
    if last is None or total == last[1]:
        return None
    return round(100 * (1 - (idle - last[0]) / (total - last[1])), 1)


def stats():
    memory = {}
    for line in read_file("/proc/meminfo").splitlines():
        key, _, rest = line.partition(":")
        if key in ("MemTotal", "MemAvailable", "SwapTotal", "SwapFree"):
            memory[key] = int(rest.split()[0]) * 1024
    rss = re.search(r"^VmRSS:\s+(\d+)", read_file("/proc/self/status"), re.MULTILINE)
    temps = []
    for zone in Path("/sys/class/thermal").glob("thermal_zone*/temp"):
        text = read_file(zone, 32).strip()
        if text.lstrip("-").isdigit():
            temps.append(int(text) / 1000)
    load = read_file("/proc/loadavg", 128).split()[:3]
    uptime = read_file("/proc/uptime", 64).split()[:1]
    return {"cpu": cpu_percent(), "cores": os.cpu_count(), "load": [float(x) for x in load] if load else None,
            "memoryTotal": memory.get("MemTotal"), "memoryAvailable": memory.get("MemAvailable"),
            "swapUsed": (memory["SwapTotal"] - memory["SwapFree"]) if "SwapTotal" in memory and "SwapFree" in memory else None,
            "temperature": round(max(temps), 1) if temps else None,
            "uptime": int(float(uptime[0])) if uptime else None,
            "bridgeMemory": int(rss.group(1)) * 1024 if rss else None}


def logs():
    folder = logs_dir()
    if not folder.is_dir():
        return []
    found = [{"name": p.name, "size": p.stat().st_size, "modified": int(p.stat().st_mtime)}
             for p in folder.iterdir() if p.is_file() and LOG.match(p.name)]
    return sorted(found, key=lambda item: -item["modified"])[:30]


def apps():
    folder = apps_dir()
    found = []
    for path in sorted(folder.iterdir()) if folder.is_dir() else []:
        if path.is_dir() and ID.match(path.name) and (path / "index.html").is_file():
            meta = read_json_file(path / "manifest.json")
            found.append({"id": path.name, "name": clean_text(meta.get("name"), 60) or path.name,
                          "description": clean_text(meta.get("description"), 200) or "", "installed": int(path.stat().st_mtime)})
    return found


def read_json_file(path):
    try:
        value = json.loads(read_file(path))
        return value if isinstance(value, dict) else {}
    except ValueError:
        return {}


def get(query):
    name = (query.get("log") or [""])[0]
    if name:
        if not LOG.match(name) or not (logs_dir() / name).is_file():
            return 404, {"ok": False, "error": "No such log"}
        path = logs_dir() / name
        with open(path, "rb") as handle:
            handle.seek(max(0, path.stat().st_size - 256 * 1024))
            lines = handle.read().decode("utf-8", errors="replace").splitlines()[-400:]
        return 200, {"ok": True, "name": name, "lines": lines}
    return 200, {"ok": True, "enabled": enabled(), "stats": stats(), "logs": logs(), "apps": apps()}


def slug(text):
    value = re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")[:40].strip("-")
    return value if ID.match(value or "") else "dev-app"


def free_id(base):
    candidate, counter = base, 2
    while (apps_dir() / candidate).exists():
        candidate = f"{base[:36]}-{counter}"
        counter += 1
    return candidate


def copy_folder(source, target):
    count, total = 0, 0
    for folder, dirs, files in os.walk(source, followlinks=False):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d != "node_modules"]
        for name in files:
            path = Path(folder) / name
            if path.is_symlink():
                continue
            count += 1
            total += path.stat().st_size
            if count > MAX_FILES or total > MAX_APP:
                raise ValueError("too big")
            destination = target / path.relative_to(source)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, destination)


def extract_zip(source, target):
    with zipfile.ZipFile(source) as archive:
        members = [m for m in archive.infolist() if not m.is_dir()]
        if len(members) > MAX_FILES or sum(m.file_size for m in members) > MAX_APP:
            raise ValueError("too big")
        names = [m.filename for m in members]
        # A zip of the folder itself (my-app/index.html): use what is inside that folder.
        prefix = ""
        if "index.html" not in names:
            tops = {name.split("/", 1)[0] for name in names}
            if len(tops) == 1 and f"{next(iter(tops))}/index.html" in names:
                prefix = next(iter(tops)) + "/"
        for member in members:
            name = member.filename[len(prefix):] if member.filename.startswith(prefix) else None
            if not name:
                continue
            destination = (target / name).resolve()
            if target.resolve() not in destination.parents:
                raise ValueError("unsafe path")
            destination.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(member) as reader, open(destination, "wb") as writer:
                shutil.copyfileobj(reader, writer)


def install(source):
    apps_dir().mkdir(parents=True, exist_ok=True)
    staging = apps_dir() / f".incoming-{int(time.time() * 1000)}"
    try:
        staging.mkdir()
        if source.is_dir():
            copy_folder(source, staging)
        else:
            extract_zip(source, staging)
        if not (staging / "index.html").is_file():
            return 400, {"ok": False, "error": "A dev app needs an index.html at the top of its folder"}
        meta = read_json_file(staging / "manifest.json")
        app_id = free_id(slug(meta.get("id") or meta.get("name") or source.stem))
        staging.rename(apps_dir() / app_id)
        return 200, {"ok": True, "id": app_id, "apps": apps()}
    except (ValueError, zipfile.BadZipFile):
        return 400, {"ok": False, "error": "That app is too big (50 MB, 2000 files at most) or not a valid folder or zip"}
    finally:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)


def post(payload):
    action = payload.get("action")
    if action in ("enable", "disable"):
        write_json(STATE, {"enabled": action == "enable"})
        return 200, {"ok": True, "enabled": action == "enable"}
    if not enabled():
        return 403, {"ok": False, "error": "Turn on Developer Mode first"}
    if action == "install":
        source = inside_roots(payload.get("path"))
        if source is None or not (source.is_dir() or (source.is_file() and source.suffix.lower() == ".zip")):
            return 404, {"ok": False, "error": "Choose a folder or .zip from your media folders, Downloads, or a USB drive"}
        return install(source)
    if action == "sample":
        apps_dir().mkdir(parents=True, exist_ok=True)
        target = apps_dir() / free_id("hello-tv")
        target.mkdir()
        (target / "index.html").write_text(SAMPLE, encoding="utf-8")
        (target / "manifest.json").write_text(json.dumps({"name": "Hello TV", "description": "An example dev app."}) + "\n")
        return 200, {"ok": True, "id": target.name, "apps": apps()}
    if action == "remove":
        app_id = payload.get("id")
        if not isinstance(app_id, str) or not ID.match(app_id) or not (apps_dir() / app_id).is_dir():
            return 404, {"ok": False, "error": "No such app"}
        shutil.rmtree(apps_dir() / app_id)
        return 200, {"ok": True, "apps": apps()}
    return 400, {"ok": False, "error": "invalid action"}


def app_file(app_id, relative):
    """The file GET /dev/<id>/<relative> serves, or None: Developer Mode on, inside that app's folder only."""
    if not enabled() or not ID.match(app_id or ""):
        return None
    root = (apps_dir() / app_id).resolve()
    if not root.is_dir():
        return None
    relative = relative or "index.html"
    if "\x00" in relative or any(part.startswith(".") for part in relative.split("/") if part):
        return None
    path = (root / relative).resolve()
    if root not in path.parents:
        return None
    if path.is_dir():
        path = path / "index.html"
    return path if path.is_file() else None
