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

            # 1. Public Marketing Home with upgraded 3D Intelligence Avatar
            page.goto(BASE_URL, wait_until="networkidle", timeout=20000)
            time.sleep(1.5)
            status_pill = page.locator("#core-status-pill").text_content()
            print("Desktop Marketing Avatar status:", status_pill)
            assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1"), "Desktop marketing overflow!"
            page.screenshot(path=f"{SHOT_DIR}/01-home-desktop.png", full_page=False)

            # 2. Command-First Autonomous Onboarding & Full Multi-Agent Workflow
            page.goto(f"{BASE_URL}/#/app/overview", wait_until="domcontentloaded")
            time.sleep(1.0)
            page.screenshot(path=f"{SHOT_DIR}/02-command-onboarding.png", full_page=False)
            page.locator("#cmd-demo-btn").click()
            # Wait for orchestrator to complete real multi-agent run!
            page.wait_for_selector("text=Pending Decisions", timeout=10000)
            time.sleep(2.2)
            overview_text = page.locator("#app-main").inner_text()
            assert "Site Intelligence Agent" in overview_text or "Technical SEO" in overview_text, "Expected real agent events on command home!"
            page.screenshot(path=f"{SHOT_DIR}/03-command-home-live-events.png", full_page=False)

            # 3. Tools Registry (72 concrete modules)
            page.goto(f"{BASE_URL}/#/app/tools", wait_until="domcontentloaded")
            time.sleep(0.4)
            tools_text = page.locator("#app-main").inner_text()
            assert "Tools registry (72)" in tools_text, f"Expected 72 tools in registry! Got header: {tools_text[:200]}"
            page.locator("[data-tool-detail]").first.click()
            time.sleep(0.2)
            assert "Source module" in page.locator("#ss-modal-body").inner_text()
            page.locator("#ss-modal-close").click()
            page.screenshot(path=f"{SHOT_DIR}/04-tools-registry.png", full_page=False)

            # 4. Workforce (8 real agents)
            page.goto(f"{BASE_URL}/#/app/agents", wait_until="domcontentloaded")
            time.sleep(0.4)
            assert "Workforce (8 specialist agents)" in page.locator("#app-main").inner_text()

            # 5. One-Prompt Campaign Intake -> Auto-Brief -> Order Promotion (zero duplicate forms!)
            page.goto(f"{BASE_URL}/#/app/campaigns", wait_until="domcontentloaded")
            time.sleep(0.3)
            page.fill("#cmp-goal", "Find relevant bakery publications for my website with a $300 budget in US")
            page.locator('#cmp-launch-form button[type="submit"]').click()
            time.sleep(1.2)
            assert "Auto-Compiled Briefs" in page.locator("#app-main").inner_text()
            page.wait_for_selector("[data-promote-brief]", timeout=8000)
            page.locator("[data-promote-brief]").first.click()
            time.sleep(0.4)
            page.screenshot(path=f"{SHOT_DIR}/05-campaigns-timeline.png", full_page=False)

            # 6. Audit & Verified Exports (.json, .csv, .html)
            page.goto(f"{BASE_URL}/#/app/audit", wait_until="domcontentloaded")
            page.wait_for_selector("[data-open-finding]", timeout=8000)
            for btn_id, ext in [("#exp-json", ".json"), ("#exp-csv", ".csv"), ("#exp-html", ".html")]:
                with page.expect_download(timeout=5000) as dl_info:
                    page.locator(btn_id).click()
                dl = dl_info.value
                assert dl.suggested_filename.endswith(ext), f"Bad export filename: {dl.suggested_filename}"
                print("Verified download:", dl.suggested_filename)

            # 7. Approvals Queue
            page.goto(f"{BASE_URL}/#/app/tasks", wait_until="domcontentloaded")
            time.sleep(0.4)
            page.locator('[data-act-status="approved"]').first.click()
            time.sleep(0.3)
            assert "Approved" in page.locator("#app-main").inner_text()
            page.screenshot(path=f"{SHOT_DIR}/06-approvals.png", full_page=False)

            # 8. AI Search & Performance views
            page.goto(f"{BASE_URL}/#/app/ai-search", wait_until="domcontentloaded")
            page.locator("#ai-run-btn").click()
            time.sleep(0.4)
            assert "GPTBot" in page.locator("#app-main").inner_text()
            page.goto(f"{BASE_URL}/#/app/performance", wait_until="domcontentloaded")
            time.sleep(0.2)
            assert "Lighthouse JSON" in page.locator("#app-main").inner_text()

            # 8b. Tasks 1–5 Auth, Pricing & Multi-Tenant Views
            page.goto(f"{BASE_URL}/#/pricing", wait_until="domcontentloaded")
            time.sleep(0.3)
            pricing_text = page.locator("body").inner_text()
            assert "$0" in pricing_text and "$19" in pricing_text and "$49" in pricing_text and "$99" in pricing_text
            assert "coming soon" in pricing_text.lower()
            page.screenshot(path=f"{SHOT_DIR}/08-pricing-proposed.png", full_page=False)

            page.goto(f"{BASE_URL}/#/signin", wait_until="domcontentloaded")
            time.sleep(0.3)
            assert "Sign in to SequenceSky" in page.locator("body").inner_text()
            page.screenshot(path=f"{SHOT_DIR}/09-signin.png", full_page=False)

            page.goto(f"{BASE_URL}/#/signup", wait_until="domcontentloaded")
            time.sleep(0.3)
            signup_text = page.locator("body").inner_text()
            assert "Individual / Solo" in signup_text and "Agency" in signup_text and "Business / Corp" in signup_text

            for route, must_contain in [
                ("reports", "Reports Library"),
                ("guest-posts", "Guest-post & Digital PR"),
                ("digital-pr", "Guest-post & Digital PR"),
                ("approvals", "approval queue"),
                ("team", "Multi-Tenant Workspace"),
                ("billing", "Billing & Usage"),
            ]:
                page.goto(f"{BASE_URL}/#/app/{route}", wait_until="domcontentloaded")
                time.sleep(0.25)
                body_txt = page.locator("#app-main").inner_text()
                assert must_contain.lower() in body_txt.lower(), f"Route #/app/{route} missing '{must_contain}' (got: {body_txt[:180]})"
            page.screenshot(path=f"{SHOT_DIR}/10-billing-usage.png", full_page=False)
            ctx.close()

            # 9. Mobile 390px Forced 2D Fallback + Zero Horizontal Overflow
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844})
            page2 = ctx2.new_page()
            page2.on("pageerror", lambda e: errors.append(f"MOBILE_PAGEERROR: {e}"))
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
            assert "Fallback" in (page2.locator("#core-status-pill").text_content() or "")
            assert not page2.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1"), "Mobile marketing overflow!"
            page2.goto(f"{BASE_URL}/#/app/overview", wait_until="domcontentloaded")
            time.sleep(0.8)
            assert not page2.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1"), "Mobile command home overflow!"
            page2.screenshot(path=f"{SHOT_DIR}/07-mobile-command-fallback.png", full_page=False)
            ctx2.close()

            browser.close()

        print("Console/page errors:", errors)
        print("Failed requests:", failed_reqs)
        if errors or failed_reqs:
            sys.exit(1)
        print("ALL AUTONOMOUS OS PLAYWRIGHT E2E CHECKS PASSED!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    run_checks()
