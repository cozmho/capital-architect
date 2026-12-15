import { test, expect, type Page } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";

async function chooseRadio(page: Page, field: string, value: string) {
  await page
    .locator(`label.radio-option:has(input[name="${field}"][value="${value}"])`)
    .click();
}

async function clickContinue(page: Page) {
  const btn = page.getByRole("button", { name: "Continue to the next step" });
  await expect(btn).toBeEnabled();
  await btn.click();
}

type BusinessProfile = "tier-a" | "tier-b" | "tier-c";

async function completeBusinessAssessment(
  page: Page,
  profile: BusinessProfile
) {
  const email = `e2e-${profile}-${Date.now()}@example.com`;
  await page.goto("/assess");
  await page.getByRole("button", { name: /I have a business/i }).click();

  // Step 1: Business & Contact
  await page.locator("#intake-fullName").fill("E2E Test User");
  await page.locator("#intake-email").fill(email);
  await page.locator("#intake-phone").fill("5551234567");
  await page.locator("#intake-businessName").fill("E2E Capital LLC");
  await page
    .locator("#intake-businessType")
    .selectOption(
      profile === "tier-a"
        ? "s-corp"
        : profile === "tier-b"
          ? "llc"
          : "not-formed"
    );
  await page
    .locator("#intake-revenueRange")
    .selectOption(
      profile === "tier-a"
        ? "1m+"
        : profile === "tier-b"
          ? "50k-150k"
          : "under-50k"
    );
  await page
    .locator("#intake-monthlyRevenue")
    .selectOption(
      profile === "tier-a"
        ? "50k+"
        : profile === "tier-b"
          ? "5k-15k"
          : "under-5k"
    );
  await page.locator("#intake-businessGoal").selectOption("working-capital");
  await clickContinue(page);

  // Step 2: Credit Profile
  await page
    .locator("#intake-creditScoreRange")
    .selectOption(
      profile === "tier-a"
        ? "750+"
        : profile === "tier-b"
          ? "650-699"
          : "below-600"
    );
  await chooseRadio(
    page,
    "hasMetro2Errors",
    profile === "tier-c" ? "yes" : "no"
  );
  await page
    .locator("#intake-hardInquiries")
    .selectOption(
      profile === "tier-a" ? "0" : profile === "tier-b" ? "1-2" : "6-10"
    );
  await chooseRadio(page, "hasCollections", profile === "tier-c" ? "yes" : "no");
  await chooseRadio(page, "hasBankruptcy", "no");
  await chooseRadio(
    page,
    "isAuthorizedUser",
    profile === "tier-a" ? "yes" : "no"
  );
  await page
    .locator("#intake-oldestAccountAge")
    .selectOption(
      profile === "tier-a" ? "10+" : profile === "tier-b" ? "3-7" : "1-3"
    );
  await page
    .locator("#intake-creditUtilization")
    .selectOption(
      profile === "tier-a"
        ? "under-10"
        : profile === "tier-b"
          ? "10-30"
          : "over-75"
    );
  await clickContinue(page);

  // Step 3: Entity & Structure
  await page
    .locator("#intake-businessAge")
    .selectOption(
      profile === "tier-a" ? "5+" : profile === "tier-b" ? "1-2" : "less-than-1"
    );
  await chooseRadio(page, "hasBusinessBank", profile === "tier-c" ? "no" : "yes");
  await chooseRadio(page, "hasEIN", profile === "tier-c" ? "no" : "yes");
  await page
    .locator("#intake-existingBusinessCredit")
    .selectOption(profile === "tier-a" ? "multiple" : "none");
  await chooseRadio(page, "deniedFunding", profile === "tier-c" ? "yes" : "no");
  await chooseRadio(page, "hasDUNS", profile === "tier-a" ? "yes" : "no");
  await page
    .locator("#intake-addressType")
    .selectOption(profile === "tier-a" ? "commercial" : "home");
  await chooseRadio(
    page,
    "hasOpenBusinessLoans",
    profile === "tier-a" ? "yes" : "no"
  );
  await chooseRadio(
    page,
    "hasFiledBusinessTaxes",
    profile === "tier-a" ? "yes" : "no"
  );
  await clickContinue(page);

  // Step 4: Goals & Timeline
  await page.locator("#intake-capitalTarget").selectOption("150k-500k");
  await page.locator("#intake-fundingTimeline").selectOption("30-60");
  await chooseRadio(page, "workedWithCompanyBefore", "no");

  await page.getByRole("button", { name: /Get Your Verdic/i }).click();
  return email;
}

async function completePreBusinessPrelaunchAssessment(page: Page) {
  const email = `e2e-prelaunch-${Date.now()}@example.com`;
  await page.goto("/assess");
  await page.getByRole("button", { name: /I'm pre-business/i }).click();

  // Step 1: About You
  await page.locator("#intake-fullName").fill("E2E PreLaunch User");
  await page.locator("#intake-email").fill(email);
  await page.locator("#intake-buildingToward").selectOption("credit-first");
  await clickContinue(page);

  // Step 2: Personal Credit Profile (scores < 55 -> Tier C /prelaunch)
  await page.locator("#intake-creditScoreRange").selectOption("below-600");
  await chooseRadio(page, "hasMetro2Errors", "yes");
  await page.locator("#intake-hardInquiries").selectOption("6-10");
  await chooseRadio(page, "hasCollections", "yes");
  await chooseRadio(page, "hasBankruptcy", "no");
  await page.locator("#intake-oldestAccountAge").selectOption("less-1");
  await page.locator("#intake-creditUtilization").selectOption("over-75");
  await chooseRadio(page, "isAuthorizedUser", "no");
  await clickContinue(page);

  // Step 3: Readiness
  await chooseRadio(page, "hasEIN", "no");
  await chooseRadio(page, "hasBusinessBank", "no");
  await chooseRadio(page, "hasBusinessName", "no");
  await page.locator("#intake-capitalTarget").selectOption("under-25k");

  await page.getByRole("button", { name: /Get Your Verdic/i }).click();
  return email;
}

test.describe("Capital Architect smoke tests", () => {
  test("Business Tier A redirects to ready page", async ({ page }) => {
    await completeBusinessAssessment(page, "tier-a");

    await expect(page).toHaveURL(/\/assess\/results\/ready$/, {
      timeout: 20_000,
    });
    await expect(
      page.getByRole("link", { name: "Book Your Strategy Call" })
    ).toBeVisible();
  });

  test("Business Tier B redirects to prep page", async ({ page }) => {
    await completeBusinessAssessment(page, "tier-b");

    await expect(page).toHaveURL(/\/assess\/results\/prep$/, {
      timeout: 20_000,
    });
    await expect(
      page.getByRole("button", {
        name: /Start Your Funding Readiness Intensive — \$1,500/i,
      })
    ).toBeVisible();
  });

  test("Business Tier C redirects to repair page", async ({ page }) => {
    await completeBusinessAssessment(page, "tier-c");

    await expect(page).toHaveURL(/\/assess\/results\/repair$/, {
      timeout: 20_000,
    });
    await expect(
      page.getByRole("button", { name: /Get the DIY Credit Repair Guide/i })
    ).toBeVisible();
  });

  test("Pre-Business Tier C redirects to prelaunch and CheckoutButton forwards prelaunch contract", async ({
    page,
  }) => {
    const email = await completePreBusinessPrelaunchAssessment(page);

    await expect(page).toHaveURL(/\/assess\/results\/prelaunch$/, {
      timeout: 20_000,
    });
    await expect(
      page.getByText(/Pre-Launch — Build the Foundation/i)
    ).toBeVisible();

    let capturedBody: Record<string, unknown> | null = null;
    const capturedKeys: string[] = [];

    await page.route("**/api/checkout", async (route) => {
      const req = route.request();
      capturedBody = req.postDataJSON() as Record<string, unknown>;
      const key = req.headers()["idempotency-key"];
      if (key) capturedKeys.push(key);

      if (capturedKeys.length === 1) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Temporary gateway error" }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          url: "/assess/results/prelaunch?payment=success&session_id=cs_smoke_prelaunch",
          sessionId: "cs_smoke_prelaunch",
        }),
      });
    });

    const checkoutBtn = page.getByRole("button", {
      name: /Unlock Your Funding Roadmap — \$350/i,
    });
    await expect(checkoutBtn).toBeVisible();
    await checkoutBtn.click();
    await expect(page.locator('p[role="alert"]')).toContainText(
      "Temporary gateway error"
    );

    await checkoutBtn.click();

    await expect(page).toHaveURL(
      /\/assess\/results\/prelaunch\?payment=success&session_id=cs_smoke_prelaunch/
    );
    await expect(page.getByText("Payment Confirmed")).toBeVisible();
    expect(capturedKeys).toHaveLength(2);
    expect(capturedKeys[0]).toBeTruthy();
    expect(capturedKeys[1]).toBe(capturedKeys[0]);
    expect(capturedBody).toMatchObject({
      email,
      tier: "C",
      path: "pre-business",
      productType: "roadmap",
    });
  });

  test("Prelaunch cancelled state renders recovery notice and email prompt submits checkout", async ({
    page,
  }) => {
    await page.goto("/assess/results/prelaunch?payment=cancelled");

    await expect(
      page.getByText(/Checkout was cancelled\. Your results remain saved/i)
    ).toBeVisible();

    let capturedBody: Record<string, unknown> | null = null;
    await page.route("**/api/checkout", async (route) => {
      capturedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          url: "/assess/results/prelaunch?payment=success&session_id=cs_smoke_manual",
          sessionId: "cs_smoke_manual",
        }),
      });
    });

    await page
      .getByRole("button", { name: /Unlock Your Funding Roadmap — \$350/i })
      .click();
    await page
      .locator("#checkout-email-roadmap")
      .fill("manual-prelaunch@example.com");
    await page
      .getByRole("button", { name: /Unlock Your Funding Roadmap — \$350/i })
      .click();

    await expect(page).toHaveURL(
      /\/assess\/results\/prelaunch\?payment=success&session_id=cs_smoke_manual/
    );
    expect(capturedBody).toMatchObject({
      email: "manual-prelaunch@example.com",
      tier: "C",
      path: "pre-business",
      productType: "roadmap",
    });
  });

  test("Checkout API enforces validation or 503 unconfigured fallback", async ({
    request,
  }) => {
    const res = await request.post("/api/checkout", {
      data: { email: "invalid-email", productType: "unknown" },
    });

    expect([400, 503]).toContain(res.status());
    const payload = (await res.json()) as { error?: string };
    expect(typeof payload.error).toBe("string");
    if (res.status() === 503) {
      expect(payload.error).toBe("Stripe not configured");
    }
  });

  test("Auth pages load, signed-out nav hides Dashboard, and Clerk middleware protects dashboard", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator('a[href^="/dashboard"]')).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.locator("#mobile-nav-drawer")).toBeVisible();
    await expect(page.locator('a[href^="/dashboard"]')).toHaveCount(0);

    await page.goto("/sign-in");
    await expect(page).toHaveURL(/\/sign-in/);

    await page.goto("/sign-up");
    await expect(page).toHaveURL(/\/sign-up/);

    await page.goto("/membership");
    await expect(page).toHaveURL(/\/assess/);

    const hasClerkKeys = Boolean(
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
        process.env.CLERK_SECRET_KEY &&
        !/x{8,}/i.test(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
        !/x{8,}/i.test(process.env.CLERK_SECRET_KEY)
    );
    if (hasClerkKeys) {
      await page.goto("/dashboard/admin/scoring");
      await expect(page).toHaveURL(/\/sign-in/);
    }
  });

  test("Signed-in Clerk identity sees Dashboard in desktop/mobile nav and respects middleware.ts role access", async ({
    page,
  }) => {
    test.skip(
      !process.env.CLERK_TESTING_TOKEN || !process.env.TEST_USER_EMAIL,
      "CLERK_TESTING_TOKEN and TEST_USER_EMAIL are required for Clerk test sign-in"
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: process.env.TEST_USER_EMAIL! });

    await expect(
      page.locator("nav .nav-links").getByRole("link", { name: "Dashboard" })
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(
      page.locator("#mobile-nav-drawer").getByRole("link", { name: "Dashboard" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Close navigation menu" }).click();
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/dashboard/admin/scoring");

    if (process.env.TEST_USER_IS_ADMIN === "true") {
      await expect(page).toHaveURL(/\/dashboard\/admin\/scoring$/);
      await expect(
        page.getByRole("heading", { name: "God-Mode Dashboard" })
      ).toBeVisible();
    } else {
      await expect(page).toHaveURL((url) =>
        ["/", "/dashboard/closer", "/dashboard/setter"].includes(url.pathname)
      );
    }
  });

  test("Public routes have no horizontal overflow at 390px and 1440px", async ({
    page,
  }) => {
    const routes = [
      "/",
      "/assess",
      "/verdic",
      "/pricing",
      "/education",
      "/partners",
      "/about",
      "/faq",
      "/blog",
      "/solutions/business-credit",
      "/solutions/funding",
      "/solutions/diy-audit",
      "/solutions/expedite",
      "/policies/privacy",
      "/policies/terms",
      "/policies/cookies",
      "/assess/results/ready",
      "/assess/results/prep",
      "/assess/results/repair",
      "/assess/results/prelaunch",
    ];

    async function assertNoOverflow(route: string, width: number) {
      await page.evaluate(() => document.fonts?.ready);
      const result = await page.evaluate(() => {
        window.scrollTo(100, 0);
        const scrollX = window.scrollX;
        const innerWidth = window.innerWidth;
        const docScrollWidth = document.documentElement.scrollWidth;
        const bodyScrollWidth = document.body.scrollWidth;

        const offenders: Array<{ tag: string; cls: string; right: number; left: number }> = [];
        const elements = document.querySelectorAll("body *");
        for (const el of elements) {
          const style = window.getComputedStyle(el);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            parseFloat(style.opacity) === 0
          ) {
            continue;
          }
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;

          let hiddenOrClippedByAncestor = false;
          let parent: Element | null = el.parentElement;
          while (
            parent &&
            parent !== document.body &&
            parent !== document.documentElement
          ) {
            const pStyle = window.getComputedStyle(parent);
            if (
              pStyle.display === "none" ||
              pStyle.visibility === "hidden" ||
              parseFloat(pStyle.opacity) === 0 ||
              pStyle.overflowX === "hidden" ||
              pStyle.overflowX === "clip" ||
              pStyle.overflowX === "auto" ||
              pStyle.overflowX === "scroll"
            ) {
              hiddenOrClippedByAncestor = true;
              break;
            }
            parent = parent.parentElement;
          }
          if (hiddenOrClippedByAncestor) continue;

          if (rect.right > innerWidth + 1 || rect.left < -1) {
            offenders.push({
              tag: el.tagName.toLowerCase(),
              cls: typeof el.className === "string" ? el.className : "",
              right: Math.round(rect.right),
              left: Math.round(rect.left),
            });
          }
        }

        return { scrollX, innerWidth, docScrollWidth, bodyScrollWidth, offenders: offenders.slice(0, 5) };
      });

      expect(
        result.scrollX,
        `${route} @ ${width}px scrolled horizontally (scrollX=${result.scrollX})`
      ).toBe(0);
      expect(
        result.docScrollWidth,
        `${route} @ ${width}px docScrollWidth=${result.docScrollWidth} > innerWidth=${result.innerWidth}`
      ).toBeLessThanOrEqual(result.innerWidth);
      expect(
        result.bodyScrollWidth,
        `${route} @ ${width}px bodyScrollWidth=${result.bodyScrollWidth} > innerWidth=${result.innerWidth}`
      ).toBeLessThanOrEqual(result.innerWidth);
      expect(
        result.offenders,
        `${route} @ ${width}px had overflowing elements: ${JSON.stringify(result.offenders)}`
      ).toEqual([]);
    }

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const route of routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await expect(page.locator("nav")).toBeVisible();
        await assertNoOverflow(route, width);
      }
    }

    // Also verify mobile nav drawer open state does not overflow at 390px
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.locator("#mobile-nav-drawer")).toBeVisible();
    await assertNoOverflow("/ (mobile menu open)", 390);
  });

  test("Internal navigation links and Next.js prefetches do not return 404", async ({
    page,
    baseURL,
  }) => {
    const notFoundUrls: Array<{ url: string; status: number }> = [];
    const expectedOrigin = new URL(
      baseURL || process.env.BASE_URL || "http://localhost:3000"
    ).origin;

    page.on("response", (response) => {
      try {
        const resUrl = new URL(response.url());
        if (resUrl.origin === expectedOrigin && response.status() === 404) {
          notFoundUrls.push({ url: response.url(), status: response.status() });
        }
      } catch {
        // ignore non-HTTP URLs
      }
    });

    // Desktop home + scroll to footer to trigger Next.js <Link> prefetches
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "load" });
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    // Mobile drawer open to trigger mobile <Link> prefetches
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.locator("#mobile-nav-drawer")).toBeVisible();
    await page.waitForTimeout(300);

    const internalPaths = await page.evaluate(() => {
      const paths = new Set<string>();
      for (const anchor of document.querySelectorAll("a[href]")) {
        const href = anchor.getAttribute("href");
        if (!href || !href.startsWith("/") || href.startsWith("//")) continue;
        paths.add(href.split("#")[0] || "/");
      }
      return Array.from(paths);
    });

    expect(internalPaths.length).toBeGreaterThan(0);

    for (const path of internalPaths) {
      const res = await page.request.get(path);
      expect(res.status(), `Internal link ${path} returned ${res.status()}`).not.toBe(404);
      expect(res.status(), `Internal link ${path} returned ${res.status()}`).toBeLessThan(400);
    }

    // Real client-side <Link> navigation checks (desktop nav, footer policy, mobile drawer)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "load" });
    await page.locator("nav .nav-links").getByRole("link", { name: "Verdic" }).click();
    await expect(page).toHaveURL(/\/verdic$/);

    await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/policies\/privacy$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await page.locator("#mobile-nav-drawer").getByRole("link", { name: "Blog" }).click();
    await expect(page).toHaveURL(/\/blog$/);

    expect(
      notFoundUrls,
      `404 responses detected during navigation/prefetch: ${JSON.stringify(notFoundUrls)}`
    ).toEqual([]);
  });
});
