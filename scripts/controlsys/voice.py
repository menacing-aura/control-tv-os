"""Voice Assistant: offline speech to text for the TV's microphone.

POST /sys/voice {"action": "listen", "seconds": 4} records with `arecord` (alsa-utils) and transcribes
on this device with PocketSphinx (`pocketsphinx` 5.x, or the older `pocketsphinx_continuous`). Nothing
leaves the device. The interface parses the words into a command (ui/core/voice-commands.js); typing a
command works everywhere. Without a microphone or PocketSphinx the panel says so.
"""
import json
import os
import tempfile

from .common import run, which


def engine():
    if which("pocketsphinx"):
        return "pocketsphinx"
    if which("pocketsphinx_continuous"):
        return "pocketsphinx_continuous"
    return None


def microphones():
    if which("arecord") is None:
        return []
    _, out, _ = run(["arecord", "-l"], 5)
    return [line.split(":", 1)[1].strip() for line in out.splitlines() if line.startswith("card ")][:8]


def status():
    mics = microphones()
    state = {"ok": True, "engine": engine(), "microphones": mics, "recorder": which("arecord") is not None}
    state["available"] = bool(state["engine"] and mics)
    if not state["recorder"]:
        state["reason"] = "Recording needs alsa-utils (arecord)."
    elif not mics:
        state["reason"] = "No microphone was found. Plug in a USB microphone or a remote with a mic."
    elif not state["engine"]:
        state["reason"] = "Offline speech recognition needs PocketSphinx (the pocketsphinx package)."
    return state


def transcribe(path, kind):
    if kind == "pocketsphinx":
        code, out, _ = run(["pocketsphinx", "single", path], 60)
        words = []
        for line in out.splitlines():
            try:
                words.append(json.loads(line).get("t", ""))
            except ValueError:
                continue
        return code, " ".join(word for word in words if word).strip()
    code, out, _ = run(["pocketsphinx_continuous", "-infile", path, "-logfn", os.devnull], 60)
    return code, " ".join(out.split()).strip()


def get(_query):
    return 200, status()


def post(payload):
    if payload.get("action") != "listen":
        return 400, {"ok": False, "error": "invalid action"}
    seconds = payload.get("seconds", 4)
    if isinstance(seconds, bool) or not isinstance(seconds, int) or not 1 <= seconds <= 8:
        return 400, {"ok": False, "error": "seconds must be 1 to 8"}
    state = status()
    if not state["available"]:
        return 503, {"ok": False, "error": state.get("reason")}
    with tempfile.TemporaryDirectory(prefix="control-voice-") as folder:
        path = os.path.join(folder, "speech.wav")
        code, _, _ = run(["arecord", "-q", "-d", str(seconds), "-f", "S16_LE", "-r", "16000", "-c", "1", path], seconds + 5)
        if code != 0 or not os.path.exists(path):
            return 200, {"ok": False, "error": "The microphone could not be recorded"}
        code, text = transcribe(path, state["engine"])
    if not text:
        return 200, {"ok": False, "error": "Nothing was heard. Try again a little closer."}
    return 200, {"ok": True, "text": text}
