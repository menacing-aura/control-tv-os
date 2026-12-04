"""Smoke tests for the Control OS 0.7.4 apps and TV features.

The interface is plain ES modules, so each test runs a short Node.js script against ui/ and checks
what it prints. Skipped when Node.js is not installed.
"""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")
NEW_APPS = {
    "store-vimeo": ("https://vimeo.com/watch-home", False, "video"),
    "store-sling": ("https://www.sling.com/", True, "live"),
    "store-philo": ("https://www.philo.com/", True, "live"),
    "store-xumo-play": ("https://play.xumo.com/live-guide", False, "live"),
    "store-nbc-news": ("https://www.nbcnews.com/watch", False, "live"),
    "store-tunein": ("https://tunein.com/", False, "music"),
    "store-ted": ("https://www.ted.com/", False, "learn"),
    "store-khan-academy": ("https://www.khanacademy.org/", False, "learn"),
    "store-curiositystream": ("https://curiositystream.com/", True, "learn"),
}


def run_node(script):
    result = subprocess.run([NODE, "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout.strip().splitlines()[-1])


@unittest.skipUnless(NODE, "Node.js is not installed")
class StoreCatalog074(unittest.TestCase):
    def test_sixty_apps_and_nine_new(self):
        out = run_node("""
          const { storeApps, streamingRows } = await import('./ui/store/catalog.js');
          console.log(JSON.stringify({ ids: storeApps.map((a) => a.id), rows: streamingRows.map((r) => r.id),
            added: storeApps.filter((a) => a.added === '0.7.4').map((a) => [a.id, a.launch.url, a.drm, a.row, a.icon]) }));""")
        self.assertEqual(len(out["ids"]), 60)
        self.assertEqual(len(set(out["ids"])), 60)
        self.assertIn("learn", out["rows"])
        added = {app_id: (url, drm, row) for app_id, url, drm, row, _ in out["added"]}
        self.assertEqual(added, NEW_APPS)
        icons = [entry[4] for entry in out["added"]]
        self.assertEqual(len(set(icons)), 9, "each new app has its own tile drawing")

    def test_drm_flag_matches_bridge_config_and_rows_are_valid(self):
        out = run_node("""
          const { storeApps, streamingRows } = await import('./ui/store/catalog.js');
          const rows = streamingRows.map((r) => r.id);
          console.log(JSON.stringify({ apps: storeApps.filter((a) => a.streaming).map((a) => [a.id, a.drm, rows.includes(a.row)]),
            learn: storeApps.filter((a) => a.row === 'learn').length }));""")
        config = json.loads((ROOT / "configs/apps.json").read_text())["apps"]
        for app_id, drm, row_ok in out["apps"]:
            with self.subTest(app=app_id):
                self.assertTrue(row_ok)
                self.assertEqual(bool(config[app_id].get("drm")), drm)
        self.assertGreaterEqual(out["learn"], 3)

    def test_no_unofficial_sites(self):
        catalog = (ROOT / "ui/store/catalog.js").read_text() + (ROOT / "configs/apps.json").read_text()
        for banned in ("enma.lol", "roku.com", "crackle.com"):
            self.assertNotIn(banned, catalog)


@unittest.skipUnless(NODE, "Node.js is not installed")
class Features074(unittest.TestCase):
    def test_settings_normalize_and_stay_per_profile(self):
        out = run_node("""
          const { createPrefs } = await import('./ui/core/prefs.js');
          const data = new Map();
          const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
          const prefs = createPrefs({ storage });
          prefs.update('main', { extras: { ...prefs.get('main').extras, clock24: true, kbLayout: 'azerty', volumeLimit: '60', colorFilter: 'bogus' } });
          prefs.update('guest', { extras: { ...prefs.get('guest').extras, weather: false } });
          prefs.updateShared({ kidsTime: { ...prefs.shared().kidsTime, limit: 60 } });
          const again = createPrefs({ storage });
          console.log(JSON.stringify({ main: again.get('main').extras, kids: again.get('kids').extras, guest: again.get('guest').extras,
            kidsTime: again.shared().kidsTime }));""")
        self.assertTrue(out["main"]["clock24"])
        self.assertEqual(out["main"]["kbLayout"], "azerty")
        self.assertEqual(out["main"]["volumeLimit"], "60")
        self.assertEqual(out["main"]["colorFilter"], "none")
        self.assertFalse(out["kids"]["clock24"])
        self.assertTrue(out["guest"]["weather"], "Guest settings reset with the session")
        self.assertEqual(out["kidsTime"]["limit"], 60)

    def test_helpers(self):
        out = run_node("""
          const x = await import('./ui/core/extras.js');
          const today = x.dayKey(new Date(2026, 11, 4));
          console.log(JSON.stringify({
            azerty: x.layoutKeyboardRows(['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM', '.:/'], 'azerty'),
            abc: x.layoutKeyboardRows(['QWERTYUIOP'], 'abc'),
            cap: [x.capVolume(90, '60'), x.capVolume(30, '60'), x.capVolume(90, '100')],
            clock24: x.clockFormatter(true).format(new Date(2026, 0, 1, 15, 5)),
            clock12: x.clockFormatter(false).format(new Date(2026, 0, 1, 15, 5)),
            url: x.weatherUrl('london', 'c'),
            weather: x.parseWeather({ current: { temperature_2m: 7.6, weather_code: 61 }, daily: { temperature_2m_max: [9], temperature_2m_min: [4] } }, 'london', 'c'),
            bad: x.parseWeather({}, 'london', 'c'),
            most: x.mostUsedIds({ a: 3, b: 9, c: 1, d: 5 }, ['d'], 2),
            idle: [x.idleState(30_000, { idleDim: '1' }), x.idleState(61_000, { idleDim: '1' }),
              x.idleState(3_600_000 - 30_000, { autoStandby: '1' }), x.idleState(3_600_000, { autoStandby: '1', idleDim: '5' })],
            kids: [x.kidsMinutesLeft(x.normalizeKidsTime({ limit: 30, day: today, used: 20, bonus: 30 }, today)),
              x.normalizeKidsTime({ limit: 30, day: '2026-01-01', used: 25 }, today).used,
              x.kidsMinutesLeft(x.normalizeKidsTime({ limit: 0 }, today))],
            spoken: [x.describeControl({ label: 'Bold focus ring', pressed: 'true' }), x.describeControl({ text: '  Play \\n ' })],
            matrix: [x.colorMatrix('deutan').length, x.colorMatrix('none')],
            night: x.nightLightLevels,
          }));""")
        self.assertEqual(out["azerty"][1:4], ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"])
        self.assertEqual(out["azerty"][4], ".:/")
        self.assertEqual(out["abc"], ["ABCDEFGHIJ"])
        self.assertEqual(out["cap"], [60, 30, 90])
        self.assertIn("15", out["clock24"])
        self.assertNotIn("15", out["clock12"])
        self.assertIn("api.open-meteo.com", out["url"])
        self.assertIn("temperature_unit=celsius", out["url"])
        self.assertEqual(out["weather"]["temp"], "8°C")
        self.assertEqual(out["weather"]["label"], "Rain")
        self.assertIsNone(out["bad"])
        self.assertEqual(out["most"], ["b", "a"])
        self.assertEqual(out["idle"], ["awake", "dim", "warn", "standby"])
        self.assertEqual(out["kids"][0], 40)
        self.assertEqual(out["kids"][1], 0, "a new day starts with no screen time used")
        self.assertIsNone(out["kids"][2])  # Infinity serializes as null: no limit
        self.assertEqual(out["spoken"], ["Bold focus ring, on", "Play"])
        self.assertEqual(out["matrix"], [20, None])
        self.assertEqual(out["night"]["off"], 0)

    def test_every_feature_has_a_settings_control(self):
        out = run_node("""
          const { createPrefs } = await import('./ui/core/prefs.js');
          const { renderSystemPanel } = await import('./ui/components/system-panels.js');
          const prefs = createPrefs({ storage: null });
          const settings = { volume: 50, muted: false, theme: 'control', displayMode: 'standard', animations: 'full', screensaver: '5',
            cursorSpeed: 'normal', cursorHold: '600', cursorEnabled: true, cursorKeyboard: true };
          const state = { profile: 'main', prefs: prefs.get('main'), settings, activity: { pinned: [] }, online: true, sleepLabel: '',
            parental: { hash: 'x', apps: [], store: true, terminal: true }, kidsTime: prefs.shared().kidsTime, kidsVolumeLimit: '100', allApps: [] };
          const html = ['home-screen', 'power-saving', 'accessibility', 'remote', 'display-sound', 'screensaver']
            .map((id) => renderSystemPanel({ type: 'setting', id }, state)).join('') + renderSystemPanel({ type: 'parental', id: 'parental' }, state)
            + renderSystemPanel({ type: 'kids-timeup', id: 'kids' }, state);
          console.log(JSON.stringify({ html }));""")
        html = out["html"]
        for key in ["weather", "weatherCity", "weatherUnit", "clock24", "mostUsed", "networkBadge", "numberKeys", "sounds", "kbLayout",
                    "speak", "colorFilter", "boldFocus", "nightLight", "volumeLimit", "appVolume", "saverStyle", "idleDim", "autoStandby"]:
            with self.subTest(setting=key):
                self.assertIn(f'data-id="extras.{key}', html)
        for action in ["startup-cycle", "kids-limit", "kids-volume", "kids-extend"]:
            with self.subTest(action=action):
                self.assertIn(f'data-action="{action}"', html)

    def test_interface_is_wired(self):
        app = (ROOT / "ui/scripts/app.js").read_text()
        for hook in ["favoriteDigit(event.key)", "restoreAppVolume(id)", "rememberAppVolume(", "speakFocus(target)", "checkIdle",
                     "enterStandby('auto')", "loadWeather(", "openStartupApp()", "checkKidsTime()", "detectWidevine()", "setKeyboardLayout("]:
            with self.subTest(hook=hook):
                self.assertIn(hook, app)
        index = (ROOT / "ui/index.html").read_text()
        self.assertIn("styles/v074.css", index)
        store = (ROOT / "ui/store/store-views.js").read_text()
        self.assertIn("store-new-title", store)
        self.assertIn("['DRM'", store)


if __name__ == "__main__":
    unittest.main()
