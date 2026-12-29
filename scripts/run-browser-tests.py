#!/usr/bin/env python3
"""Run WANAS Adaptive Card browser tests in a local mock harness with headless Firefox/Marionette."""
import argparse
import functools
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse


def find_firefox():
    for env_name in ("WANAS_FIREFOX", "FIREFOX_BIN"):
        if os.environ.get(env_name):
            return os.environ[env_name]
    for name in ("firefox-esr", "firefox"):
        found = shutil.which(name)
        if found:
            return found
    for path in (
        "/usr/bin/firefox-esr",
        "/usr/bin/firefox",
        "/Applications/Firefox.app/Contents/MacOS/firefox",
        "/snap/bin/firefox",
    ):
        if os.path.exists(path):
            return path
    return None


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class FixtureServer(http.server.ThreadingHTTPServer):
    daemon_threads = True


def recv_exact(sock_file, size):
    chunks = []
    remaining = size
    while remaining > 0:
        chunk = sock_file.read(remaining)
        if not chunk:
            raise EOFError("Marionette connection closed")
        chunks.append(chunk)
        remaining -= len(chunk)
    return b"".join(chunks)


def read_marionette(sock_file):
    header = b""
    while True:
        ch = recv_exact(sock_file, 1)
        header += ch
        if ch == b":":
            return json.loads(recv_exact(sock_file, int(header[:-1])))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default=None, help="Comma-separated test group prefixes (for example G30: or G1:,G30:)")
    parser.add_argument("--timeout", type=float, default=600.0)
    parser.add_argument("--firefox", default=None)
    args = parser.parse_args()

    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    firefox = args.firefox or find_firefox()
    if not firefox:
        print("FAIL: Firefox not found; set WANAS_FIREFOX or pass --firefox", file=sys.stderr)
        return 2

    handler = functools.partial(QuietHandler, directory=root)
    httpd = FixtureServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    profile = tempfile.mkdtemp(prefix="wanas-adaptive-firefox-")
    proc = subprocess.Popen(
        [firefox, "--headless", "--marionette", "--no-remote", "--profile", profile, "about:blank"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        sock = None
        for _ in range(120):
            try:
                sock = socket.create_connection(("127.0.0.1", 2828), timeout=1)
                break
            except OSError:
                if proc.poll() is not None:
                    print("FAIL: Firefox exited before Marionette became ready", file=sys.stderr)
                    return 2
                time.sleep(0.25)
        if not sock:
            print("FAIL: Marionette port 2828 is not reachable", file=sys.stderr)
            return 2
        sock.settimeout(120)
        sock_file = sock.makefile("rwb", buffering=0)
        read_marionette(sock_file)
        message_id = [0]

        def command(name, params=None):
            message_id[0] += 1
            payload = json.dumps([0, message_id[0], name, params or {}]).encode()
            sock_file.write(str(len(payload)).encode() + b":" + payload)
            while True:
                response = read_marionette(sock_file)
                if isinstance(response, list) and len(response) >= 2 and response[1] == message_id[0]:
                    if response[2]:
                        raise RuntimeError(str(response)[:1000])
                    return response[3]

        command("WebDriver:NewSession", {"capabilities": {}})
        query = {}
        if args.only:
            query["only"] = args.only
        url = f"http://127.0.0.1:{port}/tests/wanas-adaptive-v3-harness.html"
        if query:
            url += "?" + urllib.parse.urlencode(query)
        command("WebDriver:Navigate", {"url": url})
        deadline = time.time() + args.timeout
        result = None
        while time.time() < deadline:
            time.sleep(0.5)
            try:
                value = command(
                    "WebDriver:ExecuteScript",
                    {
                        "script": "const r = window.__WA3_TEST_RESULTS__; return r && r.done ? JSON.stringify(r) : null;",
                        "args": [],
                    },
                ).get("value")
            except Exception:
                continue
            if value:
                result = json.loads(value)
                break
        command("WebDriver:DeleteSession")
        if not result:
            print("FAIL: browser tests timed out", file=sys.stderr)
            return 1
        summary = {k: result.get(k) for k in ("passed", "failed", "failures", "groups", "jsErrors", "consoleErrors", "consoleWarnings", "serviceCalls", "wsCalls", "networkAttempts")}
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        ok = (
            result.get("failed") == 0
            and not result.get("jsErrors")
            and not result.get("consoleErrors")
            and result.get("serviceCalls") == 0
            and result.get("wsCalls") == 0
            and result.get("networkAttempts") == 0
        )
        return 0 if ok else 1
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(profile, ignore_errors=True)
        httpd.shutdown()


if __name__ == "__main__":
    sys.exit(main())
