"""Shared helpers for the Control OS system services (scripts/controlsys).

Every command is a fixed executable found on a fixed PATH plus separate, validated arguments; no shell
is ever used. Tests point CONTROL_SYS_PATH at a folder of stand-in programs.
"""
import json
import os
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SYSTEM_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games"
SAFE_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._()+,'&-]{0,63}$")
_lock = threading.Lock()


def search_path():
    return os.environ.get("CONTROL_SYS_PATH") or SYSTEM_PATH


def which(name):
    return shutil.which(name, path=search_path())


def run(arguments, timeout=10, stdin=None, env=None):
    """Run a fixed program with separate arguments. Returns (code, stdout, stderr); never raises."""
    program = which(arguments[0])
    if program is None:
        return 127, "", f"{arguments[0]} is not installed"
    try:
        result = subprocess.run(  # noqa: S603 - resolved executable, list arguments, no shell
            [program, *arguments[1:]], capture_output=True, text=True, timeout=timeout, check=False,
            input=stdin, env={**os.environ, "LC_ALL": "C", **(env or {})},
        )
    except subprocess.TimeoutExpired:
        return 124, "", "timed out"
    except OSError as error:
        return 126, "", str(error)
    return result.returncode, result.stdout, result.stderr


def spawn(arguments):
    """Start a fixed program in the background (an app, a renderer). Returns the Popen or None."""
    program = which(arguments[0])
    if program is None:
        return None
    try:
        return subprocess.Popen(  # noqa: S603 - resolved executable, list arguments, no shell
            [program, *arguments[1:]], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, start_new_session=True, close_fds=True,
        )
    except OSError:
        return None


def home():
    return Path(os.environ.get("HOME") or os.path.expanduser("~"))


def data_dir():
    base = os.environ.get("XDG_DATA_HOME") or str(home() / ".local" / "share")
    path = Path(base) / "control-os"
    path.mkdir(parents=True, exist_ok=True)
    return path


def cache_dir():
    base = os.environ.get("XDG_CACHE_HOME") or str(home() / ".cache")
    return Path(base)


def read_json(name, default):
    try:
        with open(data_dir() / name, encoding="utf-8") as handle:
            value = json.load(handle)
        return value if isinstance(value, type(default)) else default
    except (OSError, ValueError):
        return default


def write_json(name, value):
    with _lock:
        path = data_dir() / name
        temporary = path.with_suffix(path.suffix + ".tmp")
        temporary.write_text(json.dumps(value, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        os.chmod(temporary, 0o600)
        os.replace(temporary, path)


def clean_text(value, limit=200):
    """A short single-line string with no control characters, or None."""
    if not isinstance(value, str) or not value or len(value) > limit:
        return None
    if any(ord(c) < 32 or ord(c) == 127 for c in value):
        return None
    return value


def media_roots():
    """Folders that may be browsed, searched, and played: the user's media folders, removable media, and
    network shares Control OS mounted. Nothing outside these is ever listed or read."""
    user = home()
    roots = [user / name for name in ("Videos", "Movies", "Music", "Pictures", "Downloads", "Documents")]
    login = os.environ.get("USER") or user.name
    roots += [Path("/media") / login, Path("/run/media") / login, data_dir() / "shares", Path(f"/run/user/{os.getuid()}/gvfs")]
    extra = os.environ.get("CONTROL_MEDIA_ROOTS")
    if extra:
        roots += [Path(item) for item in extra.split(":") if item]
    seen, result = set(), []
    for root in roots:
        try:
            resolved = root.resolve()
        except OSError:
            continue
        if resolved not in seen and resolved.is_dir():
            seen.add(resolved)
            result.append(resolved)
    return result


def inside_roots(raw):
    """Resolve a path and return it only when it sits inside one of media_roots()."""
    if not isinstance(raw, str) or not raw or len(raw) > 4096 or "\x00" in raw:
        return None
    try:
        path = Path(raw).resolve()
    except (OSError, RuntimeError):
        return None
    for root in media_roots():
        if path == root or root in path.parents:
            return path
    return None


MEDIA_KINDS = {
    "video": {".mp4", ".mkv", ".webm", ".mov", ".m4v", ".avi", ".ogv", ".ts"},
    "audio": {".mp3", ".ogg", ".oga", ".flac", ".wav", ".m4a", ".opus", ".aac"},
    "image": {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".avif"},
    "apk": {".apk"},
}


def kind_of(path):
    suffix = Path(path).suffix.lower()
    for kind, suffixes in MEDIA_KINDS.items():
        if suffix in suffixes:
            return kind
    return "folder" if Path(path).is_dir() else "file"


def now():
    return int(time.time())
