"""Control OS 0.8.2: HDMI device detection, HDMI-CEC, Picture-in-Picture, Split screen, Quick App Switcher."""
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from controlsys_helpers import NODE, ROOT, SysTestCase, run_node  # noqa: E402

from controlsys import cec, hdmi  # noqa: E402

SCAN = """CEC bus information
===================
device #0: TV
address:       0.0.0.0
active source: no
vendor:        Samsung
osd string:    TV
power status:  on

device #4: Playback 1
address:       2.0.0.0
active source: yes
vendor:        Sony
osd string:    PlayStation 5
power status:  on
"""


def edid(name):
    data = bytearray(128)
    data[0:8] = b"\x00\xff\xff\xff\xff\xff\xff\x00"
    data[8:10] = bytes([0x4C, 0x2D])  # "SAM"
    data[72:75] = b"\x00\x00\x00"
    data[75] = 0xFC
    data[77:90] = (name + "\n").ljust(13).encode()
    return bytes(data)


class Hdmi(SysTestCase):
    def test_reads_connectors_edid_and_modes(self):
        drm = self.home / "drm"
        for name, status in (("card0-HDMI-A-1", "connected"), ("card0-HDMI-A-2", "disconnected"), ("card0-Virtual-1", "connected")):
            (drm / name).mkdir(parents=True)
            (drm / name / "status").write_text(status + "\n")
        (drm / "card0-HDMI-A-1" / "edid").write_bytes(edid("LIVING TV"))
        (drm / "card0-HDMI-A-1" / "modes").write_text("3840x2160\n1920x1080\n1920x1080\n")
        os.environ["CONTROL_DRM_ROOT"] = str(drm)
        self.program("aplay", 'echo "card 0: PCH [HDA Intel PCH], device 3: HDMI 0 [LIVING TV]"; echo "card 1: USB [USB Audio], device 0: USB Audio"')
        status, state = hdmi.get({})
        self.assertEqual(state["connected"], ["HDMI-A-1"])
        shown = state["displays"][0]
        self.assertEqual((shown["name"], shown["maker"], shown["modes"]), ("LIVING TV", "SAM", ["3840x2160", "1920x1080"]))
        self.assertEqual(len(state["displays"]), 2)
        self.assertEqual(len(state["audio"]), 1)


class Cec(SysTestCase):
    def test_unavailable_states(self):
        self.assertIn("cec-utils", cec.status()["reason"])
        self.program("cec-client", 'echo "Found devices: 0"')
        self.assertIn("adapter", cec.status()["reason"])

    def test_scan_power_volume_switch_and_settings(self):
        log = self.home / "cec.log"
        scan = self.home / "scan.txt"
        scan.write_text(SCAN)
        self.program("cec-client", f'if [ "$1" = "-l" ]; then echo "Found devices: 1"; exit 0; fi\n'
                     f'read line; echo "$line" >> {log}; [ "$line" = scan ] && cat {scan}; exit 0')
        state = cec.post({"action": "scan"})[1]
        self.assertEqual([(d["name"], d["address"], d["active"]) for d in state["devices"]],
                         [("TV", "0.0.0.0", False), ("PlayStation 5", "2.0.0.0", True)])
        self.assertTrue(cec.post({"action": "tv-on"})[1]["ok"])
        self.assertTrue(cec.post({"action": "volume", "direction": "up"})[1]["ok"])
        self.assertEqual(cec.post({"action": "volume", "direction": "sideways"})[0], 400)
        self.assertTrue(cec.post({"action": "switch", "address": "2.1.0.0"})[1]["ok"])
        self.assertEqual(cec.post({"action": "switch", "address": "2.0.0; rm"})[0], 400)
        self.assertEqual(cec.post({"action": "switch", "address": "16.0.0.0"})[0], 400)
        self.assertEqual(log.read_text().split("\n")[:4], ["scan", "on 0", "volup", "tx 4F:86:21:00"])
        self.assertTrue(cec.post({"action": "settings", "tvPower": True, "audio": "yes"})[1]["settings"]["tvPower"])
        self.assertEqual(cec.settings(), {"tvPower": True, "audio": False})


@unittest.skipUnless(NODE, "node is not installed")
class Interface(unittest.TestCase):
    def test_pip_corners_keymap_and_voice(self):
        result = run_node("""
          import { corners, nextCorner } from './ui/core/pip.js';
          import { createKeymap } from './ui/core/keymap.js';
          import { parseCommand } from './ui/core/voice-commands.js';
          const map = createKeymap(null);
          const key = (k) => map.actionFor({ key: k }, false);
          console.log(JSON.stringify({ cycle: corners.map(nextCorner), w: key('w'), f5: key('F5'), r: key('r'), f10: key('F10'),
            pip: parseCommand('picture in picture').type, split: parseCommand('split screen').type, recent: parseCommand('show recent apps').type }));""")
        self.assertEqual(result["cycle"], ["bottom-left", "top-left", "top-right", "bottom-right"])
        self.assertEqual((result["w"], result["f5"], result["r"], result["f10"]), ("pip", "pip", "recent", "recent"))
        self.assertEqual((result["pip"], result["split"], result["recent"]), ("pip", "split", "recent"))

    def test_switcher_and_split_render(self):
        result = run_node("""
          import { split, switcher } from './ui/components/hub-082.js';
          const host = { recentApps: () => [{ id: 'app-media', name: 'Media' }], recentTitles: () => [], pip: { current: () => null },
            videos: () => [{ id: 'a', title: 'Coast', source: 'a.webm' }, { id: 'b', title: 'Dunes', source: 'b.webm' }] };
          const data = { ...split.initial() };
          const ctx = { host, data, set: (patch) => Object.assign(data, patch) };
          split.actions.set('a', ctx); split.actions.set('b', ctx);
          console.log(JSON.stringify({ switcher: switcher.render({ host, data: {} }), left: data.left.id, right: data.right.id,
            videos: (split.render(ctx).match(/<video/g) || []).length }));""")
        self.assertIn('data-id="switcher:app:app-media"', result["switcher"])
        self.assertEqual((result["left"], result["right"], result["videos"]), ("a", "b", 2))

    def test_wired_and_packaged(self):
        app = (ROOT / "ui/scripts/app.js").read_text()
        for needle in ("features082", "function togglePip()", "action === 'home' && event.repeat", "case 'recent': openSwitcher()",
                       "cecSettings.tvPower", "createHdmiWatcher("):
            self.assertIn(needle, app)
        self.assertIn("cec-utils", (ROOT / "packaging/debian/control.in").read_text())
        self.assertIn("cec-utils", (ROOT / "packaging/iso/packages.list").read_text().split())


if __name__ == "__main__":
    unittest.main()
