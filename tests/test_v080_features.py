"""Control OS 0.8.0: App Store upgrade, Android apps, Universal Search, Voice Assistant, Phone remote.

System services run in-process against stand-in programs (CONTROL_SYS_PATH); the bridge and the phone
remote's LAN server run on free 127.0.0.1 ports. Interface logic runs in node.
"""
import json
import os
import unittest
import urllib.error
import urllib.request
from unittest import mock

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from controlsys_helpers import NODE, OPENER, ROOT, Bridge, SysTestCase, free_port, run_node

import controlsys  # noqa: E402  (controlsys_helpers put scripts/ on sys.path)
from controlsys import android, remote, search, voice  # noqa: E402


class Routes(SysTestCase):
    def test_unknown_service_is_404_and_bad_body_400(self):
        self.assertEqual(controlsys.handle("GET", "nope", {}, None)[0], 404)
        self.assertEqual(controlsys.handle("POST", "android", {}, [1])[0], 400)
        self.assertEqual(controlsys.handle("POST", "search", {}, {})[0], 405)

    def test_bridge_serves_sys_routes_and_files_with_range(self):
        videos = self.home / "Videos"
        videos.mkdir()
        (videos / "Beach Day.mp4").write_bytes(bytes(range(256)) * 4)
        (self.home / "secret.txt").write_text("no")
        bridge = Bridge({})
        try:
            status, health = bridge.get("/health")
            self.assertIn("search", health["system"])
            status, found = bridge.get("/sys/search?q=beach")
            self.assertEqual([item["name"] for item in found["results"]], ["Beach Day.mp4"])
            self.assertEqual(found["results"][0]["kind"], "video")
            path = found["results"][0]["path"]
            status, body, headers = bridge.request(f"/sys/file?path={urllib.request.quote(path)}", headers={"Range": "bytes=10-19"})
            self.assertEqual(status, 206)
            self.assertEqual(body, bytes(range(10, 20)))
            self.assertEqual(headers["Content-Range"], "bytes 10-19/1024")
            status, _, _ = bridge.request(f"/sys/file?path={urllib.request.quote(str(self.home / 'secret.txt'))}")
            self.assertEqual(status, 404)
            status, _, _ = bridge.request("/sys/file?path=/etc/passwd")
            self.assertEqual(status, 404)
            status, _, _ = bridge.request("/sys/search", headers={"Host": "evil.example"})
            self.assertEqual(status, 403)
        finally:
            bridge.close()


class Android(SysTestCase):
    def test_without_waydroid_it_says_so(self):
        state = android.status()
        self.assertFalse(state["available"])
        self.assertIn("Waydroid", state["reason"])
        self.assertEqual(android.post({"action": "start"})[0], 503)

    def test_parse_and_actions_with_stand_in_waydroid(self):
        log = self.home / "waydroid.log"
        self.program("waydroid", f'echo "$@" >> {log}\n'
                     'case "$1 $2" in\n'
                     '  "status ") printf "Session:\\tRUNNING\\nContainer:\\tRUNNING\\n";;\n'
                     '  "app list") printf "Name: Files\\npackageName: com.android.documentsui\\nName: Bad\\npackageName: ;rm\\n";;\n'
                     'esac')
        (self.home / "Downloads").mkdir()
        apk = self.home / "Downloads" / "game.apk"
        apk.write_bytes(b"PK")
        with mock.patch.object(android, "binder_supported", return_value=True):
            state = android.status()
        self.assertTrue(state["available"] and state["session"])
        self.assertEqual(state["apps"], [{"name": "Files", "package": "com.android.documentsui"}])
        self.assertEqual(state["apks"][0]["path"], str(apk))
        self.assertEqual(android.post({"action": "install", "path": str(apk)})[1]["ok"], True)
        self.assertEqual(android.post({"action": "install", "path": "/etc/passwd"})[0], 403)
        self.assertEqual(android.post({"action": "remove", "package": "bad;rm -rf"})[0], 400)
        self.assertTrue(android.post({"action": "remove", "package": "com.example.app"})[1]["ok"])
        self.assertIn(f"app install {apk}", log.read_text())


class Search(SysTestCase):
    def test_matches_every_word_skips_hidden_and_stays_in_roots(self):
        music = self.home / "Music" / "Road Trip"
        music.mkdir(parents=True)
        (music / "sunny road song.mp3").write_bytes(b"")
        (self.home / "Music" / ".hidden road song.mp3").write_bytes(b"")
        names = [item["name"] for item in search.find("road song")]
        self.assertEqual(names, ["sunny road song.mp3"])
        self.assertEqual(search.find(""), [])


class Voice(SysTestCase):
    def test_unavailable_without_recorder(self):
        self.assertFalse(voice.status()["available"])
        self.assertEqual(voice.post({"action": "listen"})[0], 503)
        self.assertEqual(voice.post({"action": "listen", "seconds": 99})[0], 400)

    def test_records_and_transcribes_offline(self):
        self.program("arecord", 'if [ "$1" = "-l" ]; then echo "card 1: USB [USB Mic], device 0: Mic"; exit 0; fi\n'
                     'for last; do :; done; touch "$last"')
        self.program("pocketsphinx_continuous", 'echo "open youtube"')
        self.assertTrue(voice.status()["available"])
        status, result = voice.post({"action": "listen", "seconds": 2})
        self.assertEqual((status, result), (200, {"ok": True, "text": "open youtube"}))


class PhoneRemote(SysTestCase):
    def setUp(self):
        super().setUp()
        os.environ.update({"CONTROL_REMOTE_HOST": "127.0.0.1", "CONTROL_REMOTE_PORT": str(free_port())})
        remote.HUB = remote.Hub()

    def tearDown(self):
        remote.HUB.stop()
        super().tearDown()

    def call(self, path, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        url = f"http://127.0.0.1:{remote.HUB.port}{path}"
        request = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), headers=headers)
        try:
            with OPENER.open(request, timeout=10) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as error:
            return error.code, error.read()

    def test_off_until_enabled_then_pairs_and_sends_keys(self):
        self.assertFalse(remote.get({})[1]["enabled"])
        status, state = remote.post({"action": "enable"})
        self.assertTrue(state["enabled"])
        code = state["code"]
        self.assertRegex(code, r"^\d{6}$")
        status, page = self.call("/")
        self.assertEqual(status, 200)
        self.assertIn(b"Control", page)
        self.assertEqual(self.call("/api/send", {"type": "key", "value": "up"})[0], 401)
        self.assertEqual(self.call("/api/pair", {"code": "000000" if code != "000000" else "111111"})[0], 403)
        status, body = self.call("/api/pair", {"code": code, "name": "Pixel"})
        token = json.loads(body)["token"]
        self.assertEqual(self.call("/api/send", {"type": "key", "value": "up"}, token)[0], 200)
        self.assertEqual(self.call("/api/send", {"type": "key", "value": "rm -rf"}, token)[0], 400)
        self.assertEqual(self.call("/api/send", {"type": "command", "value": "volume 30"}, token)[0], 200)
        _, events = remote.get({"since": ["0"]})
        self.assertEqual([(e["type"], e["value"]) for e in events["events"]],
                         [("paired", "Pixel"), ("key", "up"), ("command", "volume 30")])
        saved = (self.home / "data" / "control-os" / "remote.json").read_text()
        self.assertNotIn(token, saved)

    def test_five_wrong_codes_lock_pairing_and_change_the_code(self):
        code = remote.post({"action": "enable"})[1]["code"]
        wrong = "123456" if code != "123456" else "654321"
        for _ in range(5):
            self.call("/api/pair", {"code": wrong})
        status, body = self.call("/api/pair", {"code": code})
        self.assertEqual(status, 403)
        self.assertIn("Too many", json.loads(body)["error"])


@unittest.skipUnless(NODE, "node is not installed")
class Interface(unittest.TestCase):
    def test_voice_commands(self):
        result = run_node("""
          import { parseCommand } from './ui/core/voice-commands.js';
          const apps = [{ id: 'store-youtube', name: 'YouTube' }, { id: 'app-settings', name: 'Settings' }];
          const titles = [{ id: 'beyond-the-blue', title: 'Beyond the Blue' }];
          const say = (t) => parseCommand(t, { apps, titles });
          console.log(JSON.stringify(['open YouTube', 'volume 30', 'play my movie', 'set the volume to fifty', 'play beyond the blue',
            'sleep in 2 hours', 'mute', 'search cats', 'go home', 'gibberish words'].map(say)));""")
        self.assertEqual(result[0], {"type": "open", "id": "store-youtube", "name": "YouTube"})
        self.assertEqual(result[1], {"type": "volume", "value": 30})
        self.assertEqual(result[2], {"type": "resume"})
        self.assertEqual(result[3], {"type": "volume", "value": 50})
        self.assertEqual(result[4]["id"], "beyond-the-blue")
        self.assertEqual(result[5], {"type": "sleep", "minutes": 120})
        self.assertEqual(result[6], {"type": "mute", "value": True})
        self.assertEqual(result[7], {"type": "search", "query": "cats"})
        self.assertEqual(result[8], {"type": "home"})
        self.assertEqual(result[9]["type"], "unknown")

    def test_store_ratings_categories_and_updates(self):
        result = run_node("""
          import { getStoreApp, ratingOf, storeApps, storeCategoryPages } from './ui/store/catalog.js';
          import { updatesFor } from './ui/store/store-views.js';
          const counted = storeCategoryPages.reduce((sum, page) => sum + storeApps.filter(page.match).length, 0);
          const state = { installed: ['store-youtube', 'store-pbs-kids'], versions: { 'store-youtube': '0.9' } };
          console.log(JSON.stringify({ counted, total: storeApps.length, kids: ratingOf(getStoreApp('store-pbs-kids')),
            netflix: ratingOf(getStoreApp('store-netflix')), updates: updatesFor(state).map((a) => a.id) }));""")
        self.assertEqual(result["counted"], result["total"])
        self.assertEqual((result["kids"], result["netflix"]), ("E", "T"))
        self.assertEqual(result["updates"], ["store-youtube"])

    def test_wired_into_the_interface_and_packaging(self):
        app = (ROOT / "ui/scripts/app.js").read_text()
        for needle in ("createHub(", "features080", "createRemoteListener(", "searchExtras.update(", "'hub-open'"):
            self.assertIn(needle, app)
        catalog = (ROOT / "ui/scripts/catalog.js").read_text()
        for feature in ("hub:phone-remote", "hub:voice", "hub:android"):
            self.assertIn(feature, catalog)
        control = (ROOT / "packaging/debian/control.in").read_text()
        packages = (ROOT / "packaging/iso/packages.list").read_text().split()
        for package in ("qrencode", "pocketsphinx", "pocketsphinx-en-us"):
            self.assertIn(package, control)
            self.assertIn(package, packages)
        self.assertIn('scripts/controlsys', (ROOT / "packaging/build-deb.sh").read_text())


if __name__ == "__main__":
    unittest.main()
