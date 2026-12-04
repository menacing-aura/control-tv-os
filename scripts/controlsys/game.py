"""Game Mode (0.8.5): the lowest-latency picture this TV can give.

GET  /sys/game                    whether Game Mode is on, the screen's output, mode, current and best refresh
                                  rate (xrandr --query), and any compositor that is running
POST /sys/game {"action": "on"}   turns off screen blanking and power saving (xset s off, s noblank, -dpms),
                                  switches the output to the highest refresh rate its current resolution offers
                                  (xrandr --output O --mode M --rate R), and stops a desktop compositor
                                  (picom, compton, xcompmgr) that adds a frame of delay
               {"action": "off"}  puts back the refresh rate, blanking, and the compositor it stopped

Programs: xset and xrandr (x11-xserver-utils), pgrep and pkill (procps). The state is game.json.
"""
import os
import re

from .common import read_json, run, spawn, which, write_json

COMPOSITORS = ("picom", "compton", "xcompmgr")
STATE = "game.json"


def screen():
    """The connected output in use, its mode, current rate, and the rates that mode offers."""
    if which("xrandr") is None or not os.environ.get("DISPLAY"):
        return None
    code, out, _ = run(["xrandr", "--query"], 10)
    if code != 0:
        return None
    output = None
    for line in out.splitlines():
        header = re.match(r"^(\S+) connected (?:primary )?\d+x\d+\+", line)
        if header:
            output = header.group(1)
            continue
        if output and not line.startswith(" "):
            output = None if " connected" not in line else output
            continue
        if output and "*" in line:
            fields = line.split()
            rates = []
            current = None
            for token in fields[1:]:
                number = re.match(r"^(\d+\.\d+)", token)
                if number:
                    rates.append(number.group(1))
                    if "*" in token:
                        current = number.group(1)
            if current:
                best = max(rates, key=float)
                return {"output": output, "mode": fields[0], "rate": current, "rates": rates, "best": best}
    return None


def compositors():
    if which("pgrep") is None:
        return []
    return [name for name in COMPOSITORS if run(["pgrep", "-x", "-u", str(os.getuid()), name], 5)[0] == 0]


def get(_query):
    state = read_json(STATE, {})
    display = which("xset") is not None and bool(os.environ.get("DISPLAY"))
    result = {"ok": True, "on": bool(state.get("on")), "available": display, "screen": screen(), "compositors": compositors(),
              "canRefresh": which("xrandr") is not None}
    if not display:
        result["reason"] = "Game Mode needs xset (x11-xserver-utils) and the Control Room TV OS display."
    return 200, result


def post(payload):
    action = payload.get("action")
    if action not in ("on", "off"):
        return 400, {"ok": False, "error": "invalid action"}
    if which("xset") is None or not os.environ.get("DISPLAY"):
        return 503, {"ok": False, "available": False, "error": "Game Mode needs xset (x11-xserver-utils) and the Control Room TV OS display."}
    state = read_json(STATE, {})
    done = []
    if action == "on":
        for arguments in (["xset", "s", "off"], ["xset", "s", "noblank"], ["xset", "-dpms"]):
            run(arguments, 5)
        done.append("Screen blanking and power saving off")
        current = screen()
        previous = state.get("previous") if state.get("on") else None
        if current and current["best"] != current["rate"]:
            code, _, _ = run(["xrandr", "--output", current["output"], "--mode", current["mode"], "--rate", current["best"]], 15)
            if code == 0:
                previous = previous or {key: current[key] for key in ("output", "mode", "rate")}
                done.append(f"{current['output']} at {float(current['best']):g} Hz")
        elif current:
            done.append(f"{current['output']} already at its best rate, {float(current['rate']):g} Hz")
        stopped = list(state.get("stopped", [])) if state.get("on") else []
        for name in compositors():
            if run(["pkill", "-x", "-u", str(os.getuid()), name], 5)[0] == 0:
                stopped.append(name)
                done.append(f"{name} compositor paused")
        write_json(STATE, {"on": True, "previous": previous, "stopped": sorted(set(stopped))})
        return 200, {"ok": True, "on": True, "done": done}
    run(["xset", "s", "on"], 5)
    run(["xset", "+dpms"], 5)
    done.append("Screen blanking and power saving back on")
    previous = state.get("previous")
    if isinstance(previous, dict) and all(isinstance(previous.get(k), str) for k in ("output", "mode", "rate")):
        if re.match(r"^[\w.-]{1,32}$", previous["output"]) and re.match(r"^[\dxi.]{3,20}$", previous["mode"]) and re.match(r"^\d+\.\d+$", previous["rate"]):
            if run(["xrandr", "--output", previous["output"], "--mode", previous["mode"], "--rate", previous["rate"]], 15)[0] == 0:
                done.append(f"{previous['output']} back to {float(previous['rate']):g} Hz")
    for name in state.get("stopped", []):
        if name in COMPOSITORS:
            spawn([name, "-b"] if name != "xcompmgr" else [name])
            done.append(f"{name} compositor restarted")
    write_json(STATE, {"on": False})
    return 200, {"ok": True, "on": False, "done": done}
