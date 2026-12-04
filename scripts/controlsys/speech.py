"""Screen reader voice (0.8.5): speaks text with espeak-ng, for Accessibility › Screen reader on TVs whose
browser has no speech voices. One sentence at a time: a new one stops the one before.

GET  /sys/speech                                         whether espeak-ng is installed, and its voices
POST /sys/speech {"action": "say", "text": "Settings", "rate": 175, "voice": "en-us"}
                 {"action": "stop"}

The text goes to `espeak-ng --stdin` on standard input, never on the command line.
"""
import re
import subprocess
import threading

from .common import run, which

VOICE = re.compile(r"^[a-z]{2,3}(-[a-z0-9]{1,8}){0,3}$")
_lock = threading.Lock()
_current = {"process": None}
_voices = {"list": None}


def voices():
    if _voices["list"] is None:
        _, out, _ = run(["espeak-ng", "--voices"], 10)
        found = []
        for line in out.splitlines()[1:]:
            fields = line.split()
            if len(fields) >= 4 and VOICE.match(fields[1]):
                found.append({"id": fields[1], "name": fields[3].replace("_", " ")})
        _voices["list"] = found[:200]
    return _voices["list"]


def get(_query):
    if which("espeak-ng") is None:
        return 200, {"ok": True, "available": False, "reason": "The screen reader voice needs espeak-ng."}
    return 200, {"ok": True, "available": True, "voices": voices()}


def stop():
    with _lock:
        process = _current["process"]
        _current["process"] = None
    if process and process.poll() is None:
        process.terminate()


def post(payload):
    action = payload.get("action")
    if action == "stop":
        stop()
        return 200, {"ok": True}
    if action != "say":
        return 400, {"ok": False, "error": "invalid action"}
    text = payload.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > 1000:
        return 400, {"ok": False, "error": "invalid text"}
    program = which("espeak-ng")
    if program is None:
        return 503, {"ok": False, "available": False, "error": "The screen reader voice needs espeak-ng."}
    rate = payload.get("rate", 175)
    rate = int(rate) if isinstance(rate, (int, float)) and 80 <= rate <= 450 else 175
    voice = payload.get("voice") if isinstance(payload.get("voice"), str) and VOICE.match(payload["voice"]) else None
    arguments = [program, "-s", str(rate), *(["-v", voice] if voice else []), "--stdin"]
    stop()
    try:
        process = subprocess.Popen(arguments, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,  # noqa: S603 - fixed program, no shell
                                   stderr=subprocess.DEVNULL, text=True, start_new_session=True, close_fds=True)
        process.stdin.write(" ".join(text.split()))
        process.stdin.close()
    except OSError:
        return 500, {"ok": False, "error": "espeak-ng did not start"}
    with _lock:
        _current["process"] = process
    return 200, {"ok": True}
