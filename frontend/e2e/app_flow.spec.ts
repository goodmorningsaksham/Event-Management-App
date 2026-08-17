import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:3000";

test.describe("Thapar Amateur Astronomy Society (TAAS) — End-to-End User Journey", () => {
  test("1. Homepage, Hero, Metrics, and Navigation", async ({ page }) => {
    await page.goto(`${BASE_URL}/`);
    await expect(page).toHaveTitle(/Thapar Amateur Astronomy Society/i);

    // Hero title with Fraunces display font
    const heroTitle = page.locator("h1");
    await expect(heroTitle).toContainText("Explore The Cosmos with Science and Engineering");

    // Metrics strip
    await expect(page.locator("text=14")).toBeVisible();
    await expect(page.locator("text=Active Optical Telescopes")).toBeVisible();
    await expect(page.locator("text=3,400+")).toBeVisible();

    // Featured sessions
    await expect(page.locator("text=Messier Marathon: All-Night Deep Sky Survey")).toBeVisible();
    await expect(page.locator("text=High-Redshift Galaxies & JWST Early Universe Data")).toBeVisible();
  });

  test("2. Events Directory, Search, and Category Filters", async ({ page }) => {
    await page.goto(`${BASE_URL}/events`);
    await expect(page.locator("h1")).toContainText("Observational & Academic Schedule");

    // Switch to Observations category
    const obsBtn = page.locator("button:has-text('Observations')").first();
    await expect(obsBtn).toBeVisible();
    await obsBtn.click();
    await expect(page.locator("text=Messier Marathon")).toBeVisible();

    // Switch to All Sessions
    const allBtn = page.locator("button:has-text('All Sessions')").first();
    await allBtn.click();

    // Search bar
    const searchInput = page.locator("input[placeholder*='Search']");
    await searchInput.fill("Messier");
    await expect(page.locator("text=Messier Marathon")).toBeVisible();
  });

  test("3. Event Detail & Unauthenticated Redirect vs Booking Flow", async ({ page }) => {
    await page.goto(`${BASE_URL}/events/messier-marathon-2026`);
    await expect(page.locator("h1")).toContainText("Messier Marathon: All-Night Deep Sky Survey");

    // Check optics list
    await expect(page.locator("text=12\" Sky-Watcher Flextube")).toBeVisible();

    // Clicking reserve when unauthenticated redirects to /login
    const reserveBtn = page.locator("button:has-text('Reserve Single Admission')").first();
    await expect(reserveBtn).toBeVisible();
    await reserveBtn.click();

    // Verifies security gate redirects unauthenticated users to /login
    await expect(page).toHaveURL(/login/);
    await expect(page.locator("h1")).toContainText("Sign In to TAAS");
  });

  test("4. Institutional Authentication & Domain Guard", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await expect(page.locator("h1")).toContainText("Sign In to TAAS");

    const emailInput = page.locator("input#email");
    
    // Attacker domain input -> must warn
    await emailInput.fill("attacker@gmail.com");
    await expect(page.locator("text=Must be a valid @thapar.edu address")).toBeVisible();

    // Valid domain input -> verified
    await emailInput.fill("student102@thapar.edu");
    await expect(page.locator("text=Verified @thapar.edu domain")).toBeVisible();
  });

  test("5. Member Passes Dashboard", async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard`);
    await expect(page.locator("h1")).toContainText("Saksham Aggarwal");
    await expect(page.locator("text=Active Passes")).toBeVisible();
    await expect(page.locator("text=AST-2026-01042")).toBeVisible();

    // Launch QR Pass button
    const launchBtn = page.locator("a:has-text('Launch QR Pass')").first();
    await expect(launchBtn).toBeVisible();
  });

  test("6. Digital Boarding Pass & SVG QR Screen", async ({ page }) => {
    await page.goto(`${BASE_URL}/tickets/AST-2026-01042`);
    await expect(page.locator("h1")).toContainText("Messier Marathon: All-Night Deep Sky Survey");

    // HMAC signature indicator
    await expect(page.locator("text=HMAC-SHA256 SIGNED")).toBeVisible();

    // SVG QR code rendering
    const qrSvg = page.locator("svg");
    await expect(qrSvg.first()).toBeVisible();

    // Print PDF button
    await expect(page.locator("button:has-text('Print PDF Pass')")).toBeVisible();
  });

  test("7. Admin Operations Portal, Live Scanner & Duplicate Scan Guard", async ({ page }) => {
    await page.goto(`${BASE_URL}/admin`);
    await expect(page.locator("h1")).toContainText("Observatory Operations & Access Control");

    // Scanner Form
    const scanInput = page.locator("input[placeholder*='Enter AST-2026']");
    await scanInput.fill("AST-2026-01043"); // Pending attendee Aanya Sharma
    await page.locator("button:has-text('Validate & Admit Attendee')").click();

    // Success check-in banner
    await expect(page.locator("text=Check-in Confirmed")).toBeVisible({ timeout: 5000 });

    // Re-scan same ticket -> must reject as DUPLICATE
    await scanInput.fill("AST-2026-01043");
    await page.locator("button:has-text('Validate & Admit Attendee')").click();
    await expect(page.locator("text=DUPLICATE SCAN")).toBeVisible({ timeout: 5000 });
  });

  test("8. Admin Tabs (Roster, Sessions, Metrics)", async ({ page }) => {
    await page.goto(`${BASE_URL}/admin`);

    // Switch to Attendee Roster
    await page.locator("button:has-text('Attendee Roster')").click();
    await expect(page.locator("text=Export Official CSV")).toBeVisible();
    await expect(page.locator("text=Saksham Aggarwal")).toBeVisible();

    // Switch to Session Management
    await page.locator("button:has-text('Session Management')").click();
    await expect(page.locator("text=Society Observational Sessions")).toBeVisible();
    await expect(page.locator("text=Draft New Session")).toBeVisible();

    // Switch to Observatory Metrics
    await page.locator("button:has-text('Observatory Metrics')").click();
    await expect(page.locator("text=Capacity Utilization")).toBeVisible();
    await expect(page.locator("text=Zero-Oversell Rate")).toBeVisible();
  });

  test("9. Responsive Mobile Viewport & Drawer Menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 }); // iPhone X/12
    await page.goto(`${BASE_URL}/`);

    // Mobile toggle button
    const mobileToggle = page.locator("button[aria-label='Toggle navigation menu']");
    await expect(mobileToggle).toBeVisible();
    await mobileToggle.click();

    // Drawer links visible
    await expect(page.locator("text=Join Society (@thapar.edu)")).toBeVisible();
  });
});
