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
});
