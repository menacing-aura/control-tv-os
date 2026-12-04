"""Control OS 0.8.4: Guest Mode sessions, Cloud Sync, Backup & Restore, System updates, Storage Manager."""
import hashlib
import json
import os
import subprocess
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from controlsys_helpers import NODE, ROOT, SysTestCase, run_node  # noqa: E402

from controlsys import backup, guest, storage, sync, updates  # noqa: E402


class Guest(SysTestCase):
    def test_session_flag_switches_browser_profiles_and_cleanup_deletes_them(self):
        self.assertFalse(guest.get({})[1]["active"])
        self.assertEqual(guest.post({"action": "start", "minutes": 7})[0], 400)
        state = guest.post({"action": "start", "minutes": 60})[1]
        self.assertTrue(state["active"])
        self.assertGreater(state["endsAt"], state["startedAt"])
        result = subprocess.run(["bash", "-c", f'source "{ROOT}/scripts/lib/browser.sh"; BROWSER_KIND=chromium; profile_dir store-netflix'],
                                capture_output=True, text=True, env=os.environ)
        self.assertEqual(result.stdout.strip(), str(self.home / "data/control-os/guest-profiles/store-netflix"))
        (self.home / "data/control-os/guest-profiles/store-netflix").mkdir(parents=True)
        self.assertEqual(guest.post({"action": "end"})[1]["cleared"], 1)
        self.assertFalse((self.home / "data/control-os/guest-profiles").exists())
        result = subprocess.run(["bash", "-c", f'source "{ROOT}/scripts/lib/browser.sh"; BROWSER_KIND=chromium; profile_dir store-netflix'],
                                capture_output=True, text=True, env=os.environ)
        self.assertEqual(result.stdout.strip(), str(self.home / "data/control-os/profiles/store-netflix"))

    def test_leftover_session_is_cleaned_at_start_and_expired_one_on_read(self):
        guest.post({"action": "start", "minutes": 0})
        guest.autostart()
        self.assertFalse(guest.get({})[1]["active"])
        guest.flag().write_text(json.dumps({"startedAt": 1, "endsAt": 2}))
        self.assertTrue(guest.get({})[1]["expired"])


class Backup(SysTestCase):
    def test_save_list_export_restore_and_reject(self):
        (self.home / "data/control-os").mkdir(parents=True, exist_ok=True)
        (self.home / "data/control-os/cast.json").write_text('{"name": "Den"}')
        snapshot = {"control-os.settings.v1": '{"volume": 30}', "control-os.people.v1": None}
        self.assertEqual(backup.post({"action": "save", "snapshot": {"evil": "x"}})[0], 400)
        saved = backup.post({"action": "save", "snapshot": snapshot, "label": "Before"})[1]
        backup_id = saved["id"]
        usb = self.home / "usb"
        (usb / "STICK").mkdir(parents=True)
        os.environ.update({"CONTROL_USB_ROOTS": str(usb), "CONTROL_MEDIA_ROOTS": str(usb)})
        exported = backup.post({"action": "export", "id": backup_id, "drive": str(usb / "STICK")})[1]
        self.assertTrue(Path(exported["path"]).is_file())
        (self.home / "data/control-os/cast.json").write_text('{"name": "Changed"}')
        restored = backup.post({"action": "restore", "path": exported["path"]})[1]
        self.assertEqual(restored["snapshot"], snapshot)
        self.assertEqual(json.loads((self.home / "data/control-os/cast.json").read_text()), {"name": "Den"})
        self.assertEqual(backup.post({"action": "restore", "id": "../../etc/passwd"})[0], 404)
        self.assertEqual(backup.post({"action": "restore", "path": "/etc/passwd"})[0], 403)
        self.assertEqual(backup.get({})[1]["usb"][0]["drive"], str(usb / "STICK"))


class Sync(SysTestCase):
    def test_folder_target(self):
        self.assertEqual(sync.post({"action": "pull"})[0], 409)
        share = self.home / "Videos" / "shared"
        share.mkdir(parents=True)
        self.assertEqual(sync.post({"action": "configure", "kind": "folder", "path": "/etc"})[0], 400)
        self.assertTrue(sync.post({"action": "configure", "kind": "folder", "path": str(share)})[1]["ok"])
        self.assertIsNone(sync.post({"action": "pull"})[1]["doc"])
        self.assertTrue(sync.post({"action": "push", "doc": {"entries": {"a": 1}}})[1]["ok"])
        self.assertEqual(sync.post({"action": "pull"})[1]["doc"], {"entries": {"a": 1}})

    def test_webdav_target_with_basic_auth_and_password_kept_private(self):
        store = {}

        class Dav(BaseHTTPRequestHandler):
            def log_message(self, *args):
                return

            def do_GET(self):  # noqa: N802
                if self.headers.get("Authorization") != "Basic dXNlcjpzM2NyZXQ=":
                    self.send_response(401)
                    self.end_headers()
                    return
                body = store.get(self.path)
                self.send_response(200 if body else 404)
                self.end_headers()
                if body:
                    self.wfile.write(body)

            def do_PUT(self):  # noqa: N802
                store[self.path] = self.rfile.read(int(self.headers["Content-Length"]))
                self.send_response(201)
                self.end_headers()

        server = ThreadingHTTPServer(("127.0.0.1", 0), Dav)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{server.server_port}/dav/tv"
            configured = sync.post({"action": "configure", "kind": "webdav", "url": url, "user": "user", "password": "s3cret"})[1]
            self.assertNotIn("password", configured["config"])
            self.assertTrue(configured["config"]["hasPassword"])
            self.assertIn("warning", configured)
            self.assertTrue(sync.post({"action": "push", "doc": {"x": 1}})[1]["ok"])
            self.assertEqual(sync.post({"action": "pull"})[1]["doc"], {"x": 1})
            self.assertIn("/dav/tv/control-room-sync.json", store)
            self.assertNotIn("s3cret", json.dumps(sync.get({})[1]))
            sync.post({"action": "configure", "kind": "webdav", "url": url, "user": "user", "password": "wrong"})
            self.assertIn("refused", sync.post({"action": "pull"})[1]["error"])
        finally:
            server.shutdown()


class Updates(SysTestCase):
    def test_check_download_verify_and_rollback_rules(self):
        deb = b"fake package"
        files = {"/releases": None, "/control-os_9.9.9_all.deb": deb,
                 "/control-os_9.9.9_all.deb.sha256": (hashlib.sha256(deb).hexdigest() + "  control-os_9.9.9_all.deb\n").encode()}

        class Releases(BaseHTTPRequestHandler):
            def log_message(self, *args):
                return

            def do_GET(self):  # noqa: N802
                body = files.get(self.path)
                self.send_response(200 if body else 404)
                self.end_headers()
                self.wfile.write(body or b"")

        server = ThreadingHTTPServer(("127.0.0.1", 0), Releases)
        base = f"http://127.0.0.1:{server.server_port}"
        files["/releases"] = json.dumps([{"name": "9.9.9", "body": "Big update", "assets": [
            {"name": "control-os_9.9.9_all.deb", "browser_download_url": f"{base}/control-os_9.9.9_all.deb"},
            {"name": "control-os_9.9.9_all.deb.sha256", "browser_download_url": f"{base}/control-os_9.9.9_all.deb.sha256"}]}]).encode()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        os.environ.update({"CONTROL_UPDATE_URL": f"{base}/releases", "no_proxy": "127.0.0.1,localhost", "NO_PROXY": "127.0.0.1,localhost"})
        try:
            state = updates.post({"action": "check"})[1]
            self.assertTrue(state["available"])
            self.assertEqual(state["latest"]["notes"], "Big update")
            self.assertEqual(updates.post({"action": "download"})[0], 400)  # http is refused for packages
            state_file = self.home / "data/control-os/updates.json"
            saved = json.loads(state_file.read_text())
            saved["latest"]["deb"] = saved["latest"]["deb"].replace("http://", "https://")
            state_file.write_text(json.dumps(saved))
            self.assertEqual(updates.post({"action": "install", "version": "9.9.9"})[0], 404)  # not downloaded yet
            self.assertEqual(updates.post({"action": "rollback"})[0], 404)
        finally:
            server.shutdown()

    def test_download_is_checked_against_its_checksum(self):
        from unittest import mock
        data = b"package bytes"
        latest = {"version": "9.9.9", "deb": "https://example.invalid/control-os_9.9.9_all.deb", "sha256": "https://example.invalid/sum", "notes": ""}
        (self.home / "data/control-os").mkdir(parents=True, exist_ok=True)
        (self.home / "data/control-os/updates.json").write_text(json.dumps({"latest": latest}))
        good = {latest["deb"]: data, latest["sha256"]: hashlib.sha256(data).hexdigest().encode()}
        with mock.patch.object(updates, "fetch", lambda url, limit: good[url]):
            state = updates.post({"action": "download"})[1]
        self.assertEqual([item["version"] for item in state["saved"]], ["9.9.9"])
        (self.home / "data/control-os/updates/control-os_9.9.9_all.deb").unlink()
        bad = {**good, latest["sha256"]: b"0" * 64}
        with mock.patch.object(updates, "fetch", lambda url, limit: bad[url]):
            result = updates.post({"action": "download"})[1]
        self.assertFalse(result["ok"])
        self.assertEqual(result["saved"], [])
        with mock.patch.object(updates, "can_root", return_value=False):
            (self.home / "data/control-os/updates/control-os_0.0.1_all.deb").write_bytes(b"old")
            self.assertEqual(updates.post({"action": "rollback"})[0], 403)

    def test_helper_refuses_anything_but_a_control_os_package_from_the_updates_folder(self):
        helper = ROOT / "scripts" / "control-update.sh"
        self.assertTrue(os.access(helper, os.X_OK))
        self.assertEqual(subprocess.run([str(helper), "--check"]).returncode, 0)
        self.assertNotEqual(subprocess.run([str(helper), "install"], capture_output=True).returncode, 0)
        sudoers = (ROOT / "packaging/sudoers/control-os").read_text()
        self.assertIn("%control-os ALL=(root) NOPASSWD: /usr/share/control-os/scripts/control-update.sh", sudoers)


class Storage(SysTestCase):
    def test_measures_and_cleans_only_caches(self):
        profile = self.home / "data/control-os/profiles/store-netflix/Default"
        (profile / "Cache").mkdir(parents=True)
        (profile / "Cache" / "blob").write_bytes(b"x" * 1000)
        (profile / "Cookies").write_bytes(b"signin")
        (self.home / "Downloads").mkdir()
        (self.home / "Downloads" / "movie.mkv").write_bytes(b"x" * 500)
        self.program("df", 'printf "Source Type Size Used Avail Target\\n/dev/sda1 ext4 1000 400 600 /\\ntmpfs tmpfs 10 1 9 /run\\n"')
        state = storage.get({})[1]
        self.assertEqual([d["mount"] for d in state["disks"]], ["/"])
        cleanable = {item["id"]: item["bytes"] for item in state["cleanable"]}
        self.assertEqual((cleanable["cache"], cleanable["downloads"]), (1000, 500))
        self.assertEqual(storage.post({"action": "clean", "target": "cache"})[1]["freed"], 1000)
        self.assertTrue((profile / "Cookies").exists())
        self.assertFalse((profile / "Cache").exists())
        self.assertEqual(storage.post({"action": "clean", "target": "/"})[0], 400)


@unittest.skipUnless(NODE, "node is not installed")
class Interface(unittest.TestCase):
    def test_sync_merge_newest_wins_and_pin_stays_local(self):
        result = run_node("""
          import { mergeSync, snapshot, restoreSnapshot } from './ui/core/sync.js';
          const a1 = mergeSync({ 'control-os.settings.v1': 'A' }, null, null, { now: 10, device: 'a' });
          const b1 = mergeSync({ 'control-os.settings.v1': 'B', 'control-os.prefs.v1': 'P' }, null, a1.doc, { now: 5, device: 'b' });
          const a2 = mergeSync({ 'control-os.settings.v1': 'A' }, a1.meta, b1.doc, { now: 20, device: 'a' });
          const pin = mergeSync({ 'control-os.parental.v1': 'PIN' }, null, null, { now: 1, device: 'a' });
          const memory = new Map([['control-os.weather.v1', 'w'], ['control-os.parental.v1', 'p'], ['other', 'x']]);
          const storage = { get length() { return memory.size; }, key: (i) => [...memory.keys()][i], getItem: (k) => memory.get(k) ?? null,
            setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
          const all = snapshot(storage);
          const synced = snapshot(storage, { forSync: true });
          restoreSnapshot({ 'control-os.settings.v1': 'R', 'evil': 'x' }, storage);
          console.log(JSON.stringify({ b1: b1.changes, a2: a2.changes, pin: Object.keys(pin.doc.entries), all, synced, after: [...memory.keys()].sort() }));""")
        self.assertEqual(result["b1"], {"control-os.settings.v1": "A"})
        self.assertEqual(result["a2"], {"control-os.prefs.v1": "P"})
        self.assertEqual(result["pin"], [])
        self.assertEqual(result["all"], {"control-os.parental.v1": "p"})
        self.assertEqual(result["synced"], {})
        self.assertEqual(result["after"], ["control-os.settings.v1", "control-os.weather.v1", "other"])

    def test_wired_and_packaged(self):
        app = (ROOT / "ui/scripts/app.js").read_text()
        for needle in ("features084", "startGuestSession()", "endGuestSession()", "autoSync()", "selectProfile('main', null)"):
            self.assertIn(needle, app)
        build = (ROOT / "packaging/build-deb.sh").read_text()
        self.assertIn("control-update.sh", build)
        self.assertIn('install -m 0440 -- "$here/sudoers/control-os"', build)
        self.assertIn("addgroup --system control-os", (ROOT / "packaging/debian/postinst").read_text())
        self.assertIn("- control-os", (ROOT / "packaging/iso/customize.sh").read_text())


if __name__ == "__main__":
    unittest.main()
