#!/usr/bin/env python3
"""Tests for scripts/launch-bridge.py, control-browse.sh, control-terminal.sh, and control-os-home.sh.

    python3 -m unittest discover -s tests -v

Standard library only. Starts the bridge on a free 127.0.0.1 port in dry-run mode (no browser is
started), plus one run with a fake browser to check what a real launch passes to it. The Home
hotkey tests use stand-in processes with fake browser profiles; no window manager is needed. The
Terminal tests put stand-in terminal emulators on a minimal PATH; no real terminal opens.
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
HOME_SCRIPT = ROOT / "scripts" / "control-os-home.sh"
TERMINAL_SCRIPT = ROOT / "scripts" / "control-terminal.sh"
TERMINAL_MARKER = "control-os-terminal"
# The tools control-terminal.sh needs, linked into a private bin directory so the tests decide
# exactly which terminal emulators exist.
BASE_TOOLS = ["bash", "env", "readlink", "dirname", "basename", "sed", "cut", "id", "getent", "mkdir", "sh", "cat"]
ALL_APPS = ["store-apple-tv", "store-conake", "store-crunchyroll", "store-curiositystream", "store-dailymotion",
            "store-disney-plus", "store-fubo", "store-haystack-news", "store-hulu", "store-iheartradio",
            "store-kanopy", "store-khan-academy", "store-kick", "store-max", "store-nbc-news", "store-netflix",
            "store-pandora", "store-paramount-plus", "store-pbs-kids", "store-peacock", "store-philo", "store-plex",
            "store-pluto-tv", "store-prime-video", "store-retrocrush", "store-sling", "store-soundcloud",
            "store-spotify", "store-ted", "store-tubi", "store-tunein", "store-twitch", "store-vimeo",
            "store-xfinity-stream", "store-xumo-play", "store-youtube", "store-youtube-kids", "store-youtube-music"]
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
        self.assertEqual(body["apps"], ALL_APPS)
        self.assertTrue(body["canBrowse"])
        self.assertIsInstance(body["home"], int)

    def test_new_streaming_apps_launch(self):
        for app_id, url in [("store-twitch", "https://www.twitch.tv/"), ("store-spotify", "https://open.spotify.com/"),
                            ("store-prime-video", "https://www.primevideo.com/"),
                            ("store-disney-plus", "https://www.disneyplus.com/"), ("store-hulu", "https://www.hulu.com/welcome"),
                            ("store-plex", "https://app.plex.tv/desktop/"),
                            ("store-youtube-music", "https://music.youtube.com/"), ("store-kick", "https://kick.com/"),
                            ("store-soundcloud", "https://soundcloud.com/"),
                            ("store-retrocrush", "https://www.retrocrush.tv/"), ("store-pandora", "https://www.pandora.com/"),
                            ("store-iheartradio", "https://www.iheart.com/"), ("store-pbs-kids", "https://pbskids.org/videos"),
                            ("store-youtube-kids", "https://www.youtubekids.com/"), ("store-kanopy", "https://www.kanopy.com/"),
                            ("store-fubo", "https://www.fubo.tv/welcome"), ("store-haystack-news", "https://www.haystack.tv/"),
                            ("store-dailymotion", "https://www.dailymotion.com/"),
                            ("store-vimeo", "https://vimeo.com/watch-home"),
                            ("store-sling", "https://www.sling.com/"),
                            ("store-philo", "https://www.philo.com/"),
                            ("store-xumo-play", "https://play.xumo.com/live-guide"),
                            ("store-nbc-news", "https://www.nbcnews.com/watch"),
                            ("store-tunein", "https://tunein.com/"),
                            ("store-ted", "https://www.ted.com/"),
                            ("store-khan-academy", "https://www.khanacademy.org/"),
                            ("store-curiositystream", "https://curiositystream.com/")]:
            with self.subTest(app=app_id):
                status, body, _ = self.bridge.request("POST", "/launch", {"id": app_id})
                self.assertEqual(status, 200, body)
                self.assertIn(f"--app={url}", shlex.split(body["command"]))
                self.assertIn("--kiosk", body["command"])
                self.assertIn(f"profiles/{app_id}", body["command"])

    def test_conake_launches_with_remote_cursor(self):
        status, body, _ = self.bridge.request("POST", "/launch", {"id": "store-conake"})
        self.assertEqual(status, 200, body)
        args = shlex.split(body["command"])
        self.assertIn("--app=https://conake.com/", args)
        self.assertIn("--kiosk", args)
        extension = [arg for arg in args if arg.startswith("--load-extension=")]
        self.assertEqual(len(extension), 1, args)
        self.assertTrue(extension[0].endswith("/extensions/remote-cursor"), extension)
        # The flag comes before the page address, so Chromium reads it as a switch.
        self.assertLess(args.index(extension[0]), args.index("--app=https://conake.com/"))

    def test_every_launch_and_browse_loads_the_cursor_extension(self):
        for app_id in ("store-youtube", "store-netflix", "store-soundcloud"):
            with self.subTest(app=app_id):
                status, body, _ = self.bridge.request("POST", "/launch", {"id": app_id})
                self.assertEqual(status, 200, body)
                self.assertIn("--load-extension=", body["command"])
        status, body, _ = self.browse("https://conake.com/")
        self.assertEqual(status, 200, body)
        self.assertTrue(any(arg.startswith("--load-extension=") and arg.endswith("/extensions/remote-cursor")
                            for arg in shlex.split(body["command"])))

    def test_home_counts_presses(self):
        status, body, _ = self.bridge.request("GET", "/home")
        self.assertEqual(status, 200)
        before = body["home"]
        status, body, _ = self.bridge.request("POST", "/home", {})
        self.assertEqual((status, body["home"]), (200, before + 1))
        status, body, _ = self.bridge.request("POST", "/home", raw=b"")
        self.assertEqual((status, body["home"]), (200, before + 2))
        self.assertEqual(self.bridge.request("GET", "/home")[1]["home"], before + 2)
        status, body, _ = self.bridge.request("POST", "/launch", {"id": "store-youtube"})
        self.assertEqual(body["home"], before + 2)

    def test_home_is_guarded(self):
        self.assertEqual(self.bridge.request("POST", "/home", {}, {"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.bridge.request("POST", "/home", {}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.bridge.request("GET", "/home", headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(self.bridge.request("GET", "/keymap", headers={"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.bridge.request("GET", "/home/../health")[0], 404)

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


class Keymap(unittest.TestCase):
    """GET /keymap serves the first keymap file that exists and never a path from the request."""

    def keymap(self, env):
        bridge = Bridge({"CONTROL_BRIDGE_DRY_RUN": "1", **env})
        try:
            return bridge.request("GET", "/keymap")
        finally:
            bridge.stop()

    def test_no_keymap(self):
        with tempfile.TemporaryDirectory() as config:
            status, body, _ = self.keymap({"XDG_CONFIG_HOME": config, "CONTROL_KEYMAP": ""})
        self.assertEqual(status, 200)
        if not Path("/etc/control-os/keymap.json").exists() and not (ROOT / "configs" / "keymap.json").exists():
            self.assertEqual((body["keymap"], body["source"]), (None, None))

    def test_user_and_explicit_keymaps(self):
        with tempfile.TemporaryDirectory() as config:
            user = Path(config) / "control-os" / "keymap.json"
            user.parent.mkdir()
            user.write_text(json.dumps({"version": 1, "name": "User remote", "actions": {"home": {"keys": ["F12"]}}}))
            status, body, _ = self.keymap({"XDG_CONFIG_HOME": config, "CONTROL_KEYMAP": ""})
            if not Path("/etc/control-os/keymap.json").exists():
                self.assertEqual(status, 200)
                self.assertEqual(body["keymap"]["name"], "User remote")
                self.assertEqual(body["source"], str(user))
            explicit = Path(config) / "tv.json"
            explicit.write_text(json.dumps({"version": 1, "name": "Explicit"}))
            status, body, _ = self.keymap({"XDG_CONFIG_HOME": config, "CONTROL_KEYMAP": str(explicit)})
            self.assertEqual((status, body["keymap"]["name"], body["source"]), (200, "Explicit", str(explicit)))

    def test_bad_keymaps_are_reported(self):
        with tempfile.TemporaryDirectory() as config:
            for content, error in [("{not json", "not valid JSON"), ("[1, 2]", "not a JSON object"),
                                   ("{}" + " " * 70000, "larger than 64 KB")]:
                with self.subTest(error=error):
                    path = Path(config) / "bad.json"
                    path.write_text(content)
                    status, body, _ = self.keymap({"XDG_CONFIG_HOME": config, "CONTROL_KEYMAP": str(path)})
                    self.assertEqual(status, 200)
                    self.assertFalse(body["ok"])
                    self.assertIsNone(body["keymap"])
                    self.assertIn(error, body["error"])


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
            # The window is recorded for control-os-home: the browser's pid and its profile.
            pid, profile = (Path(home) / ".local/share/control-os/run/browser.pid").read_text().split()
            self.assertTrue(pid.isdigit())
            self.assertEqual(profile, f"{home}/.local/share/control-os/profiles/browser")


def tool_dir(path, terminals=(), links=None):
    """A bin directory with the base tools and stand-in terminals that print their arguments."""
    path.mkdir(parents=True, exist_ok=True)
    for tool in BASE_TOOLS:
        for folder in ("/usr/bin", "/bin"):
            source = Path(folder) / tool
            if source.exists():
                (path / tool).symlink_to(source)
                break
    for name in terminals:
        fake = path / name
        fake.write_text('#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done > "${CONTROL_TEST_RECORD:-/dev/null}"\n'
                        'while [ "$#" -gt 0 ] && [ "$1" != "-e" ] && [ "$1" != "-x" ] && [ "$1" != "--" ]; do shift; done\n'
                        '[ "$#" -gt 0 ] && shift && exec "$@"\nexit 0\n')
        fake.chmod(fake.stat().st_mode | stat.S_IXUSR)
    for name, target in (links or {}).items():
        (path / name).symlink_to(path / target)
    return str(path)


class TerminalBridge(unittest.TestCase):
    """POST /terminal: a fixed action. The request can never choose a command, terminal, or path."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def bridge(self, terminals=(), links=None, env=None, args=()):
        path = tool_dir(self.root / f"bin{len(list(self.root.iterdir()))}", terminals, links)
        bridge = Bridge({"CONTROL_BRIDGE_DRY_RUN": "1", "PATH": path, "CONTROL_TERMINAL": "", **(env or {})})
        if args:  # Restart with extra arguments.
            bridge.stop()
            bridge.port = free_port()
            bridge.process = subprocess.Popen([sys.executable, str(BRIDGE), "--port", str(bridge.port), *args],
                                              env={**os.environ, "CONTROL_BRIDGE_DRY_RUN": "1", "PATH": path,
                                                   "CONTROL_TERMINAL": "", **(env or {})},
                                              stderr=subprocess.DEVNULL)
            deadline = time.time() + 5
            while time.time() < deadline:
                try:
                    socket.create_connection(("127.0.0.1", bridge.port), timeout=0.2).close()
                    break
                except OSError:
                    time.sleep(0.05)
        self.addCleanup(bridge.stop)
        return bridge

    def test_opens_first_terminal_full_screen(self):
        bridge = self.bridge(["xterm", "konsole"])
        status, body, _ = bridge.request("POST", "/terminal", {})
        self.assertEqual(status, 200, body)
        self.assertEqual(body["terminal"], "konsole")
        command = shlex.split(body["command"])
        self.assertIn("--fullscreen", command)
        self.assertEqual(command[-2:], [str(TERMINAL_SCRIPT), "--shell"])
        self.assertIsInstance(body["home"], int)
        self.assertTrue(bridge.request("GET", "/health")[1]["canTerminal"])

    def test_detection_order(self):
        cases = [
            (["xterm", "konsole", "xfce4-terminal", "gnome-terminal"], None, "gnome-terminal", "--full-screen"),
            (["xterm", "konsole", "xfce4-terminal"], None, "xfce4-terminal", "--fullscreen"),
            (["xterm"], None, "xterm", "-fullscreen"),
            # x-terminal-emulator comes first and is resolved to the terminal it points at.
            (["xterm", "konsole"], {"x-terminal-emulator": "xterm"}, "x-terminal-emulator", "-fullscreen"),
        ]
        for terminals, links, name, flag in cases:
            with self.subTest(terminals=terminals, links=links):
                bridge = self.bridge(terminals, links)
                status, body, _ = bridge.request("POST", "/terminal", {})
                self.assertEqual(status, 200, body)
                self.assertEqual(body["terminal"], name)
                self.assertIn(flag, shlex.split(body["command"]))

    def test_no_terminal_installed(self):
        bridge = self.bridge([])
        status, body, _ = bridge.request("POST", "/terminal", {})
        self.assertEqual(status, 503)
        self.assertFalse(body["ok"])
        self.assertFalse(bridge.request("GET", "/health")[1]["canTerminal"])

    def test_request_cannot_choose_anything(self):
        bridge = self.bridge(["xterm"])
        expected = bridge.request("POST", "/terminal", {})[1]["command"]
        canary = self.root / "pwned"
        payloads = [
            {"command": f"touch {canary}"},
            {"terminal": "sh", "args": ["-c", f"touch {canary}"], "id": "../../bin/sh"},
            {"shell": f"/bin/sh -c 'touch {canary}'", "cwd": "/", "env": {"SHELL": "/bin/sh"}},
            [f"$(touch {canary})"],
            f"`touch {canary}`",
        ]
        for payload in payloads:
            with self.subTest(payload=payload):
                status, body, _ = bridge.request("POST", "/terminal", payload)
                self.assertEqual(status, 200, body)
                self.assertEqual(body["command"], expected)
                self.assertNotIn("touch", body["command"])
        status, body, _ = bridge.request("POST", "/terminal", raw=b"{not json; rm -rf /}")
        self.assertEqual((status, body["command"]), (200, expected))
        self.assertFalse(canary.exists())

    def test_guarded_like_other_requests(self):
        bridge = self.bridge(["xterm"])
        self.assertEqual(bridge.request("POST", "/terminal", {}, {"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(bridge.request("POST", "/terminal", {}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(bridge.request("POST", "/terminal", {}, {"Host": "evil.example"})[0], 403)
        self.assertEqual(bridge.request("POST", "/terminal", raw=b"x" * 5000)[0], 400)
        self.assertEqual(bridge.request("GET", "/terminal")[0], 404)
        for path in ("/terminal/", "/terminal?cmd=id", "/terminal/../launch", "/Terminal"):
            with self.subTest(path=path):
                self.assertEqual(bridge.request("POST", path, {})[0], 404)
        self.assertEqual(bridge.request("POST", "/launch", {"id": "terminal"})[0], 403)

    def test_can_be_turned_off(self):
        for env, args in (({}, ("--no-terminal",)), ({"CONTROL_NO_TERMINAL": "1"}, ())):
            with self.subTest(env=env, args=args):
                bridge = self.bridge(["xterm"], env=env, args=args)
                status, body, _ = bridge.request("POST", "/terminal", {})
                self.assertEqual((status, body["error"]), (403, "terminal not allowed"))
                self.assertFalse(bridge.request("GET", "/health")[1]["canTerminal"])

    def test_environment_picks_only_known_terminals(self):
        bridge = self.bridge(["xterm", "konsole"], env={"CONTROL_TERMINAL": "xterm"})
        self.assertEqual(bridge.request("POST", "/terminal", {})[1]["terminal"], "xterm")
        bridge = self.bridge(["xterm"], env={"CONTROL_TERMINAL": "sh"})  # sh exists, but is not a terminal
        self.assertEqual(bridge.request("POST", "/terminal", {})[0], 503)


class TerminalScript(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, *args, terminals=("xterm",), env=None):
        path = tool_dir(self.root / f"bin{len(list(self.root.iterdir()))}", terminals)
        return subprocess.run([str(TERMINAL_SCRIPT), *args], capture_output=True, text=True, timeout=10,
                              stdin=subprocess.DEVNULL,
                              env={**os.environ, "PATH": path, "CONTROL_TERMINAL": "", **(env or {})})

    def test_arguments(self):
        self.assertEqual(self.run_script("--check").returncode, 0)
        self.assertEqual(self.run_script("--check", terminals=()).returncode, 3)
        self.assertEqual(self.run_script("-e", "sh").returncode, 2)
        self.assertEqual(self.run_script("--check", "x").returncode, 2)
        self.assertEqual(self.run_script("--shell", "sh").returncode, 2)

    def test_real_launch_records_the_shell(self):
        """Not a dry run: the stand-in terminal runs --shell, which becomes the user's shell."""
        record = self.root / "args"
        seen = self.root / "shell"
        # bash runs as a login shell only when its name starts with "-", and then reads ~/.bash_profile.
        (self.root / ".bash_profile").write_text(f'printf "%s\\n" "$0" > "{seen}"\n')
        data = self.root / "data"
        result = self.run_script(env={"CONTROL_TEST_RECORD": str(record), "SHELL": "/bin/bash",
                                      "XDG_DATA_HOME": str(data), "HOME": str(self.root), "CONTROL_LAUNCH_DRY_RUN": "0"})
        self.assertEqual(result.returncode, 0, result.stderr)
        args = record.read_text().splitlines()
        self.assertIn("-fullscreen", args)
        self.assertEqual(args[-3:], ["-e", str(TERMINAL_SCRIPT), "--shell"])
        self.assertEqual(seen.read_text().strip(), f"-{TERMINAL_MARKER}")
        pid, marker = (data / "control-os" / "run" / "terminal.pid").read_text().split()
        self.assertTrue(pid.isdigit())
        self.assertEqual(marker, f"match:{TERMINAL_MARKER}")


class HomeHotkey(unittest.TestCase):
    """scripts/control-os-home.sh with stand-in browser processes (fake pids and profiles)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data = Path(self.tmp.name) / "data"
        self.run_dir = self.data / "control-os" / "run"
        self.run_dir.mkdir(parents=True)
        self.processes = []

    def tearDown(self):
        for process in self.processes:
            if process.poll() is None:
                process.kill()
            process.wait(timeout=5)
        self.tmp.cleanup()

    def fake_browser(self, profile):
        # A process whose command line looks like a browser's, in its own session like a bridge launch.
        process = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)", f"--user-data-dir={profile}"],
                                   start_new_session=True)
        self.processes.append(process)
        return process

    def record(self, name, pid, profile):
        (self.run_dir / f"{name}.pid").write_text(f"{pid} {profile}\n")

    def home(self, *args, env=None):
        return subprocess.run([str(HOME_SCRIPT), *args], capture_output=True, text=True, timeout=15,
                              env={**os.environ, "XDG_DATA_HOME": str(self.data), "DISPLAY": "",
                                   "PATH": "/usr/bin:/bin", **(env or {})})

    def scenario(self):
        youtube = self.fake_browser("/p/store-youtube")
        stranger = self.fake_browser("/p/everyday-browser")
        dead = subprocess.Popen(["true"])
        dead.wait()
        self.record("store-youtube", youtube.pid, "/p/store-youtube")
        self.record("store-netflix", stranger.pid, "/p/store-netflix")  # pid now belongs to another profile
        self.record("browser", dead.pid, "/p/browser")  # process is gone
        (self.run_dir / "broken.pid").write_text("not-a-pid\n")
        return youtube, stranger

    def test_dry_run_reports_and_changes_nothing(self):
        youtube, stranger = self.scenario()
        result = self.home("--dry-run")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(f"close: store-youtube pid {youtube.pid}", result.stdout)
        self.assertIn(f"stale: store-netflix pid {stranger.pid}", result.stdout)
        self.assertIn("stale: browser pid", result.stdout)
        self.assertIn("skip: broken (unreadable record)", result.stdout)
        self.assertIn("bridge: not running", result.stdout)
        self.assertIn("raise:", result.stdout)
        time.sleep(0.2)
        self.assertIsNone(youtube.poll())
        self.assertIsNone(stranger.poll())
        self.assertEqual(len(list(self.run_dir.glob("*.pid"))), 4)

    def test_closes_only_recorded_windows_and_tells_the_bridge(self):
        youtube, stranger = self.scenario()
        bridge = Bridge({"CONTROL_BRIDGE_DRY_RUN": "1"})
        try:
            (self.run_dir / "bridge.port").write_text(f"{bridge.port}\n")
            before = bridge.request("GET", "/home")[1]["home"]
            result = self.home()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(bridge.request("GET", "/home")[1]["home"], before + 1)
        finally:
            bridge.stop()
        youtube.wait(timeout=5)
        self.assertIsNotNone(youtube.poll(), "the recorded window should be closed")
        self.assertIsNone(stranger.poll(), "a process with another profile must not be touched")
        self.assertEqual(sorted(p.name for p in self.run_dir.glob("*.pid")), [])

    def fake_terminal_shell(self, argv0):
        # Like the Terminal app's shell: a login shell named -control-os-terminal that ignores TERM.
        process = subprocess.Popen([argv0, "-c", "trap '' TERM; while :; do sleep 0.1; done"], executable="/bin/bash",
                                   start_new_session=True)
        self.processes.append(process)
        return process

    def test_closes_the_terminal_shell_with_hup(self):
        shell = self.fake_terminal_shell(f"-{TERMINAL_MARKER}")
        other = self.fake_terminal_shell("-bash")
        self.record("terminal", shell.pid, f"match:{TERMINAL_MARKER}")
        self.record("terminal-old", other.pid, f"match:{TERMINAL_MARKER}")  # pid reused by another shell
        self.record("tricky", other.pid, "match:")  # an empty marker must never match everything
        result = self.home("--dry-run")
        self.assertIn(f"close: terminal pid {shell.pid}", result.stdout)
        self.assertIn(f"stale: terminal-old pid {other.pid}", result.stdout)
        self.assertIn(f"stale: tricky pid {other.pid}", result.stdout)
        time.sleep(0.3)
        result = self.home()
        self.assertEqual(result.returncode, 0, result.stderr)
        shell.wait(timeout=5)
        self.assertIsNotNone(shell.poll(), "the Terminal app's shell should be closed")
        self.assertIsNone(other.poll(), "another shell must not be touched")
        self.assertEqual(list(self.run_dir.glob("*.pid")), [])

    def test_options(self):
        youtube, _ = self.scenario()
        result = self.home("--no-close", "--dry-run")
        self.assertNotIn("close:", result.stdout)
        self.assertIn("raise:", result.stdout)
        result = self.home("--no-raise", "--dry-run")
        self.assertIn(f"close: store-youtube pid {youtube.pid}", result.stdout)
        self.assertNotIn("raise:", result.stdout)
        self.assertEqual(self.home("--bogus").returncode, 2)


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


class CursorSettings(unittest.TestCase):
    """POST /cursor saves Settings › Remote for the cursor extension; the launch scripts read it."""

    def setUp(self):
        self.data = tempfile.TemporaryDirectory()
        self.bridge = Bridge({"CONTROL_BRIDGE_DRY_RUN": "1", "CONTROL_BROWSER": "", "XDG_DATA_HOME": self.data.name})

    def tearDown(self):
        self.bridge.stop()
        self.data.cleanup()

    def test_extension_ships_in_the_repository(self):
        folder = ROOT / "extensions" / "remote-cursor"
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["manifest_version"], 3)
        self.assertEqual(manifest["version"], (ROOT / "VERSION").read_text(encoding="utf-8").strip())
        script = manifest["content_scripts"][0]
        self.assertEqual(script["js"], ["config.js", "cursor.js"])
        self.assertIn("https://*/*", script["matches"])
        for name in script["js"]:
            self.assertTrue((folder / name).is_file(), name)

    def test_on_screen_keyboard_ships_on_by_default(self):
        folder = ROOT / "extensions" / "remote-cursor"
        self.assertIn("keyboard: true", (folder / "config.js").read_text(encoding="utf-8"))
        script = (folder / "cursor.js").read_text(encoding="utf-8")
        for needle in ("typeof values.keyboard === 'boolean'", "execCommand('insertText'", "function openKeyboard",
                       "function closeKeyboard", "KB_BACK"):
            self.assertIn(needle, script)
        status, body, _ = self.bridge.request("POST", "/cursor", {"keyboard": False})
        self.assertEqual((status, body["cursor"]["keyboard"], body["cursor"]["enabled"]), (200, False, True))

    def test_defaults_then_save(self):
        status, body, _ = self.bridge.request("GET", "/cursor")
        self.assertEqual((status, body["cursor"]), (200, {"enabled": True, "speed": "normal", "hold": 600, "motion": "full",
                                                          "keyboard": True}))
        wanted = {"enabled": True, "speed": "fast", "hold": 800, "motion": "reduced", "keyboard": False}
        status, body, _ = self.bridge.request("POST", "/cursor", wanted)
        self.assertEqual((status, body["cursor"]), (200, wanted))
        saved = json.loads((Path(self.data.name) / "control-os" / "cursor.json").read_text(encoding="utf-8"))
        self.assertEqual(saved, wanted)
        self.assertEqual(self.bridge.request("GET", "/cursor")[1]["cursor"], wanted)

    def test_rejects_anything_else(self):
        for bad in ({"speed": "warp"}, {"hold": 5000}, {"hold": True}, {"enabled": "yes"}, {"motion": "wild"}, {"keyboard": "on"},
                    {"path": "/etc/passwd"}, ["fast"]):
            with self.subTest(body=bad):
                status, body, _ = self.bridge.request("POST", "/cursor", bad)
                self.assertEqual(status, 400, body)
        self.assertFalse((Path(self.data.name) / "control-os" / "cursor.json").exists())

    def test_cursor_off_leaves_the_extension_out(self):
        self.bridge.request("POST", "/cursor", {"enabled": False})
        status, body, _ = self.bridge.request("POST", "/launch", {"id": "store-conake"})
        self.assertEqual(status, 200, body)
        self.assertNotIn("--load-extension", body["command"])
        self.bridge.request("POST", "/cursor", {"enabled": True})
        self.assertIn("--load-extension", self.bridge.request("POST", "/launch", {"id": "store-conake"})[1]["command"])

    def test_environment_can_turn_it_off(self):
        env = {**os.environ, "CONTROL_LAUNCH_DRY_RUN": "1", "CONTROL_BROWSER": "", "CONTROL_CURSOR": "0",
               "XDG_DATA_HOME": self.data.name}
        result = subprocess.run([str(BROWSE), "https://conake.com/"], env=env, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("--load-extension", result.stdout)
