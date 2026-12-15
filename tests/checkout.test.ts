import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

interface MockCheckoutLead {
  id: string;
  email: string | null;
  businessName: string;
  tier: string;
  path: string | null;
  source: string;
  paymentStatus: string | null;
  createdAt: Date;
}

describe("lib/stripe client initialization", () => {
  const origKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    if (origKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = origKey;
    vi.restoreAllMocks();
  });

  it("returns null when STRIPE_SECRET_KEY is unset or whitespace and initializes SDK without invalid 2025-01-27 apiVersion", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const stripeMod1 = await import("../lib/stripe");
    expect(stripeMod1.getStripe()).toBeNull();

    process.env.STRIPE_SECRET_KEY = "   ";
    expect(stripeMod1.getStripe()).toBeNull();

    process.env.STRIPE_SECRET_KEY = "sk_test_valid_123";
    const client = stripeMod1.getStripe();
    expect(client).not.toBeNull();
    // Ensure we did not override with the broken un-suffixed '2025-01-27' apiVersion
    const config = (client as unknown as { _api?: { version?: string } })?._api;
    expect(config?.version).not.toBe("2025-01-27");
  });
});

describe("POST /api/checkout route handler", () => {
  let mockLeads: MockCheckoutLead[];
  let createCalls: Array<{
    params: Record<string, unknown>;
    options?: Record<string, unknown>;
  }>;
  let mockStripeEnabled: boolean;

  const origStripeKey = process.env.STRIPE_SECRET_KEY;
  const origDatabaseUrl = process.env.DATABASE_URL;
  const origBaseUrl = process.env.NEXT_PUBLIC_BASE_URL;

  beforeEach(() => {
    vi.resetModules();
    mockLeads = [];
    createCalls = [];
    mockStripeEnabled = true;
    process.env.STRIPE_SECRET_KEY = "sk_test_checkout";
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/db";
    process.env.NEXT_PUBLIC_BASE_URL = "https://capitalarchitect.tech/";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (origStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = origStripeKey;
    if (origDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = origDatabaseUrl;
    if (origBaseUrl === undefined) delete process.env.NEXT_PUBLIC_BASE_URL;
    else process.env.NEXT_PUBLIC_BASE_URL = origBaseUrl;
  });

  async function postCheckout(
    rawBody: string,
    headers: Record<string, string> = {}
  ) {
    vi.doMock("@/lib/email-templates", async () => {
      return await import("../lib/email-templates");
    });

    vi.doMock("@/lib/stripe", () => ({
      getStripe: () =>
        mockStripeEnabled
          ? {
              checkout: {
                sessions: {
                  create: async (
                    params: Record<string, unknown>,
                    options?: Record<string, unknown>
                  ) => {
                    createCalls.push({ params, options });
                    return {
                      id: "cs_test_123",
                      url: "https://checkout.stripe.com/c/pay/cs_test_123",
                    };
                  },
                },
              },
            }
          : null,
    }));

    vi.doMock("@/lib/prisma", () => ({
      getPrismaClient: () => ({
        lead: {
          findUnique: async ({ where }: { where: { id: string } }) =>
            mockLeads.find((l) => l.id === where.id) ?? null,
          findFirst: async ({ where }: { where: Record<string, unknown> }) => {
            const emailFilter = where.email as { equals?: string } | undefined;
            const targetEmail = emailFilter?.equals?.toLowerCase();
            const sourceFilter = where.source as { not?: string } | undefined;
            const matched = mockLeads.filter((l) => {
              if (targetEmail && l.email?.toLowerCase() !== targetEmail)
                return false;
              if (sourceFilter?.not && l.source === sourceFilter.not)
                return false;
              if (Array.isArray(where.OR)) {
                const orMatches = where.OR.some((branch: Record<string, unknown>) =>
                  l.paymentStatus === branch.paymentStatus
                );
                if (!orMatches) return false;
              }
              return true;
            });
            matched.sort(
              (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
            );
            return matched[0] ?? null;
          },
        },
      }),
    }));

    const { POST } = await import("../app/api/checkout/route");
    const req = new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: rawBody,
    });
    return POST(req);
  }

  it("returns 503 when Stripe is not configured", async () => {
    mockStripeEnabled = false;
    const res = await postCheckout(
      JSON.stringify({ email: "a@b.com", productType: "intensive" })
    );
    expect(res.status).toBe(503);
    expect(createCalls).toHaveLength(0);
  });

  it("returns 400 on malformed JSON, non-object body, invalid email, invalid tier, or invalid leadId", async () => {
    expect((await postCheckout("{bad")).status).toBe(400);
    expect((await postCheckout("[]")).status).toBe(400);
    expect(
      (
        await postCheckout(
          JSON.stringify({ email: "not-an-email", productType: "intensive" })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postCheckout(
          JSON.stringify({
            email: "user@test.com",
            productType: "intensive",
            tier: "Z",
          })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postCheckout(
          JSON.stringify({
            email: "user@test.com",
            productType: "intensive",
            leadId: "bad lead id!",
          })
        )
      ).status
    ).toBe(400);
    expect(createCalls).toHaveLength(0);
  });

  it("rejects with 403 when leadId belongs to a different email", async () => {
    mockLeads.push({
      id: "lead_victim",
      email: "victim@company.com",
      businessName: "Victim LLC",
      tier: "B",
      path: "business",
      source: "verdic_intake",
      paymentStatus: null,
      createdAt: new Date(),
    });

    const res = await postCheckout(
      JSON.stringify({
        email: "attacker@evil.com",
        leadId: "lead_victim",
        productType: "repair_kit",
      })
    );

    expect(res.status).toBe(403);
    expect(createCalls).toHaveLength(0);
  });

  it("creates Hosted Checkout session with normalized email, client_reference_id, payment_intent_data metadata, prelaunch return route, and idempotencyKey", async () => {
    mockLeads.push({
      id: "lead_pre_1",
      email: "founder@prelaunch.io",
      businessName: "Pre-Business",
      tier: "C",
      path: "pre-business",
      source: "verdic_intake",
      paymentStatus: null,
      createdAt: new Date(),
    });

    const res = await postCheckout(
      JSON.stringify({
        email: "  FOUNDER@PreLaunch.IO ",
        leadId: "lead_pre_1",
        tier: "c",
        productType: "roadmap",
      }),
      { "Idempotency-Key": "idem_chk_1" }
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string; sessionId: string };
    expect(json.url).toBe("https://checkout.stripe.com/c/pay/cs_test_123");
    expect(json.sessionId).toBe("cs_test_123");

    expect(createCalls).toHaveLength(1);
    const call = createCalls[0];
    expect(call.options).toEqual({ idempotencyKey: "idem_chk_1" });
    expect(call.params.customer_email).toBe("founder@prelaunch.io");
    expect(call.params.client_reference_id).toBe("lead_pre_1");
    expect(call.params.metadata).toEqual({
      leadId: "lead_pre_1",
      tier: "C",
      productType: "roadmap",
      businessName: "Pre-Business",
    });
    expect(call.params.payment_intent_data).toEqual({
      metadata: {
        leadId: "lead_pre_1",
        email: "founder@prelaunch.io",
        tier: "C",
        productType: "roadmap",
      },
    });
    expect(call.params.success_url).toBe(
      "https://capitalarchitect.tech/assess/results/prelaunch?payment=success&session_id={CHECKOUT_SESSION_ID}"
    );
    expect(call.params.cancel_url).toBe(
      "https://capitalarchitect.tech/assess/results/prelaunch?payment=cancelled"
    );
  });

  it("drops stale nonexistent leadId and resolves matching unpaid non-magnet lead by email", async () => {
    mockLeads.push(
      {
        id: "lead_real_scored",
        email: "owner@biz.com",
        businessName: "Biz LLC",
        tier: "B",
        path: "business",
        source: "verdic_intake",
        paymentStatus: null,
        createdAt: new Date(1_700_000_001_000),
      },
      {
        id: "lead_magnet_only",
        email: "owner@biz.com",
        businessName: "TBD",
        tier: "B",
        path: null,
        source: "lead_magnet_blueprint",
        paymentStatus: null,
        createdAt: new Date(1_700_000_002_000),
      }
    );

    const res = await postCheckout(
      JSON.stringify({
        email: "owner@biz.com",
        leadId: "lead_deleted_stale",
        productType: "intensive",
      })
    );

    expect(res.status).toBe(200);
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0].params.client_reference_id).toBe("lead_real_scored");
    expect(createCalls[0].params.metadata).toEqual({
      leadId: "lead_real_scored",
      tier: "B",
      productType: "intensive",
      businessName: "Biz LLC",
    });
  });

  it("enforces canonical product pricing and tier/path return URLs aligned with stripe-webhook and resolveResultsRoute", async () => {
    const cases: Array<{
      productType: "intensive" | "roadmap" | "repair_kit";
      tier?: string;
      path?: string;
      expectedAmount: number;
      expectedName: string;
      expectedTier: "A" | "B" | "C";
      expectedRoute: "ready" | "prep" | "repair" | "prelaunch";
      expectedWebhookStatus: string;
    }> = [
      {
        productType: "intensive",
        tier: "A",
        path: "business",
        expectedAmount: 150000,
        expectedName: "Funding Readiness Intensive",
        expectedTier: "A",
        expectedRoute: "ready",
        expectedWebhookStatus: "PAID_INTENSIVE",
      },
      {
        productType: "intensive",
        tier: "B",
        path: "business",
        expectedAmount: 150000,
        expectedName: "Funding Readiness Intensive",
        expectedTier: "B",
        expectedRoute: "prep",
        expectedWebhookStatus: "PAID_INTENSIVE",
      },
      {
        productType: "intensive",
        tier: "B",
        path: "pre-business",
        expectedAmount: 150000,
        expectedName: "Funding Readiness Intensive",
        expectedTier: "B",
        expectedRoute: "prep",
        expectedWebhookStatus: "PAID_INTENSIVE",
      },
      {
        productType: "repair_kit",
        tier: "C",
        path: "business",
        expectedAmount: 4700,
        expectedName: "DIY Credit Repair Guide",
        expectedTier: "C",
        expectedRoute: "repair",
        expectedWebhookStatus: "PAID_REPAIR_KIT",
      },
      {
        productType: "roadmap",
        path: "pre-business",
        expectedAmount: 35000,
        expectedName: "Funding Roadmap",
        expectedTier: "C",
        expectedRoute: "prelaunch",
        expectedWebhookStatus: "PAID_ROADMAP",
      },
      {
        productType: "repair_kit",
        expectedAmount: 4700,
        expectedName: "DIY Credit Repair Guide",
        expectedTier: "C",
        expectedRoute: "repair",
        expectedWebhookStatus: "PAID_REPAIR_KIT",
      },
    ];

    const { resolveProductAndStatus, resolveTier } = await import(
      "../lib/stripe-webhook"
    );
    const { resolveResultsRoute } = await import("../lib/email-templates");

    for (const c of cases) {
      createCalls.length = 0;
      const res = await postCheckout(
        JSON.stringify({
          email: "buyer@example.com",
          productType: c.productType,
          ...(c.tier ? { tier: c.tier } : {}),
          ...(c.path ? { path: c.path } : {}),
        })
      );

      expect(res.status).toBe(200);
      expect(createCalls).toHaveLength(1);
      const params = createCalls[0].params;
      const lineItems = params.line_items as Array<{
        price_data: {
          currency: string;
          unit_amount: number;
          product_data: { name: string };
        };
        quantity: number;
      }>;
      expect(lineItems).toHaveLength(1);
      expect(lineItems[0].price_data.currency).toBe("usd");
      expect(lineItems[0].price_data.unit_amount).toBe(c.expectedAmount);
      expect(lineItems[0].price_data.product_data.name).toBe(c.expectedName);
      expect(lineItems[0].quantity).toBe(1);

      const metadata = params.metadata as Record<string, string>;
      expect(metadata).toEqual({
        leadId: "",
        tier: c.expectedTier,
        productType: c.productType,
      });

      const piData = params.payment_intent_data as {
        metadata: Record<string, string>;
      };
      expect(piData.metadata).toEqual({
        leadId: "",
        email: "buyer@example.com",
        tier: c.expectedTier,
        productType: c.productType,
      });

      expect(resolveResultsRoute(c.expectedTier, c.path)).toBe(
        c.expectedRoute
      );
      expect(params.success_url).toBe(
        `https://capitalarchitect.tech/assess/results/${c.expectedRoute}?payment=success&session_id={CHECKOUT_SESSION_ID}`
      );
      expect(params.cancel_url).toBe(
        `https://capitalarchitect.tech/assess/results/${c.expectedRoute}?payment=cancelled`
      );

      expect(
        resolveProductAndStatus(metadata, lineItems[0].price_data.unit_amount)
      ).toEqual({
        productType: c.productType,
        status: c.expectedWebhookStatus,
      });
      expect(resolveTier(metadata.tier, c.productType)).toBe(c.expectedTier);
    }
  });

  it("validates productType, path, and idempotencyKey and forwards body.idempotencyKey when header is omitted", async () => {
    expect(
      (
        await postCheckout(
          JSON.stringify({ email: "a@b.com", productType: "unknown" })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postCheckout(
          JSON.stringify({
            email: "a@b.com",
            productType: "roadmap",
            path: "invalid-path",
          })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postCheckout(
          JSON.stringify({
            email: "a@b.com",
            productType: "roadmap",
            idempotencyKey: 12345,
          })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postCheckout(
          JSON.stringify({
            email: "a@b.com",
            productType: "roadmap",
            idempotencyKey: "k".repeat(256),
          })
        )
      ).status
    ).toBe(400);
    expect(createCalls).toHaveLength(0);

    const bodyKeyRes = await postCheckout(
      JSON.stringify({
        email: "a@b.com",
        productType: "roadmap",
        path: "pre-business",
        idempotencyKey: "idem_from_body",
      })
    );
    expect(bodyKeyRes.status).toBe(200);
    expect(createCalls[0].options).toEqual({ idempotencyKey: "idem_from_body" });

    const headerWinsRes = await postCheckout(
      JSON.stringify({
        email: "a@b.com",
        productType: "roadmap",
        path: "pre-business",
        idempotencyKey: "idem_from_body",
      }),
      { "Idempotency-Key": "idem_from_header" }
    );
    expect(headerWinsRes.status).toBe(200);
    expect(createCalls[1].options).toEqual({
      idempotencyKey: "idem_from_header",
    });
  });

  it("returns 502 when Stripe session does not include a redirect URL", async () => {
    vi.doMock("@/lib/email-templates", async () => {
      return await import("../lib/email-templates");
    });
    vi.doMock("@/lib/stripe", () => ({
      getStripe: () => ({
        checkout: {
          sessions: {
            create: async () => ({ id: "cs_no_url", url: null }),
          },
        },
      }),
    }));
    vi.doMock("@/lib/prisma", () => ({
      getPrismaClient: () => ({
        lead: {
          findUnique: async () => null,
          findFirst: async () => null,
        },
      }),
    }));

    const { POST } = await import("../app/api/checkout/route");
    const req = new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "user@example.com",
        productType: "intensive",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(502);
  });
});

describe("CheckoutButton fallback and SSR contract", () => {
  it("handles 503 unconfigured fallback, network error fallback, and unsafe URL rejection", async () => {
    const { isSafeRedirectUrl, resolveCheckoutFallback } = await import(
      "../app/_components/CheckoutButton"
    );

    expect(isSafeRedirectUrl("https://buy.stripe.com/test", false)).toBe(true);
    expect(isSafeRedirectUrl("/assess/results/prelaunch", false)).toBe(true);
    expect(isSafeRedirectUrl("//evil.example.com/phish", true)).toBe(false);
    expect(isSafeRedirectUrl("mailto:support@capitalarchitect.tech", true)).toBe(
      true
    );
    expect(
      isSafeRedirectUrl("mailto:support@capitalarchitect.tech", false)
    ).toBe(false);
    expect(isSafeRedirectUrl("javascript:alert(1)", true)).toBe(false);

    // 503 with mailto or Stripe payment link falls back cleanly
    expect(
      resolveCheckoutFallback({
        status: 503,
        error: "Stripe not configured",
        fallbackUrl: "mailto:support@capitalarchitect.tech?subject=Roadmap",
      })
    ).toEqual({
      redirectUrl: "mailto:support@capitalarchitect.tech?subject=Roadmap",
    });

    expect(
      resolveCheckoutFallback({
        status: 503,
        error: "Stripe not configured",
        fallbackUrl: "https://buy.stripe.com/test_123",
      })
    ).toEqual({
      redirectUrl: "https://buy.stripe.com/test_123",
    });

    // 503 without fallback surfaces error
    expect(
      resolveCheckoutFallback({
        status: 503,
        error: "Stripe not configured",
      })
    ).toEqual({
      errorMessage: "Stripe not configured",
    });

    // Network error does NOT trigger mailto fallback, only HTTPS/relative payment link
    expect(
      resolveCheckoutFallback({
        isNetworkError: true,
        fallbackUrl: "mailto:support@capitalarchitect.tech",
      })
    ).toEqual({
      errorMessage: "Network error starting checkout. Please try again.",
    });

    expect(
      resolveCheckoutFallback({
        isNetworkError: true,
        fallbackUrl: "https://buy.stripe.com/test_123",
      })
    ).toEqual({
      redirectUrl: "https://buy.stripe.com/test_123",
    });
  });

  it("renders CheckoutButton cleanly for server/client hydration", async () => {
    const React = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: CheckoutButton } = await import(
      "../app/_components/CheckoutButton"
    );

    const html = renderToStaticMarkup(
      React.createElement(CheckoutButton, {
        productType: "roadmap",
        defaultTier: "C",
        defaultPath: "pre-business",
        label: "Unlock Your Funding Roadmap — $350",
        className: "btn-primary",
      })
    );

    expect(html).toContain("Unlock Your Funding Roadmap — $350");
  });
});
