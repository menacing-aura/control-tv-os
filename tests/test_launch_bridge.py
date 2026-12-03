#!/usr/bin/env python3
"""Tests for scripts/launch-bridge.py and scripts/control-browse.sh.

    python3 -m unittest discover -s tests -v

Standard library only. Starts the bridge on a free 127.0.0.1 port in dry-run mode (no browser is
started), plus one run with a fake browser to check what a real launch passes to it.
"""

import json
import os
import shlex
import socket
import stat
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BRIDGE = ROOT / "scripts" / "launch-bridge.py"
BROWSE = ROOT / "scripts" / "control-browse.sh"
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class Bridge:
    def __init__(self, env=None):
        self.port = free_port()
        self.process = subprocess.Popen(
            [sys.executable, str(BRIDGE), "--port", str(self.port)],
            env={**os.environ, **(env or {})},
            stderr=subprocess.DEVNULL,
        )
        deadline = time.time() + 5
        while time.time() < deadline:
            try:
                socket.create_connection(("127.0.0.1", self.port), timeout=0.2).close()
                return
            except OSError:
                time.sleep(0.05)
        raise RuntimeError("bridge did not start")

    def request(self, method, path, body=None, headers=None, raw=None):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        merged = {"Content-Type": "application/json", **(headers or {})}
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, method=method, headers=merged)
        try:
            with OPENER.open(request, timeout=5) as response:
                return response.status, json.loads(response.read() or b"{}"), dict(response.headers)
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read() or b"{}"), dict(error.headers)

    def stop(self):
        self.process.terminate()
        self.process.wait(timeout=5)


class DryRunBridge(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bridge = Bridge({"CONTROL_BRIDGE_DRY_RUN": "1", "CONTROL_BROWSER": ""})

    @classmethod
    def tearDownClass(cls):
        cls.bridge.stop()

    def browse(self, url, **kwargs):
        return self.bridge.request("POST", "/browse", {"url": url}, **kwargs)

    def test_health(self):
        status, body, _ = self.bridge.request("GET", "/health")
        self.assertEqual(status, 200)
        self.assertEqual(body["apps"], ["store-netflix", "store-youtube"])
        self.assertTrue(body["canBrowse"])

    def test_launch_still_whitelisted(self):
        status, body, _ = self.bridge.request("POST", "/launch", {"id": "store-youtube"})
        self.assertEqual(status, 200)
        self.assertIn("--app=https://www.youtube.com/tv", body["command"])
        self.assertEqual(self.bridge.request("POST", "/launch", {"id": "store-snake"})[0], 403)
        self.assertEqual(self.bridge.request("POST", "/launch", {"id": "; rm -rf /"})[0], 400)

    def test_browse_allows_http_and_https(self):
        for url, expected in [
            ("https://example.com/", "https://example.com/"),
            ("http://example.com/a?b=c#d", "http://example.com/a?b=c#d"),
            ("HTTPS://Example.com:8443/path", "https://Example.com:8443/path"),
            ("https://en.wikipedia.org/wiki/Television", "https://en.wikipedia.org/wiki/Television"),
        ]:
            with self.subTest(url=url):
                status, body, _ = self.browse(url)
                self.assertEqual(status, 200, body)
                self.assertEqual(body["url"], expected)
                argv = shlex.split(body["command"])
                self.assertIn(f"--app={expected}", argv)
                self.assertIn("--start-fullscreen", argv)
                self.assertIn("profiles/browser", body["command"])
                self.assertNotIn("--kiosk", body["command"])

    def test_browse_rejects_other_schemes_and_tricks(self):
        rejected = [
            "file:///etc/passwd",
            "javascript:alert(1)",
            "JavaScript:alert(1)",
            "chrome://settings",
            "chrome-extension://abc/page.html",
            "data:text/html,<script>alert(1)</script>",
            "about:blank",
            "view-source:https://example.com",
            "ftp://example.com/file",
            "ws://example.com",
            "https://user:secret@example.com/",
            "https://user@example.com/",
            "http:///no-host",
            "https:example.com",
            "example.com",
            "https://exa mple.com/",
            "https://example.com/\n--incognito",
            "https://example.com\\@evil.com/",
            "https://example.com:99999/",
            "--kiosk",
            "",
            "https://example.com/" + "a" * 2100,
        ]
        for url in rejected:
            with self.subTest(url=url[:60]):
                status, body, _ = self.browse(url)
                self.assertEqual(status, 403, body)
                self.assertFalse(body["ok"])

    def test_browse_rejects_bad_bodies(self):
        self.assertEqual(self.bridge.request("POST", "/browse", {"url": 42})[0], 400)
        self.assertEqual(self.bridge.request("POST", "/browse", {"id": "store-youtube"})[0], 400)
        self.assertEqual(self.bridge.request("POST", "/browse", ["https://example.com/"])[0], 400)
        self.assertEqual(self.bridge.request("POST", "/browse", raw=b"not json")[0], 400)
        self.assertEqual(self.bridge.request("POST", "/browse", raw=b"x" * 5000)[0], 400)
        status, _, _ = self.bridge.request("POST", "/browse", {"url": "https://example.com/"}, {"Content-Type": "text/plain"})
        self.assertEqual(status, 415)

    def test_browse_foreign_origin_and_host(self):
        status, _, headers = self.browse("https://example.com/", headers={"Origin": "http://127.0.0.1:8000"})
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "http://127.0.0.1:8000")
        self.assertEqual(self.browse("https://example.com/", headers={"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.browse("https://example.com/", headers={"Origin": "null"})[0], 403)
        self.assertEqual(self.browse("https://example.com/", headers={"Host": "evil.example"})[0], 403)
        status, _, headers = self.bridge.request("OPTIONS", "/browse", headers={
            "Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
        self.assertEqual(status, 403)

    def test_unknown_paths(self):
        self.assertEqual(self.bridge.request("POST", "/browse/../launch", {"url": "https://example.com/"})[0], 404)
        self.assertEqual(self.bridge.request("GET", "/browse")[0], 404)


class RealLaunch(unittest.TestCase):
    """A real (not dry-run) /browse with a fake browser: no shell, one argument, own profile."""

    def test_spawns_browser_with_validated_url(self):
        with tempfile.TemporaryDirectory() as home:
            fake = Path(home) / "fakebrowser"
            record = Path(home) / "args"
            fake.write_text('#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done > "$CONTROL_TEST_RECORD"\n')
            fake.chmod(fake.stat().st_mode | stat.S_IXUSR)
            bridge = Bridge({"CONTROL_BROWSER": str(fake), "HOME": home, "XDG_DATA_HOME": "",
                             "CONTROL_TEST_RECORD": str(record), "CONTROL_BRIDGE_DRY_RUN": "0"})
            try:
                url = "https://example.com/search?q=$(touch%20/tmp/pwned)&x=`id`"
                status, body, _ = bridge.request("POST", "/browse", {"url": url})
                self.assertEqual(status, 200, body)
                deadline = time.time() + 5
                while not record.exists() and time.time() < deadline:
                    time.sleep(0.05)
                args = record.read_text().splitlines()
            finally:
                bridge.stop()
            self.assertIn(f"--app={url}", args)
            self.assertIn("--start-fullscreen", args)
            self.assertIn(f"--user-data-dir={home}/.local/share/control-os/profiles/browser", args)
            self.assertTrue((Path(home) / ".local/share/control-os/profiles/browser").is_dir())
            self.assertFalse(Path("/tmp/pwned").exists())


class BrowseScript(unittest.TestCase):
    def run_script(self, *args, env=None):
        return subprocess.run([str(BROWSE), *args], capture_output=True, text=True, timeout=10,
                              env={**os.environ, "CONTROL_LAUNCH_DRY_RUN": "1", "CONTROL_BROWSER": "", **(env or {})})

    def test_dry_run_app_mode(self):
        result = self.run_script("https://example.com/")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--app=https://example.com/", result.stdout)

    def test_window_mode(self):
        result = self.run_script("https://example.com/", env={"CONTROL_BROWSE_MODE": "window"})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--new-window https://example.com/", result.stdout)
        self.assertNotIn("--app=", result.stdout)

    def test_rejects(self):
        for url in ["file:///etc/passwd", "javascript:alert(1)", "chrome://flags", "--kiosk", "https://a b/"]:
            with self.subTest(url=url):
                self.assertEqual(self.run_script(url).returncode, 3)
        self.assertEqual(self.run_script().returncode, 2)
        self.assertEqual(self.run_script("https://a/", "https://b/").returncode, 2)


if __name__ == "__main__":
    unittest.main()
