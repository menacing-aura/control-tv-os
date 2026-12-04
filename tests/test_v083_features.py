"""Control OS 0.8.3: Sleep timer, Screensaver styles, Ambient Mode, Parental ratings and viewing hours, People."""
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from controlsys_helpers import NODE, ROOT, SysTestCase, run_node  # noqa: E402

from controlsys import display, photos  # noqa: E402


class Photos(SysTestCase):
    def test_lists_pictures_newest_first_and_nothing_else(self):
        pictures = self.home / "Pictures" / "Trip"
        pictures.mkdir(parents=True)
        (pictures / "old.jpg").write_bytes(b"x")
        os.utime(pictures / "old.jpg", (1, 1))
        (pictures / "new.png").write_bytes(b"x")
        (pictures / "notes.txt").write_text("no")
        (self.home / "Downloads").mkdir()
        (self.home / "Downloads" / "meme.jpg").write_bytes(b"x")
        names = [item["name"] for item in photos.get({})[1]["photos"]]
        self.assertEqual(names, ["new.png", "old.jpg"])


class ScreenPower(SysTestCase):
    def test_xset_turns_the_picture_off_and_on(self):
        self.assertEqual(display.post({"action": "off"})[0], 503)
        log = self.home / "xset.log"
        self.program("xset", f'echo "$@" >> {log}')
        os.environ["DISPLAY"] = ":0"
        self.assertTrue(display.post({"action": "off"})[1]["ok"])
        self.assertTrue(display.post({"action": "on"})[1]["ok"])
        self.assertEqual(display.post({"action": "reboot"})[0], 400)
        self.assertEqual(log.read_text().splitlines(), ["dpms force off", "dpms force on", "s reset"])


@unittest.skipUnless(NODE, "node is not installed")
class Interface(unittest.TestCase):
    def test_parental_ratings_and_hours(self):
        result = run_node("""
          import { createParental, withinHours } from './ui/core/parental.js';
          const memory = new Map();
          const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
          const rated = { 'store-netflix': 'T', 'store-pbs-kids': 'E' };
          const parental = createParental({ storage, ratingOf: (id) => rated[id] ?? 'E' });
          const before = parental.blocks('store-netflix');
          parental.setPin('1234');
          const noLimit = parental.blocks('store-netflix');
          parental.setRating('E');
          const limited = [parental.blocks('store-netflix'), parental.blocks('store-pbs-kids')];
          parental.setHours({ on: true, from: '07:00', to: '20:00' });
          const again = createParental({ storage, ratingOf: (id) => rated[id] ?? 'E' });
          const at = (h, m) => new Date(2026, 0, 1, h, m);
          const night = { on: true, from: '22:00', to: '06:00' };
          console.log(JSON.stringify({ before, noLimit, limited, saved: [again.rating(), again.hours()],
            day: [withinHours(again.hours(), at(6, 59)), withinHours(again.hours(), at(7, 0)), withinHours(again.hours(), at(20, 0))],
            night: [withinHours(night, at(23, 0)), withinHours(night, at(5, 59)), withinHours(night, at(12, 0))],
            off: withinHours({ on: false }, at(3, 0)) }));""")
        self.assertFalse(result["before"])
        self.assertFalse(result["noLimit"])
        self.assertEqual(result["limited"], [True, False])
        self.assertEqual(result["saved"], ["E", {"on": True, "from": "07:00", "to": "20:00"}])
        self.assertEqual(result["day"], [False, True, False])
        self.assertEqual(result["night"], [True, True, False])
        self.assertTrue(result["off"])

    def test_people_keep_their_own_data_and_recommendations(self):
        result = run_node("""
          import { createPeople, personalKeys, recommend } from './ui/core/people.js';
          const memory = new Map();
          const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
          storage.setItem('control-os.settings.v1', 'MAIN-SETTINGS');
          storage.setItem('control-os.parental.v1', 'SHARED');
          const people = createPeople({ storage });
          const sam = people.add('Sam');
          const bad = people.add('<b>');
          people.switchTo(sam);
          const samStart = storage.getItem('control-os.settings.v1');
          storage.setItem('control-os.settings.v1', 'SAM-SETTINGS');
          people.switchTo('p1');
          const mainBack = storage.getItem('control-os.settings.v1');
          people.switchTo(sam);
          const samBack = storage.getItem('control-os.settings.v1');
          const removeActive = people.remove(sam);
          const picks = recommend({ usage: { 'store-a': 5 }, installed: ['store-a'], recentMedia: ['m1'],
            mediaItems: [{ id: 'm1', category: 'movies' }, { id: 'm2', category: 'tv' }, { id: 'm3', category: 'movies' }],
            storeApps: [{ id: 'store-a', streaming: true, row: 'anime' }, { id: 'store-b', streaming: true, row: 'anime' }, { id: 'store-c', category: 'gaming' }] });
          console.log(JSON.stringify({ bad, samStart, mainBack, samBack, removeActive, shared: storage.getItem('control-os.parental.v1'),
            names: people.list().map((p) => p.name), keys: personalKeys.length, apps: picks.apps.map((a) => a.id), titles: picks.titles.map((t) => t.id) }));""")
        self.assertIsNone(result["bad"])
        self.assertIsNone(result["samStart"])
        self.assertEqual((result["mainBack"], result["samBack"]), ("MAIN-SETTINGS", "SAM-SETTINGS"))
        self.assertFalse(result["removeActive"])
        self.assertEqual(result["shared"], "SHARED")
        self.assertEqual(result["names"], ["Main", "Sam"])
        self.assertEqual(result["apps"], ["store-b"])
        self.assertEqual(result["titles"], ["m3", "m2"])

    def test_scenes_and_saver_styles(self):
        result = run_node("""
          import { animeScenes, ambientScenes, sceneMarkup } from './ui/core/scenes.js';
          import { saverKinds } from './ui/core/screensaver.js';
          import { normalizeExtras } from './ui/core/extras.js';
          const markup = Object.keys(animeScenes).map(sceneMarkup).join('');
          console.log(JSON.stringify({ anime: Object.keys(animeScenes).length, ambient: Object.keys(ambientScenes), kinds: saverKinds,
            external: /https?:|<img|<image/.test(markup), style: typeof normalizeExtras === 'function' ? normalizeExtras({ saverStyle: 'anime' }).saverStyle : 'anime' }));""")
        self.assertEqual(result["anime"], 3)
        self.assertEqual(result["ambient"], ["aurora", "ocean", "embers"])
        self.assertFalse(result["external"], "scenes must be original drawings, not outside images")
        for kind in ("anime", "ambient", "weather", "my-photos"):
            self.assertIn(kind, result["kinds"])
        self.assertEqual(result["style"], "anime")

    def test_sleep_timer_and_wiring(self):
        panels = (ROOT / "ui/components/system-panels.js").read_text()
        self.assertIn("[15, 30, 60, 120]", panels)
        self.assertIn("'set-sleep', 'extend'", panels)
        app = (ROOT / "ui/scripts/app.js").read_text()
        for needle in ("features083", "withinHours(parental.hours())", "sys('display', { action: 'off' })", "createPeople()", "myPhotos: () => myPhotos"):
            self.assertIn(needle, app)
        self.assertIn("x11-xserver-utils", (ROOT / "packaging/debian/control.in").read_text())


if __name__ == "__main__":
    unittest.main()
