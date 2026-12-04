"""Wi-Fi helpers of the launch bridge (Settings › Network on a Control OS device)."""
import importlib.util
import unittest
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("launch_bridge", Path(__file__).resolve().parent.parent / "scripts" / "launch-bridge.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class WifiHelpers(unittest.TestCase):
    def test_split_terse_honours_escaped_colons(self):
        self.assertEqual(bridge.split_terse(r"*:Cafe\:Guest:78:WPA2"), ["*", "Cafe:Guest", "78", "WPA2"])
        self.assertEqual(bridge.split_terse(r" :back\\slash:40:"), [" ", "back\\slash", "40", ""])

    def test_ssid_and_password_validation(self):
        self.assertTrue(bridge.valid_ssid("Home"))
        self.assertFalse(bridge.valid_ssid(""))
        self.assertFalse(bridge.valid_ssid("x" * 33))
        self.assertFalse(bridge.valid_ssid("bad\nname"))
        self.assertTrue(bridge.valid_password(None))
        self.assertTrue(bridge.valid_password("correct horse"))
        self.assertFalse(bridge.valid_password("short"))
        self.assertFalse(bridge.valid_password("x" * 64))

    def test_connect_passes_arguments_without_a_shell(self):
        calls = []

        def fake(arguments, timeout=45):
            calls.append(arguments)
            return 0, "", ""
        with mock.patch.object(bridge, "nmcli_path", return_value="/usr/bin/nmcli"), \
                mock.patch.object(bridge, "run_nmcli", side_effect=fake):
            status, response = bridge.wifi_action({"action": "connect", "ssid": "Home; rm -rf /", "password": "p@ss word!"})
        self.assertEqual(status, 200)
        self.assertTrue(response["ok"])
        self.assertNotIn("p@ss word!", str(response))
        self.assertIn(["device", "wifi", "connect", "Home; rm -rf /", "password", "p@ss word!"], calls)

    def test_wrong_password_is_reported(self):
        with mock.patch.object(bridge, "nmcli_path", return_value="/usr/bin/nmcli"), \
                mock.patch.object(bridge, "run_nmcli", return_value=(4, "", "Error: Secrets were required, but not provided.")):
            _, response = bridge.wifi_action({"action": "connect", "ssid": "Home", "password": "wrongpass1"})
        self.assertFalse(response["ok"])
        self.assertEqual(response["error"], "The password was not accepted")

    def test_no_networkmanager(self):
        with mock.patch.object(bridge, "nmcli_path", return_value=None):
            self.assertFalse(bridge.wifi_state()["available"])
            self.assertEqual(bridge.wifi_action({"action": "disconnect"})[0], 503)


if __name__ == "__main__":
    unittest.main()
