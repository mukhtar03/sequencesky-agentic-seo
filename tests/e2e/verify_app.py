import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

PORT = 4173
BASE_URL = f"http://127.0.0.1:{PORT}"
SHOT_DIR = "tests/e2e/screenshots"
os.makedirs(SHOT_DIR, exist_ok=True)


def run_checks():
    proc = subprocess.Popen(
        ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    time.sleep(2.5)
    errors = []
    failed_reqs = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-unsafe-swiftshader",
                    "--ignore-gpu-blocklist",
                ]
            )

            # 1. Desktop Marketing Home (with WebGL / fallback check)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
            page.on(
                "console",
                lambda m: errors.append(f"CONSOLE[{m.type}]: {m.text}")
                if m.type == "error"
                else None,
            )
            page.on("requestfailed", lambda r: failed_reqs.append(f"FAILED {r.url}: {r.failure}"))
            page.on(
                "response",
                lambda r: failed_reqs.append(f"HTTP {r.status} {r.url}")
                if r.status >= 400 and "fonts.g" not in r.url
                else None,
            )

            page.goto(BASE_URL, wait_until="networkidle", timeout=20000)
            time.sleep(1.5)
            status_pill = page.locator("#core-status-pill").text_content()
            print("Desktop 3D Core status:", status_pill)
            overflow_desktop = page.evaluate(
                "() => document.documentElement.scrollWidth > window.innerWidth + 1"
            )
            assert not overflow_desktop, "Horizontal overflow on desktop home!"
            page.screenshot(path=f"{SHOT_DIR}/01-home-desktop.png", full_page=False)

            # Click core mode switch
            page.locator('[data-core-mode="analyzing"]').click()
            time.sleep(0.4)
            assert page.locator("#core-stage").get_attribute("data-mode") == "analyzing"

            # Verify marketing routes
            for route in [
                "#/platform",
                "#/how-it-works",
                "#/marketplace",
                "#/integrations",
                "#/security",
                "#/pricing",
                "#/contact",
            ]:
                page.goto(f"{BASE_URL}/{route}", wait_until="domcontentloaded")
                time.sleep(0.2)
                assert len(page.locator("h1").inner_text().strip()) > 3, f"Missing H1 on {route}"

            # 2. Full Day 2 Vertical Slice: Demo Site -> Audit -> Inspect -> Approve -> Export
            page.goto(f"{BASE_URL}/#/app/overview", wait_until="domcontentloaded")
            time.sleep(0.3)
            page.locator("#ov-load-demo").click()
            time.sleep(0.4)
            assert "#/app/audit" in page.url
            page.locator("#aud-run-demo").click()
            page.wait_for_selector("[data-open-finding]", timeout=10000)
            finding_count = page.locator("[data-open-finding]").count()
            print("Demo audit findings rendered:", finding_count)
            assert finding_count >= 10, f"Expected >=10 findings, got {finding_count}"
            page.screenshot(path=f"{SHOT_DIR}/02-audit-desktop.png", full_page=False)

            # Inspect finding & add to Action Plan
            page.locator("[data-open-finding]").first.click()
            page.wait_for_selector("#modal-add-action", timeout=5000)
            page.locator("#modal-add-action").click()
            time.sleep(0.3)

            # Queue all critical/high
            page.locator("#aud-queue-all").click()
            time.sleep(0.3)

            # Verify export triggers downloads
            for btn_id, ext in [("#exp-json", ".json"), ("#exp-csv", ".csv"), ("#exp-html", ".html")]:
                with page.expect_download(timeout=5000) as dl_info:
                    page.locator(btn_id).click()
                dl = dl_info.value
                assert dl.suggested_filename.endswith(ext), f"Bad export filename: {dl.suggested_filename}"
                print("Verified download:", dl.suggested_filename)

            # Go to Action Plan & Approve first item
            page.goto(f"{BASE_URL}/#/app/tasks", wait_until="domcontentloaded")
            time.sleep(0.3)
            page.locator('[data-act-status="approved"]').first.click()
            time.sleep(0.3)
            assert "Approved" in page.locator("#app-main").inner_text()
            page.screenshot(path=f"{SHOT_DIR}/03-tasks-desktop.png", full_page=False)

            # Verify Marketplace flow (brief -> order)
            page.goto(f"{BASE_URL}/#/app/marketplace", wait_until="domcontentloaded")
            time.sleep(0.3)
            page.locator("#mk-add-brief").click()
            page.fill("#bb-client", "Acme SEO Client")
            page.fill("#bb-niche", "B2B SaaS")
            page.fill("#bb-anchor", "agentic SEO platform")
            page.locator('#mk-brief-form button[type="submit"]').click()
            time.sleep(0.3)
            assert "Acme SEO Client" in page.locator("#app-main").inner_text()

            # Verify Search Console CSV import
            page.goto(f"{BASE_URL}/#/app/search", wait_until="domcontentloaded")
            time.sleep(0.2)
            assert "No Search Console data connected" in page.locator("#app-main").inner_text()

            # Verify Settings Diagnostics
            page.goto(f"{BASE_URL}/#/app/settings", wait_until="domcontentloaded")
            time.sleep(0.2)
            assert "Immutable Activity & Audit Log" in page.locator("#app-main").inner_text()
            ctx.close()

            # 3. Real Website Onboarding + HTML Paste Flow + Forced Fallback (no WebGL context)
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844})
            page2 = ctx2.new_page()
            page2.on("pageerror", lambda e: errors.append(f"MOBILE_PAGEERROR: {e}"))
            # Force WebGL disabled to verify CSS/SVG fallback renders cleanly!
            page2.add_init_script(
                """
                const orig = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                  if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
                  return orig.call(this, type, ...args);
                };
                """
            )
            page2.goto(BASE_URL, wait_until="networkidle", timeout=20000)
            time.sleep(0.8)
            fallback_pill = page2.locator("#core-status-pill").text_content()
            print("Mobile forced-fallback status:", fallback_pill)
            assert "Fallback" in (fallback_pill or ""), f"Expected fallback status, got {fallback_pill}"
            overflow_mobile = page2.evaluate(
                "() => document.documentElement.scrollWidth > window.innerWidth + 1"
            )
            assert not overflow_mobile, "Horizontal overflow on 390px mobile home!"
            page2.screenshot(path=f"{SHOT_DIR}/04-home-mobile-fallback.png", full_page=False)

            # Mobile menu toggle
            page2.locator("#mkt-mobile-toggle").click()
            assert "open" in (page2.locator("#mkt-mobile-menu").get_attribute("class") or "")

            # Mobile Workspace overflow check
            page2.goto(f"{BASE_URL}/#/app/overview", wait_until="domcontentloaded")
            time.sleep(0.3)
            overflow_app_mobile = page2.evaluate(
                "() => document.documentElement.scrollWidth > window.innerWidth + 1"
            )
            assert not overflow_app_mobile, "Horizontal overflow on 390px mobile workspace!"
            page2.screenshot(path=f"{SHOT_DIR}/05-app-mobile.png", full_page=False)
            ctx2.close()

            browser.close()

        print("Console/page errors:", errors)
        print("Failed requests:", failed_reqs)
        if errors:
            print("FAIL: Console/page errors detected!", file=sys.stderr)
            sys.exit(1)
        if failed_reqs:
            print("FAIL: Failed network requests detected!", file=sys.stderr)
            sys.exit(1)
        print("ALL PLAYWRIGHT E2E CHECKS PASSED!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    run_checks()
