import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  AUDIT_PRODUCT,
  resolveAuditCheckoutUrl,
  isSafeAuditRedirect,
  buildStripeCheckoutUrl,
} from "../app/audit/audit-utils";
import { metadata } from "../app/audit/page";

describe("/audit ($497 Business Funding Readiness Audit) specification & copy tests", () => {
  it("exports valid App Router metadata with $497 pricing and canonical title", () => {
    expect(metadata).toBeDefined();
    expect(metadata.title).toContain("Business Funding Readiness Audit");
    expect(metadata.title).toContain("$497");
    expect(metadata.title).toContain("Capital Architect");
    expect(metadata.description).toContain("business funding readiness");
    expect(metadata.description).toContain("lender-sequencing roadmap");
    expect(metadata.description).toContain("90-day");
  });

  it("enforces CROA and regulatory compliance naming standards", () => {
    // Product name must strictly be Business Funding Readiness Audit
    expect(AUDIT_PRODUCT.name).toBe("Business Funding Readiness Audit");
    expect(AUDIT_PRODUCT.priceFormatted).toBe("$497");
    expect(AUDIT_PRODUCT.priceAmount).toBe(497);

    // Disclaimer must contain the mandatory non-advisory disclaimer
    expect(AUDIT_PRODUCT.disclaimer).toContain(
      "Educational estimate, not a lending decision or guarantee."
    );
    expect(AUDIT_PRODUCT.disclaimer).toContain("not a credit repair organization");
    expect(AUDIT_PRODUCT.disclaimer).toContain("lender, broker, or financial advisor");

    // Must NOT market credit repair or bureau disputes as the deliverable
    const deliverablesCombined = AUDIT_PRODUCT.deliverables
      .map((d) => `${d.title} ${d.description}`)
      .join(" ");

    expect(deliverablesCombined.toLowerCase()).not.toContain("credit repair");
    expect(deliverablesCombined.toLowerCase()).not.toContain("dispute filing");
    expect(deliverablesCombined.toLowerCase()).not.toContain("guarantee approval");
  });

  it("includes all 3 required core deliverables in the audit scope", () => {
    const titles = AUDIT_PRODUCT.deliverables.map((d) => d.title);
    expect(titles).toContain("Business Funding Readiness Analysis");
    expect(titles).toContain("Lender-Sequencing Roadmap");
    expect(titles).toContain("90-Day Execution Action Plan");
  });
});

describe("/audit checkout URL resolution and resilient fallback logic", () => {
  const origTierB = process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL;
  const origMembership = process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL;
    delete process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL;
  });

  afterEach(() => {
    if (origTierB !== undefined) process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL = origTierB;
    else delete process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL;

    if (origMembership !== undefined)
      process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL = origMembership;
    else delete process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL;
    vi.restoreAllMocks();
  });

  it("resolves directly to NEXT_PUBLIC_TIER_B_STRIPE_URL when configured", () => {
    process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL =
      "https://buy.stripe.com/test_tier_b_audit_497";
    process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL =
      "https://buy.stripe.com/test_membership_fallback";

    const resolved = resolveAuditCheckoutUrl();
    expect(resolved).toBe("https://buy.stripe.com/test_tier_b_audit_497");
  });

  it("falls back to NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL when TIER_B is unset", () => {
    delete process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL;
    process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL =
      "https://buy.stripe.com/test_membership_fallback";

    const resolved = resolveAuditCheckoutUrl();
    expect(resolved).toBe("https://buy.stripe.com/test_membership_fallback");
  });

  it("gracefully falls back to /assess when neither Stripe env var is configured", () => {
    delete process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL;
    delete process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL;

    const resolved = resolveAuditCheckoutUrl();
    expect(resolved).toBe("/assess");
  });

  it("allows custom fallbackUrl override without throwing", () => {
    const custom = resolveAuditCheckoutUrl({
      tierBUrl: null,
      membershipUrl: null,
      fallbackUrl: "/intake",
    });
    expect(custom).toBe("/intake");
  });

  it("safely appends prefilled_email and client_reference_id to external Stripe URLs", () => {
    const stripeUrl = "https://buy.stripe.com/test_123";
    const built = buildStripeCheckoutUrl(stripeUrl, {
      email: "founder@acme.com",
      leadId: "lead_456",
    });

    expect(built).toContain("https://buy.stripe.com/test_123?");
    expect(built).toContain("prefilled_email=founder%40acme.com");
    expect(built).toContain("client_reference_id=lead_456");
  });

  it("leaves internal or mailto fallback URLs unmodified", () => {
    expect(
      buildStripeCheckoutUrl("/assess", { email: "test@example.com" })
    ).toBe("/assess");

    expect(
      buildStripeCheckoutUrl("mailto:support@capitalarchitect.tech", {
        email: "test@example.com",
      })
    ).toBe("mailto:support@capitalarchitect.tech");
  });

  it("validates redirect safety and blocks javascript:/protocol-relative URLs", () => {
    expect(isSafeAuditRedirect("https://buy.stripe.com/123")).toBe(true);
    expect(isSafeAuditRedirect("/assess")).toBe(true);
    expect(isSafeAuditRedirect("mailto:support@capitalarchitect.tech")).toBe(true);
    expect(isSafeAuditRedirect("//attacker.com")).toBe(false);
    expect(isSafeAuditRedirect("javascript:alert(1)")).toBe(false);
    expect(isSafeAuditRedirect("")).toBe(false);
    expect(isSafeAuditRedirect(null)).toBe(false);
    expect(isSafeAuditRedirect(undefined)).toBe(false);
  });
});
