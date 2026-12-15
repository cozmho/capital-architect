import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHmac } from "node:crypto";
import Stripe from "stripe";
import { NextRequest } from "next/server";
import {
  normalizeEmail,
  hasStripeNoteToken,
  resolveProductAndStatus,
  resolveTier,
  processStripeWebhookEvent,
  WebhookConcurrencyError,
  type WebhookLeadRecord,
  type WebhookPrismaClient,
} from "../lib/stripe-webhook";

// ============================================================================
// In-Memory Prisma Mock matching Prisma Lead semantics
// ============================================================================
interface MockLead extends WebhookLeadRecord {
  createdAt: Date;
}

function matchesWhere(
  lead: MockLead,
  where: Record<string, unknown>
): boolean {
  for (const [key, cond] of Object.entries(where)) {
    if (key === "OR" && Array.isArray(cond)) {
      const anyMatch = cond.some((branch) =>
        matchesWhere(lead, branch as Record<string, unknown>)
      );
      if (!anyMatch) return false;
      continue;
    }

    const val = (lead as unknown as Record<string, unknown>)[key];

    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }

    if (typeof cond === "object" && cond !== null) {
      const filter = cond as Record<string, unknown>;
      if ("equals" in filter) {
        const expected = filter.equals;
        if (filter.mode === "insensitive") {
          if (
            typeof val !== "string" ||
            typeof expected !== "string" ||
            val.toLowerCase() !== expected.toLowerCase()
          ) {
            return false;
          }
        } else if (val !== expected) {
          return false;
        }
        continue;
      }
      if ("not" in filter) {
        // SQL semantics: NULL != x evaluates to NULL (falsy)
        if (val === null || val === undefined || val === filter.not) {
          return false;
        }
        continue;
      }
      if ("notIn" in filter && Array.isArray(filter.notIn)) {
        if (
          val === null ||
          val === undefined ||
          filter.notIn.includes(val)
        ) {
          return false;
        }
        continue;
      }
      if ("contains" in filter && typeof filter.contains === "string") {
        if (typeof val !== "string" || !val.includes(filter.contains)) {
          return false;
        }
        continue;
      }
    }

    if (val !== cond) return false;
  }
  return true;
}

function createMockPrisma(initialLeads: Partial<MockLead>[] = []) {
  let seq = 1;
  const rows: MockLead[] = initialLeads.map((item) => ({
    id: item.id ?? `lead_${seq++}`,
    email: item.email ?? null,
    businessName: item.businessName ?? "Test Biz",
    ownerName: item.ownerName ?? "Test Owner",
    status: item.status ?? "VERDIC_SCORED",
    tier: item.tier ?? "B",
    source: item.source ?? "verdic_intake",
    notes: item.notes ?? null,
    paidAmount: item.paidAmount ?? null,
    paidAt: item.paidAt ?? null,
    stripeSessionId: item.stripeSessionId ?? null,
    stripeCustomerId: item.stripeCustomerId ?? null,
    paymentStatus: item.paymentStatus ?? null,
    createdAt: item.createdAt ?? new Date(1_700_000_000_000 + seq * 1000),
  }));

  const prisma: WebhookPrismaClient = {
    lead: {
      async findUnique({ where }) {
        if ("id" in where) {
          return rows.find((r) => r.id === where.id) ?? null;
        }
        if ("stripeSessionId" in where) {
          return (
            rows.find((r) => r.stripeSessionId === where.stripeSessionId) ??
            null
          );
        }
        return null;
      },
      async findFirst({ where, orderBy }) {
        const matched = rows.filter((r) => matchesWhere(r, where));
        if (matched.length === 0) return null;
        if (orderBy?.createdAt) {
          matched.sort((a, b) =>
            orderBy.createdAt === "desc"
              ? b.createdAt.getTime() - a.createdAt.getTime()
              : a.createdAt.getTime() - b.createdAt.getTime()
          );
        }
        return matched[0];
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const row of rows) {
          if (matchesWhere(row, where)) {
            if (
              typeof data.stripeSessionId === "string" &&
              rows.some(
                (other) =>
                  other.id !== row.id &&
                  other.stripeSessionId === data.stripeSessionId
              )
            ) {
              const err = new Error("Unique constraint failed") as Error & {
                code: string;
              };
              err.code = "P2002";
              throw err;
            }
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      async create({ data }) {
        if (
          data.stripeSessionId &&
          rows.some((r) => r.stripeSessionId === data.stripeSessionId)
        ) {
          const err = new Error("Unique constraint failed") as Error & {
            code: string;
          };
          err.code = "P2002";
          throw err;
        }
        const created: MockLead = {
          id: `lead_created_${seq++}`,
          email: data.email,
          businessName: data.businessName,
          ownerName: data.ownerName,
          status: data.status,
          tier: data.tier,
          source: data.source,
          notes: data.notes,
          paidAmount: data.paidAmount ?? null,
          paidAt: data.paidAt ?? null,
          stripeSessionId: data.stripeSessionId ?? null,
          stripeCustomerId: data.stripeCustomerId ?? null,
          paymentStatus: data.paymentStatus,
          createdAt: new Date(1_700_000_000_000 + seq * 1000),
        };
        rows.push(created);
        return created;
      },
    },
  };

  return { prisma, rows };
}

function makeEvent(
  id: string,
  type: Stripe.Event["type"],
  object: unknown
): Stripe.Event {
  return {
    id,
    object: "event",
    type,
    data: { object },
  } as unknown as Stripe.Event;
}

// ============================================================================
// Pure Helper Tests
// ============================================================================
describe("Stripe webhook pure helpers", () => {
  it("normalizeEmail trims and lowercases non-empty strings", () => {
    expect(normalizeEmail("  Alice@Company.COM ")).toBe("alice@company.com");
    expect(normalizeEmail("   ")).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
  });

  it("hasStripeNoteToken matches exact tokens without prefix collisions", () => {
    const notes =
      "[Stripe] Payment received. Session: cs_test_1 PI: pi_1 Event: evt_1";
    expect(hasStripeNoteToken(notes, "Session", "cs_test_1")).toBe(true);
    expect(hasStripeNoteToken(notes, "Session", "cs_test_10")).toBe(false);
    expect(hasStripeNoteToken("Session: cs_test_10", "Session", "cs_test_1")).toBe(
      false
    );
    expect(
      hasStripeNoteToken("PartialCharge: ch_1:500 Event: evt_1", "Charge", "ch_1")
    ).toBe(false);
    expect(
      hasStripeNoteToken(
        "[Stripe] Refund processed. Charge: ch_1",
        "Charge",
        "ch_1"
      )
    ).toBe(true);
  });

  it("resolveProductAndStatus honors valid metadata and infers from amount when missing", () => {
    expect(
      resolveProductAndStatus({ productType: "intensive" }, 150000)
    ).toEqual({ productType: "intensive", status: "PAID_INTENSIVE" });

    expect(resolveProductAndStatus(null, 150000)).toEqual({
      productType: "intensive",
      status: "PAID_INTENSIVE",
    });
    expect(resolveProductAndStatus({}, 4700)).toEqual({
      productType: "repair_kit",
      status: "PAID_REPAIR_KIT",
    });
    expect(resolveProductAndStatus({}, 49700)).toEqual({
      productType: "roadmap",
      status: "PAID_ROADMAP",
    });
    expect(resolveProductAndStatus({}, 35000)).toEqual({
      productType: "roadmap",
      status: "PAID_ROADMAP",
    });
    expect(resolveProductAndStatus({ productType: "unknown_sku" }, 9999)).toEqual({
      productType: "unknown_sku",
      status: "PAID_ROADMAP",
    });
    expect(resolveProductAndStatus({ productType: " INTENSIVE " }, 120000)).toEqual({
      productType: "intensive",
      status: "PAID_INTENSIVE",
    });
    expect(resolveProductAndStatus({}, 120000, 150000)).toEqual({
      productType: "intensive",
      status: "PAID_INTENSIVE",
    });
  });

  it("resolveTier validates A/B/C and picks sensible defaults", () => {
    expect(resolveTier(" a ", "intensive")).toBe("A");
    expect(resolveTier("invalid", "repair_kit")).toBe("C");
    expect(resolveTier(undefined, "intensive")).toBe("B");
  });
});

// ============================================================================
// Checkout Session & Async Payment State Machine Tests
// ============================================================================
describe("processStripeWebhookEvent — checkout.session.*", () => {
  it("updates existing lead matched by leadId when payment_status is paid", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_1", email: "founder@acme.com", tier: "B" },
    ]);

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_1", "checkout.session.completed", {
        id: "cs_1",
        payment_status: "paid",
        amount_total: 150000,
        customer: "cus_123",
        payment_intent: "pi_123",
        customer_details: { email: "founder@acme.com", name: "Jane Founder" },
        metadata: { leadId: "lead_1", productType: "intensive", tier: "B" },
      }),
      prisma
    );

    expect(outcome).toEqual({ status: "updated", leadId: "lead_1" });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_INTENSIVE");
    expect(rows[0].paidAmount).toBe(150000);
    expect(rows[0].stripeSessionId).toBe("cs_1");
    expect(rows[0].stripeCustomerId).toBe("cus_123");
    expect(rows[0].notes).toContain("Session: cs_1");
    expect(rows[0].notes).toContain("PI: pi_123");
    expect(rows[0].notes).toContain("Event: evt_1");
  });

  it("falls back to case-insensitive email match when metadata.leadId is stale/missing", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_real", email: "Founder@Acme.COM", tier: "C" },
    ]);

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_2", "checkout.session.completed", {
        id: "cs_2",
        payment_status: "paid",
        amount_total: 4700,
        customer: "cus_456",
        customer_email: "founder@acme.com",
        metadata: { leadId: "lead_deleted", productType: "repair_kit" },
      }),
      prisma
    );

    expect(outcome).toEqual({ status: "updated", leadId: "lead_real" });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_REPAIR_KIT");
  });

  it("creates new lead when none exists and infers productType from amount_total on Payment Links", async () => {
    const { prisma, rows } = createMockPrisma();

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_3", "checkout.session.completed", {
        id: "cs_link_1",
        payment_status: "paid",
        amount_total: 150000,
        customer: { id: "cus_exp" },
        customer_details: { email: "  NewBuyer@Biz.IO ", name: "New Buyer" },
        metadata: {},
      }),
      prisma
    );

    expect(outcome.status).toBe("created");
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe("newbuyer@biz.io");
    expect(rows[0].status).toBe("PAID_INTENSIVE");
    expect(rows[0].stripeCustomerId).toBe("cus_exp");
    expect(rows[0].source).toBe("stripe_checkout");
  });

  it("skips creation instead of creating email-less orphan lead when stale leadId has no email", async () => {
    const { prisma, rows } = createMockPrisma();

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_no_email", "checkout.session.completed", {
        id: "cs_no_email",
        payment_status: "paid",
        amount_total: 35000,
        customer_details: null,
        metadata: { leadId: "nonexistent_id" },
      }),
      prisma
    );

    expect(outcome).toEqual({ status: "skipped_missing_identifier" });
    expect(rows).toHaveLength(0);
  });

  it("is idempotent on duplicate checkout.session.completed deliveries (same or new eventId)", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_dup", email: "dup@test.com" },
    ]);

    const payload = {
      id: "cs_dup",
      payment_status: "paid",
      amount_total: 35000,
      customer_details: { email: "dup@test.com" },
      metadata: { leadId: "lead_dup", productType: "roadmap" },
    };

    const first = await processStripeWebhookEvent(
      makeEvent("evt_a", "checkout.session.completed", payload),
      prisma
    );
    const notesAfterFirst = rows[0].notes;
    const paidAtAfterFirst = rows[0].paidAt;

    const second = await processStripeWebhookEvent(
      makeEvent("evt_b", "checkout.session.completed", payload),
      prisma
    );

    expect(first).toEqual({ status: "updated", leadId: "lead_dup" });
    expect(second).toEqual({ status: "duplicate_ignored", leadId: "lead_dup" });
    expect(rows[0].notes).toBe(notesAfterFirst);
    expect(rows[0].paidAt).toBe(paidAtAfterFirst);
  });

  it("handles concurrent create P2002 race condition gracefully as duplicate_ignored", async () => {
    const { prisma } = createMockPrisma();
    const originalCreate = prisma.lead.create;
    let calls = 0;

    prisma.lead.create = async (args) => {
      calls++;
      if (calls === 1) {
        await originalCreate(args);
        const err = new Error("P2002") as Error & { code: string };
        err.code = "P2002";
        throw err;
      }
      return originalCreate(args);
    };

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_race", "checkout.session.completed", {
        id: "cs_race",
        payment_status: "paid",
        amount_total: 35000,
        customer_details: { email: "race@test.com" },
      }),
      prisma
    );

    expect(outcome).toEqual({ status: "duplicate_ignored" });
  });

  it("prevents replayed older session from downgrading a newer upgrade purchase", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_up", email: "up@test.com" },
    ]);

    await processStripeWebhookEvent(
      makeEvent("evt_u1", "checkout.session.completed", {
        id: "cs_repair",
        payment_status: "paid",
        amount_total: 4700,
        payment_intent: "pi_repair",
        customer_details: { email: "up@test.com" },
        metadata: { leadId: "lead_up", productType: "repair_kit" },
      }),
      prisma
    );

    await processStripeWebhookEvent(
      makeEvent("evt_u2", "checkout.session.completed", {
        id: "cs_intensive",
        payment_status: "paid",
        amount_total: 150000,
        payment_intent: "pi_intensive",
        customer_details: { email: "up@test.com" },
        metadata: { leadId: "lead_up", productType: "intensive" },
      }),
      prisma
    );

    // Delayed retry of earlier repair_kit checkout session
    const replay = await processStripeWebhookEvent(
      makeEvent("evt_u1_retry", "checkout.session.completed", {
        id: "cs_repair",
        payment_status: "paid",
        amount_total: 4700,
        payment_intent: "pi_repair",
        customer_details: { email: "up@test.com" },
        metadata: { leadId: "lead_up", productType: "repair_kit" },
      }),
      prisma
    );

    expect(replay).toEqual({ status: "duplicate_ignored", leadId: "lead_up" });
    expect(rows[0].status).toBe("PAID_INTENSIVE");
    expect(rows[0].stripeSessionId).toBe("cs_intensive");
    expect(rows[0].paidAmount).toBe(150000);
  });

  it("does NOT mark unpaid checkout.session.completed as paid; fulfills on async_payment_succeeded", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_ach", email: "ach@test.com", status: "VERDIC_SCORED" },
    ]);

    const pendingOutcome = await processStripeWebhookEvent(
      makeEvent("evt_ach_1", "checkout.session.completed", {
        id: "cs_ach_1",
        payment_status: "unpaid",
        amount_total: 150000,
        customer: "cus_ach",
        customer_details: { email: "ach@test.com" },
        metadata: { leadId: "lead_ach", productType: "intensive" },
      }),
      prisma
    );

    expect(pendingOutcome).toEqual({
      status: "pending_recorded",
      leadId: "lead_ach",
    });
    expect(rows[0].paymentStatus).toBe("pending");
    expect(rows[0].status).toBe("VERDIC_SCORED");

    const settledOutcome = await processStripeWebhookEvent(
      makeEvent("evt_ach_2", "checkout.session.async_payment_succeeded", {
        id: "cs_ach_1",
        payment_status: "paid",
        amount_total: 150000,
        customer: "cus_ach",
        payment_intent: "pi_ach_1",
        customer_details: { email: "ach@test.com" },
        metadata: { leadId: "lead_ach", productType: "intensive" },
      }),
      prisma
    );

    expect(settledOutcome).toEqual({ status: "updated", leadId: "lead_ach" });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_INTENSIVE");

    // Out-of-order unpaid replay after settlement must NOT downgrade paid -> pending
    const outOfOrderPending = await processStripeWebhookEvent(
      makeEvent("evt_ach_1_late", "checkout.session.completed", {
        id: "cs_ach_1",
        payment_status: "unpaid",
        amount_total: 150000,
        customer_details: { email: "ach@test.com" },
        metadata: { leadId: "lead_ach", productType: "intensive" },
      }),
      prisma
    );

    expect(outOfOrderPending).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_ach",
    });
    expect(rows[0].paymentStatus).toBe("paid");
  });

  it("handles async_payment_failed after pending checkout", async () => {
    const { prisma, rows } = createMockPrisma();

    await processStripeWebhookEvent(
      makeEvent("evt_af_1", "checkout.session.completed", {
        id: "cs_af_1",
        payment_status: "unpaid",
        amount_total: 35000,
        customer_details: { email: "bounce@test.com" },
      }),
      prisma
    );

    const failOutcome = await processStripeWebhookEvent(
      makeEvent("evt_af_2", "checkout.session.async_payment_failed", {
        id: "cs_af_1",
        payment_status: "unpaid",
        customer_details: { email: "bounce@test.com" },
      }),
      prisma
    );

    expect(failOutcome.status).toBe("failed_recorded");
    expect(rows[0].paymentStatus).toBe("failed");

    // Retrying via a new async checkout after failure transitions failed -> pending
    const retryPending = await processStripeWebhookEvent(
      makeEvent("evt_af_retry", "checkout.session.completed", {
        id: "cs_af_2",
        payment_status: "unpaid",
        amount_total: 150000,
        created: 1_700_000_200,
        customer_details: { email: "bounce@test.com" },
      }),
      prisma
    );

    expect(retryPending).toEqual({
      status: "pending_recorded",
      leadId: rows[0].id,
    });
    expect(rows[0].paymentStatus).toBe("pending");
    expect(rows[0].stripeSessionId).toBe("cs_af_2");
  });

  it("prevents true out-of-order older session from downgrading newer upgrade or revoking on later refund", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_ooo", email: "ooo@test.com" },
    ]);

    // Newer intensive session arrives FIRST
    const newer = await processStripeWebhookEvent(
      makeEvent("evt_ooo_2", "checkout.session.completed", {
        id: "cs_ooo_intensive",
        created: 1_700_000_200,
        payment_status: "paid",
        amount_total: 150000,
        payment_intent: "pi_ooo_intensive",
        customer_details: { email: "ooo@test.com" },
        metadata: { leadId: "lead_ooo", productType: "intensive" },
      }),
      prisma
    );
    expect(newer).toEqual({ status: "updated", leadId: "lead_ooo" });

    // Older repair_kit session arrives SECOND (out of order)
    const older = await processStripeWebhookEvent(
      makeEvent("evt_ooo_1", "checkout.session.completed", {
        id: "cs_ooo_repair",
        created: 1_700_000_100,
        payment_status: "paid",
        amount_total: 4700,
        payment_intent: "pi_ooo_repair",
        customer_details: { email: "ooo@test.com" },
        metadata: { leadId: "lead_ooo", productType: "repair_kit" },
      }),
      prisma
    );

    expect(older).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_ooo",
    });
    expect(rows[0].status).toBe("PAID_INTENSIVE");
    expect(rows[0].paidAmount).toBe(150000);
    expect(rows[0].stripeSessionId).toBe("cs_ooo_intensive");

    // Refunding the superseded older repair_kit PI must NOT mark PAID_INTENSIVE as REFUNDED
    const refundSuperseded = await processStripeWebhookEvent(
      makeEvent("evt_ooo_refund_old", "charge.refunded", {
        id: "ch_ooo_repair",
        payment_intent: "pi_ooo_repair",
        amount: 4700,
        amount_refunded: 4700,
        refunded: true,
      }),
      prisma
    );
    expect(refundSuperseded).toEqual({
      status: "partial_refund_recorded",
      leadId: "lead_ooo",
    });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_INTENSIVE");
  });

  it("prevents out-of-order older session from resurrecting a refunded lead", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_res", email: "res@test.com" },
    ]);

    await processStripeWebhookEvent(
      makeEvent("evt_res_pay", "checkout.session.completed", {
        id: "cs_res_2",
        created: 1_700_000_200,
        payment_status: "paid",
        amount_total: 150000,
        payment_intent: "pi_res_2",
        customer_details: { email: "res@test.com" },
        metadata: { leadId: "lead_res", productType: "intensive" },
      }),
      prisma
    );

    await processStripeWebhookEvent(
      makeEvent("evt_res_ref", "charge.refunded", {
        id: "ch_res_2",
        payment_intent: "pi_res_2",
        amount: 150000,
        amount_refunded: 150000,
        refunded: true,
      }),
      prisma
    );

    const lateOldSession = await processStripeWebhookEvent(
      makeEvent("evt_res_old", "checkout.session.completed", {
        id: "cs_res_1",
        created: 1_700_000_100,
        payment_status: "paid",
        amount_total: 4700,
        customer_details: { email: "res@test.com" },
        metadata: { leadId: "lead_res", productType: "repair_kit" },
      }),
      prisma
    );

    expect(lateOldSession).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_res",
    });
    expect(rows[0].paymentStatus).toBe("refunded");
    expect(rows[0].status).toBe("REFUNDED");
  });

  it("handles concurrent checkout.session.completed race without downgrading or losing notes", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_conc", email: "conc@test.com" },
    ]);

    const originalFindUnique = prisma.lead.findUnique.bind(prisma.lead);
    let gateReleased = false;
    let waitingResolve: (() => void) | null = null;
    let firstChecked = false;

    // Force both handlers to read the same initial state before either writes
    prisma.lead.findUnique = async (args) => {
      const res = await originalFindUnique(args);
      if ("id" in args.where && !firstChecked) {
        firstChecked = true;
        await new Promise<void>((resolve) => {
          waitingResolve = resolve;
          setTimeout(() => {
            if (!gateReleased) {
              gateReleased = true;
              resolve();
            }
          }, 10);
        });
      }
      return res;
    };

    const pRepair = processStripeWebhookEvent(
      makeEvent("evt_c_1", "checkout.session.completed", {
        id: "cs_c_repair",
        created: 1_700_000_100,
        payment_status: "paid",
        amount_total: 4700,
        payment_intent: "pi_c_repair",
        customer_details: { email: "conc@test.com" },
        metadata: { leadId: "lead_conc", productType: "repair_kit" },
      }),
      prisma
    );

    const pIntensive = processStripeWebhookEvent(
      makeEvent("evt_c_2", "checkout.session.completed", {
        id: "cs_c_intensive",
        created: 1_700_000_200,
        payment_status: "paid",
        amount_total: 150000,
        payment_intent: "pi_c_intensive",
        customer_details: { email: "conc@test.com" },
        metadata: { leadId: "lead_conc", productType: "intensive" },
      }),
      prisma
    );

    if (waitingResolve && !gateReleased) {
      gateReleased = true;
      (waitingResolve as () => void)();
    }

    await Promise.all([pRepair, pIntensive]);
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_INTENSIVE");
    expect(rows[0].paidAmount).toBe(150000);
    expect(rows[0].stripeSessionId).toBe("cs_c_intensive");
    expect(rows[0].notes).toContain("pi_c_intensive");
  });

  it("handles checkout.session.expired for pending sessions without touching paid or unpaid leads", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_exp_pending",
        email: "pending@test.com",
        paymentStatus: "pending",
        stripeSessionId: "cs_exp_1",
        notes: "[Stripe] PendingSession: cs_exp_1",
      },
      {
        id: "lead_exp_paid",
        email: "paid2@test.com",
        paymentStatus: "paid",
        stripeSessionId: "cs_exp_2",
        status: "PAID_INTENSIVE",
      },
    ]);

    const expPending = await processStripeWebhookEvent(
      makeEvent("evt_exp_1", "checkout.session.expired", {
        id: "cs_exp_1",
      }),
      prisma
    );
    expect(expPending).toEqual({
      status: "failed_recorded",
      leadId: "lead_exp_pending",
    });
    expect(rows[0].paymentStatus).toBe("failed");

    const expPaid = await processStripeWebhookEvent(
      makeEvent("evt_exp_2", "checkout.session.expired", {
        id: "cs_exp_2",
      }),
      prisma
    );
    expect(expPaid).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_exp_paid",
    });
    expect(rows[1].paymentStatus).toBe("paid");
  });
});

// ============================================================================
// Payment Intent Failed & Charge Refunded Tests
// ============================================================================
describe("processStripeWebhookEvent — payment_intent.payment_failed & charge.refunded", () => {
  it("records failed payment idempotently and never overwrites an already-paid lead", async () => {
    const { prisma, rows } = createMockPrisma([
      { id: "lead_f1", email: "fail@test.com", paymentStatus: null },
      { id: "lead_paid", email: "paid@test.com", paymentStatus: "paid" },
    ]);

    const first = await processStripeWebhookEvent(
      makeEvent("evt_pf_1", "payment_intent.payment_failed", {
        id: "pi_fail_1",
        receipt_email: "FAIL@test.com",
        last_payment_error: { message: "Insufficient funds" },
      }),
      prisma
    );
    const notesFirst = rows[0].notes;

    const retry = await processStripeWebhookEvent(
      makeEvent("evt_pf_1", "payment_intent.payment_failed", {
        id: "pi_fail_1",
        receipt_email: "FAIL@test.com",
        last_payment_error: { message: "Insufficient funds" },
      }),
      prisma
    );

    const outOfOrder = await processStripeWebhookEvent(
      makeEvent("evt_pf_2", "payment_intent.payment_failed", {
        id: "pi_fail_old",
        receipt_email: "paid@test.com",
        last_payment_error: { message: "Card declined" },
      }),
      prisma
    );

    expect(first).toEqual({ status: "failed_recorded", leadId: "lead_f1" });
    expect(retry).toEqual({ status: "duplicate_ignored", leadId: "lead_f1" });
    expect(rows[0].paymentStatus).toBe("failed");
    expect(rows[0].notes).toBe(notesFirst);

    expect(outOfOrder).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_paid",
    });
    expect(rows[1].paymentStatus).toBe("paid");
  });

  it("keeps lead active on partial refund and transitions to REFUNDED on full refund", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_ref",
        email: "refund@test.com",
        status: "PAID_INTENSIVE",
        paymentStatus: "paid",
        stripeCustomerId: "cus_ref",
        notes: "[Stripe] Payment received. Session: cs_ref PI: pi_ref Event: evt_p",
      },
    ]);

    const partial = await processStripeWebhookEvent(
      makeEvent("evt_ref_part", "charge.refunded", {
        id: "ch_ref",
        payment_intent: "pi_ref",
        customer: "cus_ref",
        amount: 150000,
        amount_refunded: 50000,
        refunded: false,
        billing_details: { email: null },
      }),
      prisma
    );

    expect(partial).toEqual({
      status: "partial_refund_recorded",
      leadId: "lead_ref",
    });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_INTENSIVE");

    const full = await processStripeWebhookEvent(
      makeEvent("evt_ref_full", "charge.refunded", {
        id: "ch_ref",
        payment_intent: "pi_ref",
        customer: "cus_ref",
        amount: 150000,
        amount_refunded: 150000,
        refunded: true,
        billing_details: { email: null },
      }),
      prisma
    );

    expect(full).toEqual({ status: "refunded", leadId: "lead_ref" });
    expect(rows[0].paymentStatus).toBe("refunded");
    expect(rows[0].status).toBe("REFUNDED");

    // Duplicate full refund delivery
    const dupFull = await processStripeWebhookEvent(
      makeEvent("evt_ref_full_2", "charge.refunded", {
        id: "ch_ref",
        payment_intent: "pi_ref",
        customer: "cus_ref",
        amount: 150000,
        amount_refunded: 150000,
        refunded: true,
      }),
      prisma
    );

    expect(dupFull).toEqual({
      status: "duplicate_ignored",
      leadId: "lead_ref",
    });
  });

  it("does not mark newer active purchase REFUNDED when a prior superseded charge is refunded", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_multi",
        email: "multi@test.com",
        status: "PAID_INTENSIVE",
        paymentStatus: "paid",
        paidAmount: 150000,
        notes:
          "[Stripe] Payment received for repair_kit. Session: cs_1 PI: pi_1 Event: evt_1\n" +
          "[Stripe] Payment received for intensive. Session: cs_2 PI: pi_2 Event: evt_2",
      },
    ]);

    const priorRefund = await processStripeWebhookEvent(
      makeEvent("evt_ref_prior", "charge.refunded", {
        id: "ch_1",
        payment_intent: "pi_1",
        amount: 4700,
        amount_refunded: 4700,
        refunded: true,
      }),
      prisma
    );

    expect(priorRefund).toEqual({
      status: "partial_refund_recorded",
      leadId: "lead_multi",
    });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_INTENSIVE");
  });

  it("does not match FailedPI or prefix-colliding PI tokens and protects active pending sessions from unrelated payment_intent.payment_failed", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_prefix_trap",
        email: "trap@test.com",
        status: "VERDIC_SCORED",
        paymentStatus: "failed",
        notes: "[Stripe] Payment failed. FailedPI: pi_12 Event: evt_0",
      },
      {
        id: "lead_active_pending",
        email: "pending_ach@test.com",
        status: "VERDIC_SCORED",
        paymentStatus: "pending",
        stripeSessionId: "cs_ach_active",
        notes: "[Stripe] PendingSession: cs_ach_active Event: evt_p",
      },
    ]);

    // charge.refunded with pi_12 must NOT match FailedPI: pi_12
    const trapRefund = await processStripeWebhookEvent(
      makeEvent("evt_trap_ref", "charge.refunded", {
        id: "ch_trap",
        payment_intent: "pi_12",
        amount: 4700,
        amount_refunded: 4700,
        refunded: true,
      }),
      prisma
    );
    expect(trapRefund).toEqual({ status: "lead_not_found" });

    // Stale payment_intent.payment_failed must NOT clobber active pending checkout
    const staleFail = await processStripeWebhookEvent(
      makeEvent("evt_stale_pi", "payment_intent.payment_failed", {
        id: "pi_old_card",
        receipt_email: "pending_ach@test.com",
        last_payment_error: { message: "Card declined" },
      }),
      prisma
    );
    expect(staleFail).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_active_pending",
    });
    expect(rows[1].paymentStatus).toBe("pending");
  });

  it("ignores malformed charge.refunded with missing amount_refunded and refunded not true, and handles concurrent partial refunds", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_part_conc",
        email: "part@test.com",
        status: "PAID_INTENSIVE",
        paymentStatus: "paid",
        notes: "[Stripe] Payment received. Session: cs_p PI: pi_p Event: evt_p",
      },
    ]);

    const malformed = await processStripeWebhookEvent(
      makeEvent("evt_malformed_ref", "charge.refunded", {
        id: "ch_malformed",
        payment_intent: "pi_p",
        amount: 150000,
      }),
      prisma
    );
    expect(malformed).toEqual({ status: "ignored_zero_refund" });
    expect(rows[0].paymentStatus).toBe("paid");

    // Simulate concurrent partial refunds where both read initial notes before updating
    const origUpdateMany = prisma.lead.updateMany.bind(prisma.lead);
    let updateCalls = 0;
    let firstUpdateDone = false;

    const p1 = processStripeWebhookEvent(
      makeEvent("evt_p1", "charge.refunded", {
        id: "ch_p",
        payment_intent: "pi_p",
        amount: 150000,
        amount_refunded: 25000,
        refunded: false,
      }),
      {
        lead: {
          ...prisma.lead,
          updateMany: async (args) => {
            updateCalls++;
            if (updateCalls === 1) {
              await new Promise((r) => setTimeout(r, 10));
            }
            const res = await origUpdateMany(args);
            firstUpdateDone = true;
            return res;
          },
        },
      }
    );

    const p2 = processStripeWebhookEvent(
      makeEvent("evt_p2", "charge.refunded", {
        id: "ch_p",
        payment_intent: "pi_p",
        amount: 150000,
        amount_refunded: 50000,
        refunded: false,
      }),
      prisma
    );

    await Promise.all([p1, p2]);
    expect(firstUpdateDone).toBe(true);
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].notes).toContain("PartialCharge: ch_p:25000");
    expect(rows[0].notes).toContain("PartialCharge: ch_p:50000");
  });
});

// ============================================================================
// End-to-End Route Handler Tests (Signature Verification & HTTP Codes)
// ============================================================================
describe("POST /api/webhooks/stripe route handler", () => {
  const testSecret = "whsec_test_secret_12345";
  const stripeClient = new Stripe("sk_test_dummy");
  let mockHeadersMap: Record<string, string | null>;
  let mockPrismaState: ReturnType<typeof createMockPrisma>;

  function signPayload(payload: string, secret = testSecret): string {
    const timestamp = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", secret)
      .update(`${timestamp}.${payload}`, "utf8")
      .digest("hex");
    return `t=${timestamp},v1=${sig}`;
  }

  beforeEach(() => {
    vi.resetModules();
    mockHeadersMap = {};
    mockPrismaState = createMockPrisma([
      { id: "lead_route_1", email: "route@test.com" },
    ]);
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_WEBHOOK_SECRET = testSecret;
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/db";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.DATABASE_URL;
  });

  async function invokeRoute(payload: string) {
    vi.doMock("next/headers", () => ({
      headers: async () => ({
        get: (name: string) => mockHeadersMap[name.toLowerCase()] ?? null,
      }),
    }));
    vi.doMock("@/lib/stripe", () => ({
      getStripe: () =>
        process.env.STRIPE_SECRET_KEY ? stripeClient : null,
    }));
    vi.doMock("@/lib/prisma", () => ({
      getPrismaClient: () => mockPrismaState.prisma,
    }));
    vi.doMock("@/lib/stripe-webhook", async () => {
      return await import("../lib/stripe-webhook");
    });

    const { POST } = await import("../app/api/webhooks/stripe/route");
    const req = new NextRequest("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: payload,
    });
    return POST(req);
  }

  it("returns 400 when stripe-signature header is missing", async () => {
    const res = await invokeRoute("{}");
    expect(res.status).toBe(400);
  });

  it("returns 503 when STRIPE_WEBHOOK_SECRET is missing", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    mockHeadersMap["stripe-signature"] = "t=1,v1=abc";
    const res = await invokeRoute("{}");
    expect(res.status).toBe(503);
  });

  it("returns 400 when signature verification fails", async () => {
    mockHeadersMap["stripe-signature"] = "t=1,v1=invalid_sig";
    const res = await invokeRoute('{"id":"evt_bad","type":"checkout.session.completed"}');
    expect(res.status).toBe(400);
  });

  it("returns 503 when DATABASE_URL is missing for handled events", async () => {
    delete process.env.DATABASE_URL;
    const payload = JSON.stringify({
      id: "evt_nodb",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_nodb",
          payment_status: "paid",
          customer_details: { email: "route@test.com" },
        },
      },
    });
    mockHeadersMap["stripe-signature"] = signPayload(payload);

    const res = await invokeRoute(payload);
    expect(res.status).toBe(503);
  });

  it("returns 200 without DB requirement for unhandled event types", async () => {
    delete process.env.DATABASE_URL;
    const payload = JSON.stringify({
      id: "evt_unhandled",
      object: "event",
      type: "customer.updated",
      data: { object: { id: "cus_1" } },
    });
    mockHeadersMap["stripe-signature"] = signPayload(payload);

    const res = await invokeRoute(payload);
    expect(res.status).toBe(200);
  });

  it("returns 200 and updates lead for validly signed checkout.session.completed", async () => {
    const payload = JSON.stringify({
      id: "evt_valid_1",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_valid_1",
          payment_status: "paid",
          amount_total: 150000,
          customer: "cus_valid",
          customer_details: { email: "route@test.com" },
          metadata: { leadId: "lead_route_1", productType: "intensive" },
        },
      },
    });
    mockHeadersMap["stripe-signature"] = signPayload(payload);

    const res = await invokeRoute(payload);
    expect(res.status).toBe(200);
    expect(mockPrismaState.rows[0].paymentStatus).toBe("paid");
    expect(mockPrismaState.rows[0].status).toBe("PAID_INTENSIVE");
  });

  it("returns 500 on DB failure for payment_intent.payment_failed and charge.refunded (no swallowed 200)", async () => {
    mockPrismaState.prisma.lead.updateMany = async () => {
      throw new Error("Connection reset");
    };

    const failPayload = JSON.stringify({
      id: "evt_db_fail",
      object: "event",
      type: "payment_intent.payment_failed",
      data: {
        object: {
          id: "pi_db_fail",
          receipt_email: "route@test.com",
          last_payment_error: { message: "Declined" },
        },
      },
    });
    mockHeadersMap["stripe-signature"] = signPayload(failPayload);

    const failRes = await invokeRoute(failPayload);
    expect(failRes.status).toBe(500);

    mockPrismaState.rows[0].paymentStatus = "paid";
    const refundPayload = JSON.stringify({
      id: "evt_db_refund_fail",
      object: "event",
      type: "charge.refunded",
      data: {
        object: {
          id: "ch_db_fail",
          amount: 150000,
          amount_refunded: 150000,
          refunded: true,
          billing_details: { email: "route@test.com" },
        },
      },
    });
    mockHeadersMap["stripe-signature"] = signPayload(refundPayload);

    const refundRes = await invokeRoute(refundPayload);
    expect(refundRes.status).toBe(500);
  });

  it("returns 500 when CAS retries are exhausted instead of silently dropping payment", async () => {
    mockPrismaState.prisma.lead.updateMany = async () => ({ count: 0 });

    const payload = JSON.stringify({
      id: "evt_cas_exhaust",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_cas_exhaust",
          payment_status: "paid",
          amount_total: 150000,
          customer_details: { email: "route@test.com" },
          metadata: { leadId: "lead_route_1", productType: "intensive" },
        },
      },
    });
    mockHeadersMap["stripe-signature"] = signPayload(payload);

    const res = await invokeRoute(payload);
    expect(res.status).toBe(500);
  });
});

describe("Stripe webhook edge-case hardening", () => {
  it("throws WebhookConcurrencyError on CAS exhaustion for paid and refund transitions", async () => {
    const { prisma } = createMockPrisma([
      { id: "lead_cas", email: "cas@test.com", paymentStatus: null },
      {
        id: "lead_cas_ref",
        email: "casref@test.com",
        paymentStatus: "paid",
        status: "PAID_INTENSIVE",
      },
    ]);
    prisma.lead.updateMany = async () => ({ count: 0 });

    await expect(
      processStripeWebhookEvent(
        makeEvent("evt_cas_pay", "checkout.session.completed", {
          id: "cs_cas_pay",
          payment_status: "paid",
          amount_total: 150000,
          customer_details: { email: "cas@test.com" },
          metadata: { leadId: "lead_cas", productType: "intensive" },
        }),
        prisma
      )
    ).rejects.toBeInstanceOf(WebhookConcurrencyError);

    await expect(
      processStripeWebhookEvent(
        makeEvent("evt_cas_ref", "charge.refunded", {
          id: "ch_cas_ref",
          amount: 150000,
          amount_refunded: 150000,
          refunded: true,
          billing_details: { email: "casref@test.com" },
        }),
        prisma
      )
    ).rejects.toBeInstanceOf(WebhookConcurrencyError);
  });

  it("does not revert a newer failed checkout to pending on stale unpaid session delivery", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_fail_ts",
        email: "stale_pending@test.com",
        paymentStatus: "failed",
        stripeSessionId: "cs_newer_failed",
        notes: "[Stripe] Payment failed. SessionCreated: 2000 Event: evt_fail_new",
      },
    ]);

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_stale_unpaid", "checkout.session.completed", {
        id: "cs_older_unpaid",
        created: 1000,
        payment_status: "unpaid",
        amount_total: 150000,
        customer_details: { email: "stale_pending@test.com" },
        metadata: { leadId: "lead_fail_ts", productType: "intensive" },
      }),
      prisma
    );

    expect(outcome).toEqual({
      status: "ignored_already_settled",
      leadId: "lead_fail_ts",
    });
    expect(rows[0].paymentStatus).toBe("failed");
    expect(rows[0].stripeSessionId).toBe("cs_newer_failed");
  });

  it("allows legacy refunded lead (without SessionCreated note) to purchase a lower-priced product", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_leg_ref",
        email: "legacy_ref@test.com",
        paymentStatus: "refunded",
        status: "REFUNDED",
        paidAmount: 150000,
        stripeSessionId: "cs_old_int",
        notes: "[Stripe] Refund processed. Charge: ch_old",
      },
    ]);

    const outcome = await processStripeWebhookEvent(
      makeEvent("evt_new_kit", "checkout.session.completed", {
        id: "cs_new_kit",
        created: 1_750_000_000,
        payment_status: "paid",
        amount_total: 4700,
        customer_details: { email: "legacy_ref@test.com" },
        metadata: { leadId: "lead_leg_ref", productType: "repair_kit" },
      }),
      prisma
    );

    expect(outcome).toEqual({ status: "updated", leadId: "lead_leg_ref" });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[0].status).toBe("PAID_REPAIR_KIT");
    expect(rows[0].paidAmount).toBe(4700);
  });

  it("allows 100%-off promo tier upgrade even when amount_total is less than prior paidAmount", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_promo",
        email: "promo@test.com",
        paymentStatus: "paid",
        status: "PAID_REPAIR_KIT",
        paidAmount: 4700,
        stripeSessionId: "cs_kit_1",
        notes: "[Stripe] Payment received for repair_kit. Session: cs_kit_1 SessionCreated: 1000 Event: evt_1",
      },
    ]);

    const upgrade = await processStripeWebhookEvent(
      makeEvent("evt_promo_up", "checkout.session.completed", {
        id: "cs_int_promo",
        created: 2000,
        payment_status: "no_payment_required",
        amount_total: 0,
        customer_details: { email: "promo@test.com" },
        metadata: { leadId: "lead_promo", productType: "intensive" },
      }),
      prisma
    );

    expect(upgrade).toEqual({ status: "updated", leadId: "lead_promo" });
    expect(rows[0].status).toBe("PAID_INTENSIVE");
    expect(rows[0].paidAmount).toBe(0);
  });

  it("ignores setup mode sessions and prefers scored non-magnet lead over newer lead-magnet row", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_scored",
        email: "dual@test.com",
        source: "verdic_intake",
        status: "VERDIC_SCORED",
        paymentStatus: null,
        createdAt: new Date(1_700_000_001_000),
      },
      {
        id: "lead_magnet",
        email: "dual@test.com",
        source: "lead_magnet_blueprint",
        status: "NEW_LEAD",
        paymentStatus: null,
        createdAt: new Date(1_700_000_002_000),
      },
    ]);

    const setupOutcome = await processStripeWebhookEvent(
      makeEvent("evt_setup", "checkout.session.completed", {
        id: "cs_setup",
        mode: "setup",
        payment_status: "no_payment_required",
        customer_details: { email: "dual@test.com" },
      }),
      prisma
    );
    expect(setupOutcome).toEqual({
      status: "unhandled",
      eventType: "checkout.session.completed:setup",
    });

    const paidOutcome = await processStripeWebhookEvent(
      makeEvent("evt_dual_pay", "checkout.session.completed", {
        id: "cs_dual_pay",
        mode: "payment",
        payment_status: "paid",
        amount_total: 35000,
        customer_details: { email: "dual@test.com" },
        metadata: { productType: "roadmap" },
      }),
      prisma
    );
    expect(paidOutcome).toEqual({ status: "updated", leadId: "lead_scored" });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[1].paymentStatus).toBeNull();
  });

  it("prefers unpaid lead on payment_intent.payment_failed and matches charge.refunded via metadata.leadId", async () => {
    const { prisma, rows } = createMockPrisma([
      {
        id: "lead_old_paid",
        email: "repeat@test.com",
        stripeCustomerId: "cus_repeat",
        paymentStatus: "paid",
        status: "PAID_REPAIR_KIT",
        createdAt: new Date(1_700_000_001_000),
      },
      {
        id: "lead_new_unpaid",
        email: "repeat@test.com",
        stripeCustomerId: "cus_repeat",
        paymentStatus: null,
        status: "VERDIC_SCORED",
        createdAt: new Date(1_700_000_002_000),
      },
    ]);

    const failOutcome = await processStripeWebhookEvent(
      makeEvent("evt_repeat_fail", "payment_intent.payment_failed", {
        id: "pi_repeat_fail",
        customer: "cus_repeat",
        receipt_email: "repeat@test.com",
        last_payment_error: { message: "Do not honor" },
      }),
      prisma
    );
    expect(failOutcome).toEqual({
      status: "failed_recorded",
      leadId: "lead_new_unpaid",
    });
    expect(rows[0].paymentStatus).toBe("paid");
    expect(rows[1].paymentStatus).toBe("failed");

    const refOutcome = await processStripeWebhookEvent(
      makeEvent("evt_meta_ref", "charge.refunded", {
        id: "ch_meta_ref",
        amount: 4700,
        amount_refunded: 4700,
        refunded: true,
        metadata: { leadId: "lead_old_paid" },
      }),
      prisma
    );
    expect(refOutcome).toEqual({ status: "refunded", leadId: "lead_old_paid" });
    expect(rows[0].paymentStatus).toBe("refunded");
    expect(rows[0].status).toBe("REFUNDED");
  });
});
