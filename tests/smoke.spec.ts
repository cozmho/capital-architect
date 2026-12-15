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
    let capturedIdempotencyKey: string | undefined;

    await page.route("**/api/checkout", async (route) => {
      const req = route.request();
      capturedBody = req.postDataJSON() as Record<string, unknown>;
      capturedIdempotencyKey = req.headers()["idempotency-key"];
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

    await expect(page).toHaveURL(
      /\/assess\/results\/prelaunch\?payment=success&session_id=cs_smoke_prelaunch/
    );
    await expect(page.getByText("Payment Confirmed")).toBeVisible();
    expect(capturedIdempotencyKey).toBeTruthy();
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

  test("Auth pages load and legacy dashboard/membership routes redirect to /assess", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    await expect(page).toHaveURL(/\/sign-in/);

    await page.goto("/sign-up");
    await expect(page).toHaveURL(/\/sign-up/);

    await page.goto("/membership");
    await expect(page).toHaveURL(/\/assess/);

    await page.goto("/dashboard/admin/scoring");
    await expect(page).toHaveURL(/\/assess/);
  });

  test("Signed-in Clerk identity respects /dashboard/admin redirect", async ({
    page,
  }) => {
    test.skip(
      !process.env.CLERK_TESTING_TOKEN || !process.env.TEST_USER_EMAIL,
      "CLERK_TESTING_TOKEN and TEST_USER_EMAIL are required for Clerk test sign-in"
    );

    await page.goto("/");
    await clerk.signIn({ page, emailAddress: process.env.TEST_USER_EMAIL! });

    await page.goto("/dashboard/admin/scoring");
    await expect(page).toHaveURL(/\/assess/);
  });
});
