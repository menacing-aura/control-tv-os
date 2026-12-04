"""Control OS 0.7.5: no Chromium pop-ups ("Save password?", Translate, sign-in, "Restore pages?") over the TV.

Checks the managed policy file, that the .deb installs it at /etc/chromium/policies/managed/control-os.json as a
conffile, the kiosk flags, the clean-exit fix, and the Wi-Fi key field. The package test needs dpkg-deb.
"""
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POLICY = ROOT / "configs" / "chromium-policy.json"
INSTALLED = "etc/chromium/policies/managed/control-os.json"
VERSION = (ROOT / "VERSION").read_text().strip()


class Policy(unittest.TestCase):
    def test_policy_turns_off_the_prompts(self):
        policy = json.loads(POLICY.read_text(encoding="utf-8"))
        self.assertIs(policy["PasswordManagerEnabled"], False)
        for key in ("PasswordLeakDetectionEnabled", "AutofillAddressEnabled", "AutofillCreditCardEnabled",
                    "TranslateEnabled", "DefaultBrowserSettingEnabled", "PromotionalTabsEnabled",
                    "MetricsReportingEnabled", "PrivacySandboxPromptEnabled"):
            self.assertIs(policy[key], False, key)
        self.assertIs(policy["SyncDisabled"], True)
        self.assertEqual(policy["BrowserSignin"], 0)

    def test_policy_leaves_media_and_notifications_alone(self):
        policy = json.loads(POLICY.read_text(encoding="utf-8"))
        for key in ("DefaultNotificationsSetting", "ComponentUpdatesEnabled", "AutoplayAllowed",
                    "DefaultSearchProviderEnabled", "SearchSuggestEnabled"):
            self.assertNotIn(key, policy)


@unittest.skipUnless(shutil.which("dpkg-deb"), "dpkg-deb is not installed")
class Package(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        tree = Path(cls.tmp.name) / "src"
        shutil.copytree(ROOT, tree, ignore=shutil.ignore_patterns(".git", "dist", "__pycache__"))
        result = subprocess.run(["bash", str(tree / "packaging" / "build-deb.sh")], capture_output=True, text=True,
                                timeout=300, env={**os.environ, "SOURCE_DATE_EPOCH": "1764806400"})
        if result.returncode:
            raise AssertionError(result.stderr)
        cls.deb = tree / "dist" / f"control-os_{VERSION}_all.deb"
        cls.root = Path(cls.tmp.name) / "root"
        subprocess.run(["dpkg-deb", "-R", str(cls.deb), str(cls.root)], check=True, timeout=120)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_policy_is_installed_with_password_manager_off(self):
        installed = self.root / INSTALLED
        self.assertTrue(installed.is_file())
        self.assertEqual(oct(installed.stat().st_mode & 0o777), "0o644")
        self.assertIs(json.loads(installed.read_text(encoding="utf-8"))["PasswordManagerEnabled"], False)
        self.assertEqual(installed.read_bytes(), POLICY.read_bytes())

    def test_policy_is_a_conffile(self):
        self.assertEqual((self.root / "DEBIAN" / "conffiles").read_text().split(), ["/" + INSTALLED, "/etc/sudoers.d/control-os"])


class KioskFlags(unittest.TestCase):
    def run_script(self, *args, env=None):
        return subprocess.run(["bash", *args], capture_output=True, text=True, timeout=20, cwd=ROOT,
                              env={**os.environ, "CONTROL_LAUNCH_DRY_RUN": "1", "CONTROL_BROWSER": "", **(env or {})})

    def check(self, output):
        self.assertIn("--no-first-run", output)
        self.assertIn("--disable-session-crashed-bubble", output)
        self.assertIn("--hide-crash-restore-bubble", output)
        self.assertIn("--disable-search-engine-choice-screen", output)
        self.assertEqual(output.count("--disable-features="), 1, output)
        self.assertIn("Translate", output.split("--disable-features=", 1)[1].split(" ", 1)[0])

    def test_session_browse_and_launch(self):
        with tempfile.TemporaryDirectory() as data:
            env = {"XDG_DATA_HOME": data, "CONTROL_UI_PORT": "18000"}
            session = self.run_script("scripts/control-os-session.sh", env=env)
            self.assertEqual(session.returncode, 0, session.stderr)
            self.check(session.stdout.splitlines()[-1])
            browse = self.run_script("scripts/control-browse.sh", "https://example.com/", env=env)
            self.assertEqual(browse.returncode, 0, browse.stderr)
            self.check(browse.stdout)
            launch = self.run_script("scripts/control-launch.sh", "store-youtube", env=env)
            self.assertEqual(launch.returncode, 0, launch.stderr)
            self.check(launch.stdout)

    def test_chrome_cursor_feature_joins_the_same_flag(self):
        script = 'source scripts/lib/browser.sh; BROWSER_KIND=chrome; common_flags; ' \
                 'DISABLED_FEATURES+=(DisableLoadExtensionCommandLineSwitch); features_flag'
        result = subprocess.run(["bash", "-c", script], capture_output=True, text=True, cwd=ROOT, timeout=10)
        self.assertEqual(result.stdout.strip(), "--disable-features=Translate,TranslateUI,DisableLoadExtensionCommandLineSwitch")

    def test_clean_exit_clears_restore_pages(self):
        with tempfile.TemporaryDirectory() as profile:
            prefs = Path(profile) / "Default" / "Preferences"
            prefs.parent.mkdir()
            prefs.write_text('{"profile":{"exit_type":"Crashed","exited_cleanly":false,"name":"x"}}')
            subprocess.run(["bash", "-c", 'source scripts/lib/browser.sh; clean_exit "$1"', "_", profile],
                           check=True, cwd=ROOT, timeout=10)
            saved = json.loads(prefs.read_text())["profile"]
            self.assertEqual(saved["exit_type"], "Normal")
            self.assertIs(saved["exited_cleanly"], True)
            self.assertEqual(saved["name"], "x")
            # A missing profile is fine.
            subprocess.run(["bash", "-c", 'source scripts/lib/browser.sh; clean_exit "$1"', "_", profile + "/none"],
                           check=True, cwd=ROOT, timeout=10)


class WifiField(unittest.TestCase):
    def test_wifi_key_field_is_not_a_login_form(self):
        source = (ROOT / "ui" / "components" / "wifi-panel.js").read_text(encoding="utf-8")
        start = source.index('id="wifi-password"')
        tag = source[source.rindex("<input", 0, start):source.index(">", start)]
        self.assertIn('type="text"', tag)
        self.assertIn('autocomplete="off"', tag)
        self.assertIn('name="control-wifi-key"', tag)
        self.assertNotIn('type="password"', source)
        self.assertIn('<form id="wifi-form" class="search-field" autocomplete="off"', source)
        css = (ROOT / "ui" / "styles" / "v074.css").read_text(encoding="utf-8")
        self.assertIn('.wifi-key-field[data-masked="true"] { -webkit-text-security: disc;', css)


class Version(unittest.TestCase):
    def test_version_is_consistent_everywhere(self):
        self.assertRegex(VERSION, r"^0\.[7-9]\.\d+$")
        panels = (ROOT / "ui" / "components" / "v07-panels.js").read_text(encoding="utf-8")
        self.assertIn(f"version: '{VERSION}'", panels)
        self.assertIn("No more browser pop-ups when joining Wi-Fi", panels)
        result = subprocess.run(["bash", "packaging/build-deb.sh", "--check"], cwd=ROOT, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
