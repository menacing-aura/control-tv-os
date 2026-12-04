"""Control OS 0.8.5: File Manager, Network shares, Game Mode, Accessibility Center (espeak-ng voice), Developer Mode."""
import io
import json
import os
import stat
import sys
import time
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from controlsys_helpers import NODE, ROOT, Bridge, SysTestCase, run_node  # noqa: E402

from controlsys import backup, dev, files, game, shares, speech  # noqa: E402


class FileManager(SysTestCase):
    def setUp(self):
        super().setUp()
        self.videos = self.home / "Videos"
        (self.videos / "Shows").mkdir(parents=True)
        (self.videos / "film.mkv").write_bytes(b"x" * 10)
        (self.videos / ".hidden").write_text("x")
        (self.home / "Downloads").mkdir()
        self.usb = self.home / "usb"
        (self.usb / "STICK").mkdir(parents=True)
        os.environ.update({"CONTROL_USB_ROOTS": str(self.usb), "CONTROL_MEDIA_ROOTS": str(self.usb)})

    def test_places_list_folders_downloads_and_each_usb_drive(self):
        places = files.get({})[1]["places"]
        kinds = {item["name"]: item["kind"] for item in places}
        self.assertEqual(kinds["Videos"], "folder")
        self.assertEqual(kinds["Downloads"], "downloads")
        self.assertEqual(kinds["STICK"], "usb")
        self.assertNotIn("usb", kinds)

    def test_listing_is_folders_first_hides_dotfiles_and_stays_inside_the_roots(self):
        listing = files.get({"path": [str(self.videos)]})[1]
        self.assertEqual([(e["name"], e["kind"]) for e in listing["entries"]], [("Shows", "folder"), ("film.mkv", "video")])
        self.assertIsNone(listing["parent"])
        self.assertEqual(files.get({"path": [str(self.videos / "Shows")]})[1]["parent"], str(self.videos.resolve()))
        self.assertEqual(files.get({"path": ["/etc"]})[0], 404)
        self.assertEqual(files.get({"path": [str(self.videos / ".." / "..")]})[0], 404)

    def test_mkdir_rename_copy_move_and_trash(self):
        made = files.post({"action": "mkdir", "path": str(self.videos), "name": "New folder"})[1]
        self.assertTrue(Path(made["path"]).is_dir())
        self.assertEqual(files.post({"action": "mkdir", "path": str(self.videos), "name": "../escape"})[0], 400)
        renamed = files.post({"action": "rename", "path": str(self.videos / "film.mkv"), "name": "Film.mkv"})[1]["path"]
        copied = files.post({"action": "copy", "path": renamed, "to": str(self.usb / "STICK")})[1]["path"]
        self.assertTrue(Path(copied).is_file() and Path(renamed).is_file())
        self.assertEqual(files.post({"action": "copy", "path": renamed, "to": str(self.usb / "STICK")})[0], 409)
        moved = files.post({"action": "move", "path": renamed, "to": made["path"]})[1]["path"]
        self.assertFalse(Path(renamed).exists())
        self.assertEqual(files.post({"action": "move", "path": str(self.videos / "Shows"), "to": str(self.videos / "Shows")})[0], 400)
        self.assertEqual(files.post({"action": "copy", "path": moved, "to": "/tmp"})[0], 400)
        self.assertTrue(files.post({"action": "trash", "path": moved})[1]["ok"])
        trash = self.home / ".local/share/Trash"
        self.assertTrue((trash / "files" / "Film.mkv").is_file())
        self.assertIn("Path=", (trash / "info" / "Film.mkv.trashinfo").read_text())

    def test_main_folders_and_drives_cannot_be_changed_and_eject_uses_gio(self):
        self.assertEqual(files.post({"action": "trash", "path": str(self.videos)})[0], 403)
        self.assertEqual(files.post({"action": "rename", "path": str(self.usb / "STICK"), "name": "X"})[0], 403)
        self.assertEqual(files.post({"action": "trash", "path": "/etc/passwd"})[0], 404)
        self.assertEqual(files.post({"action": "eject", "path": str(self.videos / "Shows")})[0], 400)
        self.assertEqual(files.post({"action": "eject", "path": str(self.usb / "STICK")})[0], 503)
        log = self.home / "gio.log"
        self.program("gio", f'echo "$@" >> {log}')
        self.assertTrue(files.post({"action": "eject", "path": str(self.usb / "STICK")})[1]["ok"])
        self.assertEqual(log.read_text().split(), ["mount", "-e", str((self.usb / "STICK").resolve())])

    def test_gvfs_share_folders_get_readable_names(self):
        self.assertEqual(files.share_name(Path("/run/user/1000/gvfs/smb-share:server=nas.local,share=media")), "media on nas.local")
        self.assertEqual(files.share_name(Path("/run/user/1000/gvfs/nfs:host=nas,prefix=%2Fexport")), "/export on nas")


class Shares(SysTestCase):
    def test_addresses_are_checked(self):
        self.assertEqual(shares.share_url("smb://nas.local/Media/Films"), "smb://nas.local/Media/Films")
        self.assertEqual(shares.share_url("\\\\nas\\media"), "smb://nas/media")
        self.assertEqual(shares.share_url("nfs://10.0.0.2/export/tv"), "nfs://10.0.0.2/export/tv")
        for bad in ("http://nas/x", "smb://user:pw@nas/x", "smb://nas/a;rm", "nfs://nas", "smb://-oops/x", "smb://nas/x?y=1", "", None, "smb://nas/\n"):
            self.assertIsNone(shares.share_url(bad), bad)

    def test_unavailable_without_gio(self):
        state = shares.get({})[1]
        self.assertFalse(state["available"])
        self.assertIn("gvfs", state["reason"])
        self.assertEqual(shares.post({"action": "mount", "url": "smb://nas/media"})[0], 503)

    def test_discover_mount_save_and_password_stays_private(self):
        log = self.home / "gio.log"
        stdin = self.home / "stdin.log"
        self.program("avahi-browse", 'if [ "$2" = "_smb._tcp" ]; then printf "%s\\\\n" "=;eth0;IPv4;Living\\032Room\\032NAS;_smb._tcp;local;nas.local;192.168.1.5;445;"; '
                     'echo "+;eth0;IPv4;ignored"; else echo "=;eth0;IPv4;NFS;_nfs._tcp;local;nas.local;192.168.1.5;2049;\\"path=/export\\""; fi')
        self.program("gio", f'echo "$@" >> {log}\n'
                     'case "$1 $2" in\n'
                     '  "mount -l") echo "Mount(0): media on nas.local -> smb://nas.local/media/";;\n'
                     '  "info smb://nas.local/media"|"info smb://nas.local/media/") echo "local path: /run/user/1/gvfs/smb-share:server=nas.local,share=media";;\n'
                     f'  "mount smb://nas.local/media") cat >> {stdin}; exit 0;;\n'
                     '  "mount -a") exit 0;;\n'
                     '  "list smb://nas.local/") printf "media\\nphotos\\nIPC$\\n";;\n'
                     'esac')
        state = shares.get({})[1]
        self.assertEqual(state["discovered"], [
            {"name": "Living Room NAS", "host": "nas.local", "kind": "smb", "url": "smb://nas.local/"},
            {"name": "NFS", "host": "nas.local", "kind": "nfs", "url": "nfs://nas.local/export"}])
        self.assertEqual(state["mounted"][0]["path"], "/run/user/1/gvfs/smb-share:server=nas.local,share=media")
        listed = shares.post({"action": "browse", "url": "smb://nas.local/"})[1]
        self.assertEqual([s["url"] for s in listed["shares"]], ["smb://nas.local/media", "smb://nas.local/photos"])
        result = shares.post({"action": "mount", "url": "smb://nas.local/media", "user": "tv", "password": "hunter22", "save": True})[1]
        self.assertTrue(result["ok"])
        self.assertEqual(stdin.read_text(), "tv\nWORKGROUP\nhunter22\n")
        self.assertNotIn("hunter22", log.read_text())
        listing = json.dumps(shares.get({})[1])
        self.assertNotIn("hunter22", listing)
        self.assertTrue(shares.get({})[1]["saved"][0]["hasPassword"])
        secrets = self.home / "data/control-os/share-secrets.json"
        self.assertEqual(stat.S_IMODE(secrets.stat().st_mode), 0o600)
        self.assertNotIn("share-secrets.json", backup.DEVICE_FILES)
        self.assertNotIn("hunter22", (self.home / "data/control-os/shares.json").read_text())
        # Reconnecting later uses the remembered password.
        stdin.write_text("")
        shares.post({"action": "mount", "url": "smb://nas.local/media", "user": "tv"})
        self.assertEqual(stdin.read_text(), "tv\nWORKGROUP\nhunter22\n")
        shares.post({"action": "forget", "url": "smb://nas.local/media"})
        self.assertEqual(shares.get({})[1]["saved"], [])
        self.assertNotIn("hunter22", secrets.read_text())

    def test_nfs_exports_use_showmount(self):
        self.program("showmount", 'printf "/export/tv *\\n/srv/media 192.168.1.0/24\\n"')
        listed = shares.post({"action": "browse", "url": "nfs://nas/x"})[1]
        self.assertEqual([s["url"] for s in listed["shares"]], ["nfs://nas/export/tv", "nfs://nas/srv/media"])


XRANDR = """Screen 0: minimum 8 x 8, current 1920 x 1080, maximum 32767 x 32767
DP-1 disconnected (normal left inverted right x axis y axis)
HDMI-1 connected primary 1920x1080+0+0 (normal left inverted right x axis y axis) 527mm x 296mm
   3840x2160     30.00 +  25.00
   1920x1080     60.00*   119.88   50.00
   1280x720      60.00
"""


class GameMode(SysTestCase):
    def test_on_and_off(self):
        self.assertFalse(game.get({})[1]["available"])
        self.assertEqual(game.post({"action": "on"})[0], 503)
        os.environ["DISPLAY"] = ":0"
        log = self.home / "calls.log"
        (self.home / "xrandr.txt").write_text(XRANDR)
        self.program("xset", f'echo "xset $@" >> {log}')
        self.program("xrandr", f'if [ "$1" = "--query" ]; then cat {self.home}/xrandr.txt; else echo "xrandr $@" >> {log}; fi')
        self.program("pgrep", '[ "$4" = "picom" ]')
        self.program("pkill", f'echo "pkill $@" >> {log}')
        state = game.get({})[1]
        self.assertEqual(state["screen"], {"output": "HDMI-1", "mode": "1920x1080", "rate": "60.00", "rates": ["60.00", "119.88", "50.00"], "best": "119.88"})
        self.assertEqual(state["compositors"], ["picom"])
        on = game.post({"action": "on"})[1]
        self.assertTrue(on["on"])
        self.assertIn("HDMI-1 at 119.88 Hz", on["done"])
        self.assertTrue(game.get({})[1]["on"])
        self.program("picom", f'echo "picom $@" >> {log}')
        off = game.post({"action": "off"})[1]
        self.assertFalse(off["on"])
        time.sleep(0.3)
        calls = log.read_text().splitlines()
        self.assertEqual(calls[:5], ["xset s off", "xset s noblank", "xset -dpms", "xrandr --output HDMI-1 --mode 1920x1080 --rate 119.88",
                                     f"pkill -x -u {os.getuid()} picom"])
        self.assertIn("xrandr --output HDMI-1 --mode 1920x1080 --rate 60.00", calls)
        self.assertIn("xset +dpms", calls)
        self.assertIn("picom -b", calls)
        self.assertEqual(game.post({"action": "turbo"})[0], 400)


class Speech(SysTestCase):
    def test_espeak_gets_text_on_stdin(self):
        self.assertFalse(speech.get({})[1]["available"])
        self.assertEqual(speech.post({"action": "say", "text": "Hi"})[0], 503)
        out = self.home / "spoken.txt"
        self.program("espeak-ng", f'if [ "$1" = "--voices" ]; then printf "Pty Language Age/Gender VoiceName File Other\\n 5 en-us M English_(America) gmw/en-US\\n"; '
                     f'else echo "$@" > {out}.args; cat > {out}; fi')
        speech._voices["list"] = None
        self.assertEqual(speech.get({})[1]["voices"], [{"id": "en-us", "name": "English (America)"}])
        self.assertTrue(speech.post({"action": "say", "text": "-rf Settings   menu", "rate": 200, "voice": "en-us"})[1]["ok"])
        for _ in range(50):
            if out.exists() and out.read_text():
                break
            time.sleep(0.05)
        self.assertEqual(out.read_text(), "-rf Settings menu")
        self.assertEqual(Path(f"{out}.args").read_text().split(), ["-s", "200", "-v", "en-us", "--stdin"])
        self.assertEqual(speech.post({"action": "say", "text": "x", "voice": "en; rm"})[1]["ok"], True)
        self.assertEqual(speech.post({"action": "say", "text": ""})[0], 400)
        self.assertTrue(speech.post({"action": "stop"})[1]["ok"])


class Developer(SysTestCase):
    def test_off_by_default_then_sample_install_remove_and_logs(self):
        state = dev.get({})[1]
        self.assertFalse(state["enabled"])
        self.assertIn("memoryTotal", state["stats"])
        self.assertEqual(dev.post({"action": "sample"})[0], 403)
        dev.post({"action": "enable"})
        self.assertEqual(dev.post({"action": "sample"})[1]["id"], "hello-tv")
        source = self.home / "Downloads" / "My Game"
        (source / "js").mkdir(parents=True)
        (source / "index.html").write_text("<h1>game</h1>")
        (source / "js" / "app.js").write_text("1")
        (source / "manifest.json").write_text('{"name": "My Game"}')
        installed = dev.post({"action": "install", "path": str(source)})[1]
        self.assertEqual(installed["id"], "my-game")
        self.assertEqual(dev.post({"action": "install", "path": "/etc"})[0], 404)
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("zipped/index.html", "<p>z</p>")
            archive.writestr("zipped/manifest.json", '{"name": "Zipped"}')
        (self.home / "Downloads" / "zipped.zip").write_bytes(buffer.getvalue())
        self.assertEqual(dev.post({"action": "install", "path": str(self.home / "Downloads" / "zipped.zip")})[1]["id"], "zipped")
        evil = io.BytesIO()
        with zipfile.ZipFile(evil, "w") as archive:
            archive.writestr("index.html", "x")
            archive.writestr("../../escape.txt", "x")
        (self.home / "Downloads" / "evil.zip").write_bytes(evil.getvalue())
        self.assertEqual(dev.post({"action": "install", "path": str(self.home / "Downloads" / "evil.zip")})[0], 400)
        self.assertFalse((self.home / "data/escape.txt").exists())
        self.assertEqual(sorted(app["id"] for app in dev.get({})[1]["apps"]), ["hello-tv", "my-game", "zipped"])
        self.assertEqual(dev.app_file("my-game", "js/app.js").read_text(), "1")
        self.assertEqual(dev.app_file("my-game", "").name, "index.html")
        self.assertIsNone(dev.app_file("my-game", "../hello-tv/index.html"))
        self.assertIsNone(dev.app_file("../x", "index.html"))
        self.assertTrue(dev.post({"action": "remove", "id": "zipped"})[1]["ok"])
        logs = self.home / "data/control-os/logs"
        logs.mkdir(parents=True)
        (logs / "session.log").write_text("\n".join(f"line {i}" for i in range(1000)))
        self.assertEqual(dev.get({})[1]["logs"][0]["name"], "session.log")
        tail = dev.get({"log": ["session.log"]})[1]["lines"]
        self.assertEqual((len(tail), tail[-1]), (400, "line 999"))
        self.assertEqual(dev.get({"log": ["../../etc/passwd"]})[0], 404)
        dev.post({"action": "disable"})
        self.assertIsNone(dev.app_file("my-game", "index.html"))


class BridgeRoutes(SysTestCase):
    def test_dev_apps_are_served_sandboxed_only_in_developer_mode(self):
        dev.post({"action": "enable"})
        dev.post({"action": "sample"})
        bridge = Bridge({})
        try:
            status, body, headers = bridge.request("/dev/hello-tv/")
            self.assertEqual(status, 200)
            self.assertIn(b"Hello, TV", body)
            self.assertIn("sandbox allow-scripts", headers["Content-Security-Policy"])
            self.assertNotIn("allow-same-origin", headers["Content-Security-Policy"])
            self.assertIn(b"Hello, TV", bridge.request("/dev/hello-tv")[1])  # redirected to /dev/hello-tv/
            self.assertEqual(bridge.request("/dev/hello-tv/../../sys/dev")[0], 404)
            self.assertEqual(bridge.request("/dev/hello-tv/", headers={"Origin": "https://evil.example"})[0], 403)
            # The sandboxed app's own requests carry Origin: null, which /sys refuses.
            self.assertEqual(bridge.get("/sys/dev", headers={"Origin": "null"})[0], 403)
            self.assertEqual(bridge.request("/dev/hello-tv/", headers={"Origin": "null"})[2]["Access-Control-Allow-Origin"], "null")
            for name in ("files", "shares", "game", "speech", "dev"):
                self.assertIn(name, bridge.get("/health")[1]["system"])
            dev.post({"action": "disable"})
            self.assertEqual(bridge.request("/dev/hello-tv/")[0], 404)
        finally:
            bridge.close()


@unittest.skipUnless(NODE, "node is not installed")
class Interface(unittest.TestCase):
    def test_voice_commands_and_keymap_shortcuts(self):
        result = run_node("""
          import { parseCommand } from './ui/core/voice-commands.js';
          import { createKeymap } from './ui/core/keymap.js';
          const say = (text) => parseCommand(text, { apps: [], titles: [] });
          const keymap = createKeymap();
          console.log(JSON.stringify({
            files: say('open file manager'), shares: say('open network shares'), gameOn: say('game mode on'), gameOff: say('turn off game mode'),
            fps: say('show fps'), a11y: say('open accessibility center'), dev: say('open developer mode'),
            key: keymap.actionFor({ key: 'g' }, false), f12: keymap.actionFor({ key: 'F12' }, false) }));""")
        self.assertEqual(result["files"], {"type": "panel", "id": "files"})
        self.assertEqual(result["shares"], {"type": "panel", "id": "shares"})
        self.assertEqual(result["gameOn"], {"type": "game", "value": True})
        self.assertEqual(result["gameOff"], {"type": "game", "value": False})
        self.assertEqual(result["fps"], {"type": "overlay"})
        self.assertEqual(result["a11y"], {"type": "panel", "id": "accessibility-center"})
        self.assertEqual(result["dev"], {"type": "panel", "id": "developer"})
        self.assertEqual(result["key"], "overlay")

    def test_gamepad_maps_buttons_and_sticks_to_remote_keys(self):
        result = run_node("""
          import { readPad, padDefaults } from './ui/core/gamepad.js';
          const pad = (buttons, axes = [0, 0]) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i) })), axes });
          console.log(JSON.stringify({
            a: readPad(pad([0])), b: readPad(pad([1])), dpad: readPad(pad([12, 15])), start: readPad(pad([9])), guide: readPad(pad([16])),
            stick: readPad(pad([], [0.9, -0.1])), dead: readPad(pad([], [0.3, 0.2])), swapped: readPad(pad([0]), { ...padDefaults, swapAB: true }),
            lb: readPad(pad([4])), rb: readPad(pad([5])) }));""")
        self.assertEqual(result["a"], ["ok"])
        self.assertEqual(result["b"], ["back"])
        self.assertEqual(result["dpad"], ["up", "right"])
        self.assertEqual(result["start"], ["menu"])
        self.assertEqual(result["guide"], ["home"])
        self.assertEqual(result["stick"], ["right"])
        self.assertEqual(result["dead"], [])
        self.assertEqual(result["swapped"], ["back"])
        self.assertEqual((result["lb"], result["rb"]), (["channelUp"], ["channelDown"]))

    def test_accessibility_center_values_and_caption_css(self):
        result = run_node("""
          import { normalizeA11y, captionCss, srtToVtt } from './ui/core/a11y.js';
          const fixed = normalizeA11y({ textScale: 130, captions: { size: 'huge', color: 'yellow', background: 'none', font: 'evil', edge: 'outline' }, reader: 'espeak', rate: 9999 });
          console.log(JSON.stringify({ fixed, defaults: normalizeA11y(null), css: captionCss(fixed.captions),
            vtt: srtToVtt('1\\r\\n00:00:01,000 --> 00:00:02,500\\r\\nHello\\r\\n\\r\\n2\\n00:00:03,000 --> 00:00:04,000\\n<b>Bye</b>\\n') }));""")
        self.assertEqual(result["fixed"]["textScale"], 130)
        self.assertEqual(result["fixed"]["captions"], {"size": "medium", "color": "yellow", "background": "none", "font": "sans", "edge": "outline"})
        self.assertEqual(result["fixed"]["reader"], "espeak")
        self.assertEqual(result["fixed"]["rate"], 175)
        self.assertEqual(result["defaults"]["textScale"], 100)
        self.assertIn("::cue", result["css"])
        self.assertIn("#ffe14d", result["css"])
        self.assertTrue(result["vtt"].startswith("WEBVTT\n\n"))
        self.assertIn("00:00:01.000 --> 00:00:02.500\nHello", result["vtt"])

    def test_stats_overlay_math(self):
        result = run_node("""
          import { frameStats } from './ui/core/devtools.js';
          console.log(JSON.stringify(frameStats([0, 16.7, 33.4, 50.1, 66.8, 100.2])));""")
        self.assertEqual(result["fps"], 50)
        self.assertAlmostEqual(result["worst"], 33.4, places=1)

    def test_wired_packaged_and_documented(self):
        app = (ROOT / "ui/scripts/app.js").read_text()
        for needle in ("features085", "createGamepad", "createStatsOverlay", "applyA11y", "'overlay'"):
            self.assertIn(needle, app)
        catalog = (ROOT / "ui/scripts/catalog.js").read_text()
        for tile in ("hub:files", "hub:shares", "hub:game", "hub:accessibility-center", "hub:developer"):
            self.assertIn(tile, catalog)
        control = (ROOT / "packaging/debian/control.in").read_text()
        for package in ("gvfs-backends", "gvfs-fuse", "avahi-utils", "nfs-common", "espeak-ng"):
            self.assertIn(package, control)
            self.assertIn(package, (ROOT / "packaging/iso/packages.list").read_text())
        oem = (ROOT / "docs/OEM-INTEGRATION.md").read_text()
        for name in ("`files`", "`shares`", "`game`", "`speech`", "`dev`"):
            self.assertIn(name, oem)
        readme = (ROOT / "README.md").read_text()
        self.assertIn("## New in 0.8.5", readme)
        intro = readme.split("\n\n")[1]
        self.assertNotIn("Linux", intro)


if __name__ == "__main__":
    unittest.main()
