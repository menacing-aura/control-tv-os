"""Control OS 0.8.1: Phone keyboard, Casting, Screen Mirroring, Wi-Fi manager, Bluetooth manager.

Services run against stand-in programs (CONTROL_SYS_PATH) that log their arguments.
"""
import json
import os
import sys
import time
import unittest
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from controlsys_helpers import NODE, OPENER, ROOT, SysTestCase, free_port, run_node  # noqa: E402

from controlsys import bluetooth, cast, network, remote  # noqa: E402
from controlsys import input as keyboard_input  # noqa: E402


class PhoneKeyboard(SysTestCase):
    def test_text_and_edit_keys_travel_through_the_phone_remote(self):
        os.environ.update({"CONTROL_REMOTE_HOST": "127.0.0.1", "CONTROL_REMOTE_PORT": str(free_port())})
        remote.HUB = remote.Hub()
        try:
            code = remote.post({"action": "enable"})[1]["code"]

            def call(path, body, token=None):
                headers = {"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}
                request = urllib.request.Request(f"http://127.0.0.1:{remote.HUB.port}{path}", json.dumps(body).encode(), headers)
                try:
                    return json.loads(OPENER.open(request, timeout=10).read())
                except urllib.error.HTTPError as error:
                    return json.loads(error.read())

            token = call("/api/pair", {"code": code})["token"]
            self.assertTrue(call("/api/send", {"type": "text", "value": "héllo wörld"}, token)["ok"])
            self.assertTrue(call("/api/send", {"type": "key", "value": "backspace"}, token)["ok"])
            self.assertTrue(call("/api/send", {"type": "key", "value": "enter"}, token)["ok"])
            self.assertFalse(call("/api/send", {"type": "text", "value": "bad\nline"}, token)["ok"])
            events = remote.get({"since": ["1"]})[1]["events"]
            self.assertEqual([(e["type"], e["value"]) for e in events], [("text", "héllo wörld"), ("key", "backspace"), ("key", "enter")])
            page = (ROOT / "ui/phone/remote.html").read_text()
            self.assertIn('id="type"', page)
            self.assertIn("send('text', added)", page)
        finally:
            remote.HUB.stop()

    def test_apps_in_front_get_keys_with_xdotool(self):
        log = self.home / "xdotool.log"
        self.assertFalse(keyboard_input.status()["available"])
        self.program("xdotool", f'echo "$@" >> {log}')
        os.environ["DISPLAY"] = ":0"
        self.assertEqual(keyboard_input.post({"action": "type", "text": "cats"})[1], {"ok": True})
        self.assertEqual(keyboard_input.post({"action": "key", "key": "up"})[1], {"ok": True})
        self.assertEqual(keyboard_input.post({"action": "key", "key": "rm"})[0], 400)
        self.assertEqual(keyboard_input.post({"action": "type", "text": "a\x1b"})[0], 400)
        self.assertEqual(log.read_text().splitlines(), ["type --delay 12 -- cats", "key -- Up"])


class Casting(SysTestCase):
    def tearDown(self):
        for service in ("airplay", "dlna"):
            cast.stop(service)
        super().tearDown()

    def test_receivers_start_stop_and_take_settings(self):
        self.assertEqual(cast.post({"action": "start", "service": "airplay"})[0], 503)
        log = self.home / "cast.log"
        for name in ("uxplay", "gmediarender"):
            self.program(name, f'echo "{name} $@" >> {log}; exec sleep 30')
        status, state = cast.post({"action": "settings", "name": "Living room", "resolution": "1280x720", "fps": 60,
                                   "autostart": {"airplay": True, "nope": True}})
        self.assertEqual(state["settings"]["name"], "Living room")
        self.assertEqual(cast.post({"action": "settings", "name": "x" * 41})[0], 400)
        self.assertEqual(cast.post({"action": "start", "service": "evil"})[0], 400)
        self.assertTrue(cast.post({"action": "start", "service": "airplay"})[1]["services"]["airplay"]["running"])
        self.assertTrue(cast.post({"action": "start", "service": "dlna"})[1]["services"]["dlna"]["running"])
        for _ in range(30):
            if log.exists() and len(log.read_text().splitlines()) >= 2:
                break
            time.sleep(0.1)
        lines = sorted(log.read_text().splitlines())
        self.assertTrue(lines[0].startswith("gmediarender -f Living room -u "))
        self.assertEqual(lines[1], "uxplay -n Living room -nh -fs -s 1280x720@60")
        self.assertFalse(cast.post({"action": "stop", "service": "airplay"})[1]["services"]["airplay"]["running"])
        self.assertTrue(cast.settings()["autostart"]["airplay"])
        self.assertIn("Google Cast (Chromecast)", cast.status()["unsupported"])


NMCLI = r'''
echo "$@" >> "$HOME/nmcli.log"
case "$*" in
 *"connection show"*) printf "Home\\:5G:802-11-wireless:wlan0:1733300000\nCafe:802-11-wireless::never\nWired:802-3-ethernet::never\n";;
 *"DEVICE,TYPE,STATE"*) printf "wlan0:wifi:connected\n";;
 *"device show"*) printf "GENERAL.CONNECTION:Home:5G\nIP4.ADDRESS[1]:192.168.1.20/24\nIP4.GATEWAY:192.168.1.1\n";;
 *"IN-USE,SIGNAL,RATE"*) printf "*:72:270 Mbit/s\n";;
 *"radio wifi"*) echo enabled;;
esac'''


class WifiManager(SysTestCase):
    def test_saved_details_forget_and_troubleshoot(self):
        self.program("nmcli", NMCLI)
        self.program("ping", "exit 0")
        status, state = network.get({})
        self.assertEqual([n["name"] for n in state["saved"]], ["Home:5G", "Cafe"])
        self.assertEqual(state["details"]["gateway"], "192.168.1.1")
        self.assertEqual(state["details"]["signal"], "72")
        self.assertEqual(network.post({"action": "forget", "name": "Neighbor"})[0], 404)
        self.assertTrue(network.post({"action": "forget", "name": "Cafe"})[1]["ok"])
        self.assertIn("connection delete id Cafe", (self.home / "nmcli.log").read_text())
        steps = {step["name"]: step for step in network.troubleshoot()}
        for name in ("Network service", "Wi-Fi radio", "Connection", "Address", "Router", "Signal"):
            self.assertTrue(steps[name]["ok"], name)

    def test_without_networkmanager(self):
        self.assertFalse(network.get({})[1]["available"])
        self.assertEqual(network.post({"action": "troubleshoot"})[0], 503)


BLUETOOTHCTL = r'''
echo "$@" >> "$HOME/bt.log"
case "$1" in
 show) printf "Controller 00:11:22:33:44:55 tv\n\tPowered: yes\n";;
 devices) if [ "$2" = Paired ]; then echo "Device AA:BB:CC:DD:EE:01 Pad"; else printf "Device AA:BB:CC:DD:EE:01 Pad\nDevice AA:BB:CC:DD:EE:02 Speaker\n"; fi;;
 info) printf "\tIcon: input-gaming\n\tPaired: yes\n\tConnected: yes\n\tBattery Percentage: 0x50 (80)\n";;
 --timeout) if [ "$2" = 25 ]; then cat >> "$HOME/bt.log"; echo "Pairing successful"; fi;;
esac'''


class Bluetooth(SysTestCase):
    def test_lists_pairs_and_validates(self):
        self.assertFalse(bluetooth.status()["available"])
        self.program("bluetoothctl", BLUETOOTHCTL)
        state = bluetooth.status()
        self.assertTrue(state["powered"])
        self.assertEqual(state["paired"][0]["kind"], "Controller")
        self.assertEqual(state["paired"][0]["battery"], 80)
        self.assertEqual([d["name"] for d in state["nearby"]], ["Speaker"])
        self.assertEqual(bluetooth.post({"action": "pair", "address": "aa:bb; rm"})[0], 400)
        self.assertTrue(bluetooth.post({"action": "pair", "address": "AA:BB:CC:DD:EE:02"})[1]["ok"])
        log = (self.home / "bt.log").read_text()
        self.assertIn("agent NoInputNoOutput", log)
        self.assertIn("pair AA:BB:CC:DD:EE:02", log)
        self.assertIn("trust AA:BB:CC:DD:EE:02", log)
        self.assertTrue(bluetooth.post({"action": "remove", "address": "AA:BB:CC:DD:EE:01"})[1]["ok"])


@unittest.skipUnless(NODE, "node is not installed")
class Interface(unittest.TestCase):
    def test_panels_render_states(self):
        result = run_node("""
          import { features081 } from './ui/components/hub-081.js';
          const out = {};
          for (const feature of features081) {
            const data = {};
            const ctx = { onDevice: false, data, field: () => '' };
            out[feature.id] = feature.render(ctx).includes('Not available here');
          }
          const bt = features081.find((f) => f.id === 'bluetooth');
          out.bt = bt.render({ onDevice: true, field: () => '', data: { state: { available: true, powered: true,
            paired: [{ address: 'AA:BB:CC:DD:EE:01', name: 'Pad', kind: 'Controller', connected: true, battery: 50 }], nearby: [] } } });
          console.log(JSON.stringify(out));""")
        self.assertTrue(all(result[k] for k in ("casting", "mirroring", "wifi-manager", "bluetooth")))
        self.assertIn("50% battery", result["bt"])

    def test_wired_and_packaged(self):
        app = (ROOT / "ui/scripts/app.js").read_text()
        for needle in ("features081", "phoneType(", "sys('input'", "overlays.open('hub', 'bluetooth'"):
            self.assertIn(needle, app)
        control = (ROOT / "packaging/debian/control.in").read_text()
        packages = (ROOT / "packaging/iso/packages.list").read_text().split()
        for package in ("bluez", "uxplay", "gmediarender", "iputils-ping"):
            self.assertIn(package, control)
            self.assertIn(package, packages)


if __name__ == "__main__":
    unittest.main()
