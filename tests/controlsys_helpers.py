"""Shared helpers for the 0.8 system-service tests: stand-in programs, a private HOME, the bridge, node."""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
NODE = shutil.which("node")
# Straight to 127.0.0.1, never through a proxy from the environment.
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def free_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def write_program(folder, name, body):
    path = Path(folder) / name
    path.write_text("#!/bin/sh\n" + body + "\n")
    path.chmod(0o755)
    return path


class SysTestCase(unittest.TestCase):
    """A private HOME, data folder, and PATH of stand-in programs (CONTROL_SYS_PATH) for each test."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.bin = self.home / "bin"
        self.bin.mkdir()
        for tool in ("sh", "cat", "printf", "echo", "sleep", "touch", "mkdir", "cp", "rm", "head"):
            found = shutil.which(tool)
            if found:
                os.symlink(found, self.bin / tool)
        self.saved = dict(os.environ)
        os.environ.update({"HOME": str(self.home), "XDG_DATA_HOME": str(self.home / "data"),
                           "XDG_CONFIG_HOME": str(self.home / "config"), "XDG_CACHE_HOME": str(self.home / "cache"),
                           "CONTROL_SYS_PATH": str(self.bin), "USER": "tester"})
        os.environ.pop("CONTROL_MEDIA_ROOTS", None)

    def tearDown(self):
        os.environ.clear()
        os.environ.update(self.saved)
        self.tmp.cleanup()

    def program(self, name, body):
        return write_program(self.bin, name, body)


class Bridge:
    """The launch bridge on a free port in dry-run mode with the given environment."""

    def __init__(self, env):
        self.port = free_port()
        self.process = subprocess.Popen([sys.executable, str(ROOT / "scripts" / "launch-bridge.py"), "--port", str(self.port)],
                                        env={**os.environ, **env, "CONTROL_BRIDGE_DRY_RUN": "1"},
                                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                self.get("/health")
                return
            except (OSError, ValueError):
                time.sleep(0.1)
        raise AssertionError("bridge did not start")

    def request(self, path, body=None, headers=None):
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data,
                                         headers={"Content-Type": "application/json", **(headers or {})})
        try:
            with OPENER.open(request, timeout=20) as response:
                return response.status, response.read(), dict(response.headers)
        except urllib.error.HTTPError as error:
            return error.code, error.read(), dict(error.headers)

    def get(self, path, headers=None):
        status, body, _ = self.request(path, headers=headers)
        return status, json.loads(body)

    def post(self, path, body):
        status, raw, _ = self.request(path, body)
        return status, json.loads(raw)

    def close(self):
        self.process.terminate()
        self.process.wait(timeout=10)


def run_node(script):
    result = subprocess.run([NODE, "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)
