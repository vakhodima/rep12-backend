"""
Rep12 Full Smoke Test
Tests the complete user flow: landing, auth, all main sections, Russian text, images, responsive.
"""
import re
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8000"
RESULTS = []
SCREENSHOTS_DIR = "/tmp/rep12-smoke"


def log(status, test, detail=""):
    icon = "PASS" if status else "FAIL"
    RESULTS.append((status, test, detail))
    print(f"  [{icon}] {test}" + (f" — {detail}" if detail else ""))


def check_no_wger(page, name):
    """Check page has no visible 'wger' text"""
    text = page.inner_text("body")
    wger_found = "wger" in text.lower()
    if wger_found:
        log(False, f"{name}: no 'wger' in visible text", "Found 'wger' on page")
    else:
        log(True, f"{name}: no 'wger' in visible text")


def check_russian(page, name):
    """Check page has Russian text (Cyrillic characters)"""
    text = page.inner_text("body")
    has_cyrillic = bool(re.search(r'[а-яА-ЯёЁ]{3,}', text))
    log(has_cyrillic, f"{name}: has Russian text")


def check_images(page, name):
    """Check all images loaded (naturalWidth > 0)"""
    broken = page.evaluate("""() => {
        const imgs = document.querySelectorAll('img');
        const broken = [];
        imgs.forEach(img => {
            if (img.naturalWidth === 0 && img.src && !img.src.startsWith('data:')) {
                broken.push(img.src);
            }
        });
        return broken;
    }""")
    if broken:
        log(False, f"{name}: all images loaded", f"Broken: {broken[:3]}")
    else:
        log(True, f"{name}: all images loaded")


def check_no_errors(page, name, console_errors):
    """Check no JS console errors"""
    errors = [e for e in console_errors if e.type == "error"]
    if errors:
        log(False, f"{name}: no JS errors", f"{len(errors)} errors")
    else:
        log(True, f"{name}: no JS errors")


def run_tests():
    import os
    os.makedirs(SCREENSHOTS_DIR, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": 1280, "height": 800},
            locale="ru-RU",
        )

        # ============================================================
        # 1. LANDING PAGE
        # ============================================================
        print("\n=== 1. LANDING PAGE ===")
        page = context.new_page()
        console_errors = []
        page.on("console", lambda msg: console_errors.append(msg))

        resp = page.goto(BASE, wait_until="networkidle")
        log(resp.status == 200 or resp.status == 304, "Landing: loads OK", f"status={resp.status}")
        log("/ru/" in page.url, "Landing: redirects to /ru/", page.url)

        page.screenshot(path=f"{SCREENSHOTS_DIR}/01-landing.png", full_page=True)

        check_russian(page, "Landing")
        check_no_wger(page, "Landing")
        check_images(page, "Landing")
        check_no_errors(page, "Landing", console_errors)

        # Check key elements
        log(page.locator("nav").count() > 0, "Landing: has navbar")
        log(page.locator("footer").count() > 0, "Landing: has footer")

        # Check logo visible
        logo = page.locator("img[alt='Rep12']").first
        log(logo.is_visible(), "Landing: logo visible")

        # Check hero section
        body_text = page.inner_text("body")
        log("12 повторений" in body_text or "Rep12" in body_text, "Landing: hero text present")

        # Check new features (video + chat)
        log("Видеозвонки" in body_text, "Landing: 'Видеозвонки' feature present")
        log("Чат с тренером" in body_text, "Landing: 'Чат с тренером' feature present")

        # ============================================================
        # 2. REGISTRATION PAGE
        # ============================================================
        print("\n=== 2. REGISTRATION ===")
        page.goto(f"{BASE}/ru/user/registration", wait_until="networkidle")
        log(page.url.endswith("/registration") or "registration" in page.url, "Registration: page loads")

        page.screenshot(path=f"{SCREENSHOTS_DIR}/02-registration.png", full_page=True)
        check_russian(page, "Registration")
        check_no_wger(page, "Registration")

        # Check form exists
        log(page.locator("form").count() > 0, "Registration: form exists")
        log(page.locator("input[name='username']").count() > 0, "Registration: username field")
        log(page.locator("input[type='password']").count() > 0, "Registration: password field")

        # ============================================================
        # 3. LOGIN
        # ============================================================
        print("\n=== 3. LOGIN ===")
        page.goto(f"{BASE}/ru/user/login", wait_until="networkidle")
        page.screenshot(path=f"{SCREENSHOTS_DIR}/03-login.png", full_page=True)

        check_russian(page, "Login")
        check_no_wger(page, "Login")

        # Fill and submit login
        page.fill("input[name='username']", "admin")
        page.fill("input[name='password']", "admin123")
        page.locator("button[type='submit'], input[type='submit']").first.click()
        page.wait_for_load_state("networkidle")

        logged_in = "login" not in page.url
        log(logged_in, "Login: successful", page.url)
        page.screenshot(path=f"{SCREENSHOTS_DIR}/04-dashboard.png", full_page=True)

        if not logged_in:
            print("  FATAL: Login failed, skipping authenticated tests")
            browser.close()
            return

        # ============================================================
        # 4. MAIN SECTIONS (authenticated)
        # ============================================================
        sections = [
            ("/ru/routine/overview", "Routines"),
            ("/ru/exercise/overview/", "Exercises"),
            ("/ru/nutrition/overview/", "Nutrition"),
            ("/ru/weight/overview/", "Weight"),
            ("/ru/trophies/", "Trophies"),
            ("/ru/gallery/overview", "Gallery"),
            ("/ru/measurement/", "Measurements"),
            ("/ru/user/account/edit", "Settings"),
        ]

        print("\n=== 4. MAIN SECTIONS ===")
        for i, (path, name) in enumerate(sections):
            console_errors = []
            page.on("console", lambda msg: console_errors.append(msg))

            resp = page.goto(f"{BASE}{path}", wait_until="networkidle")
            status = resp.status if resp else 0

            log(status in (200, 304), f"{name}: loads ({status})", path)
            check_russian(page, name)
            check_no_wger(page, name)
            check_images(page, name)

            page.screenshot(path=f"{SCREENSHOTS_DIR}/05-{name.lower()}.png", full_page=True)

        # ============================================================
        # 5. USER PROFILE
        # ============================================================
        print("\n=== 5. USER PROFILE ===")
        page.goto(f"{BASE}/ru/user/1/overview", wait_until="networkidle")
        page.screenshot(path=f"{SCREENSHOTS_DIR}/06-profile.png", full_page=True)
        check_russian(page, "Profile")
        check_no_wger(page, "Profile")

        profile_text = page.inner_text("body")
        log("Default gym" not in profile_text, "Profile: no 'Default gym' in English")

        # ============================================================
        # 6. RESPONSIVE (mobile)
        # ============================================================
        print("\n=== 6. RESPONSIVE (375px) ===")
        mobile_context = browser.new_context(
            viewport={"width": 375, "height": 812},
            locale="ru-RU",
        )
        mobile = mobile_context.new_page()

        # Login on mobile
        mobile.goto(f"{BASE}/ru/user/login", wait_until="networkidle")
        mobile.fill("input[name='username']", "admin")
        mobile.fill("input[name='password']", "admin123")
        mobile.locator("button[type='submit'], input[type='submit']").first.click()
        mobile.wait_for_load_state("networkidle")

        # Landing
        mobile.goto(BASE, wait_until="networkidle")
        mobile.screenshot(path=f"{SCREENSHOTS_DIR}/07-mobile-landing.png", full_page=True)
        log(True, "Mobile: landing screenshot captured")

        # Dashboard
        mobile.goto(f"{BASE}/ru/routine/overview", wait_until="networkidle")
        mobile.screenshot(path=f"{SCREENSHOTS_DIR}/08-mobile-routines.png", full_page=True)

        # Check no horizontal overflow
        overflow = mobile.evaluate("""() => {
            return document.documentElement.scrollWidth > document.documentElement.clientWidth;
        }""")
        log(not overflow, "Mobile: no horizontal overflow")

        mobile_context.close()

        # ============================================================
        # 7. STATIC PAGES
        # ============================================================
        print("\n=== 7. STATIC PAGES ===")
        static_pages = [
            ("/ru/software/terms-of-service", "TOS"),
            ("/ru/software/api", "API docs"),
            ("/ru/user/1/overview", "Admin profile"),
        ]
        for path, name in static_pages:
            resp = page.goto(f"{BASE}{path}", wait_until="networkidle")
            log(resp.status in (200, 304), f"{name}: loads", path)
            check_russian(page, name)

        browser.close()


def print_summary():
    print("\n" + "=" * 60)
    print("SMOKE TEST SUMMARY")
    print("=" * 60)

    passed = sum(1 for s, _, _ in RESULTS if s)
    failed = sum(1 for s, _, _ in RESULTS if not s)
    total = len(RESULTS)

    if failed:
        print(f"\nFAILED TESTS ({failed}):")
        for s, test, detail in RESULTS:
            if not s:
                print(f"  FAIL: {test}" + (f" — {detail}" if detail else ""))

    print(f"\nTotal: {total} | Passed: {passed} | Failed: {failed}")
    print(f"Pass rate: {passed/total*100:.0f}%")
    print(f"\nScreenshots: {SCREENSHOTS_DIR}/")
    return failed


if __name__ == "__main__":
    run_tests()
    failures = print_summary()
    sys.exit(1 if failures else 0)
