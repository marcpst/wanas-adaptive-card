#!/usr/bin/env python3
"""Run the focused browser suite against the local mock harness with Playwright."""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

try:
    from playwright.sync_api import Error as PlaywrightError
    from playwright.sync_api import sync_playwright
except ImportError:
    print("FAIL: Playwright is not installed. Run: python3 -m pip install -r requirements-test.txt", file=sys.stderr)
    raise SystemExit(2)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class FixtureServer(http.server.ThreadingHTTPServer):
    daemon_threads = True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "firefox", "all"), default="chromium")
    parser.add_argument("--timeout", type=float, default=120.0, help="Seconds allowed for the browser suite")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    handler = functools.partial(QuietHandler, directory=str(root))
    server = FixtureServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/tests/wanas-adaptive-v3-harness.html"
    browsers = ("chromium", "firefox") if args.browser == "all" else (args.browser,)
    exit_code = 0
    try:
        with sync_playwright() as playwright:
            for browser_name in browsers:
                errors = []
                browser = getattr(playwright, browser_name).launch(headless=True)
                try:
                    page = browser.new_page(viewport={"width": 1600, "height": 1400})
                    page.on("pageerror", lambda error: errors.append(f"pageerror: {error}"))
                    page.on("console", lambda message: errors.append(f"console: {message.text}") if message.type == "error" else None)
                    page.on("response", lambda response: errors.append(f"HTTP {response.status}: {response.url}") if response.status >= 400 else None)
                    page.goto(url, wait_until="load")
                    page.wait_for_function("() => window.__WA3_TEST_RESULTS__ && window.__WA3_TEST_RESULTS__.done", timeout=args.timeout * 1000)
                    result = page.evaluate("() => window.__WA3_TEST_RESULTS__")
                except PlaywrightError as error:
                    print(f"FAIL [{browser_name}]: {error}", file=sys.stderr)
                    exit_code = 1
                    continue
                finally:
                    browser.close()

                summary = {
                    "browser": browser_name,
                    **{key: result.get(key) for key in ("passed", "failed", "failures", "groups", "jsErrors", "consoleErrors", "consoleWarnings", "serviceCalls", "wsCalls", "networkAttempts")},
                    "runnerErrors": errors,
                }
                print(json.dumps(summary, ensure_ascii=False, indent=2))
                ok = (
                    result.get("failed") == 0
                    and not result.get("jsErrors")
                    and not result.get("consoleErrors")
                    and not result.get("consoleWarnings")
                    and result.get("wsCalls") == 0
                    and result.get("networkAttempts") == 0
                    and not errors
                )
                if not ok:
                    exit_code = 1
    finally:
        server.shutdown()
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
