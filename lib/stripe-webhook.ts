import type Stripe from "stripe";

export interface WebhookLeadRecord {
  id: string;
  email: string | null;
  businessName: string;
  ownerName: string | null;
  status: string;
  tier: string;
  source: string;
  notes: string | null;
  paidAmount: number | null;
  paidAt: Date | null;
  stripeSessionId: string | null;
  stripeCustomerId: string | null;
  paymentStatus: string | null;
}

export interface WebhookLeadDelegate {
  findUnique(args: {
    where: { id: string } | { stripeSessionId: string };
  }): Promise<WebhookLeadRecord | null>;
  findFirst(args: {
    where: Record<string, unknown>;
    orderBy?: { createdAt: "asc" | "desc" };
  }): Promise<WebhookLeadRecord | null>;
  updateMany(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<{ count: number }>;
  create(args: {
    data: {
      email: string | null;
      businessName: string;
      ownerName: string | null;
      status: string;
      paymentStatus: string | null;
      paidAmount?: number | null;
      paidAt?: Date | null;
      stripeSessionId?: string | null;
      stripeCustomerId?: string | null;
      tier: string;
      source: string;
      notes: string | null;
    };
  }): Promise<WebhookLeadRecord>;
}

export interface WebhookPrismaClient {
  lead: WebhookLeadDelegate;
}

export type WebhookProcessOutcome =
  | { status: "created"; leadId: string }
  | { status: "updated"; leadId: string }
  | { status: "pending_recorded"; leadId: string }
  | { status: "failed_recorded"; leadId: string }
  | { status: "refunded"; leadId: string }
  | { status: "partial_refund_recorded"; leadId: string }
  | { status: "duplicate_ignored"; leadId?: string }
  | { status: "ignored_already_settled"; leadId: string }
  | { status: "ignored_not_paid"; leadId: string }
  | { status: "ignored_zero_refund" }
  | { status: "skipped_missing_identifier" }
  | { status: "lead_not_found" }
  | { status: "unhandled"; eventType: string };

const PRODUCT_STATUS_MAP: Record<string, string> = {
  intensive: "PAID_INTENSIVE",
  roadmap: "PAID_ROADMAP",
  repair_kit: "PAID_REPAIR_KIT",
};

const PAID_STATUS_RANK: Record<string, number> = {
  PAID_REPAIR_KIT: 1,
  PAID_ROADMAP: 2,
  PAID_READY_INTENSIVE: 3,
  PAID_INTENSIVE: 3,
};

const VALID_TIERS = new Set(["A", "B", "C"]);
const MAX_CAS_ATTEMPTS = 5;

export class WebhookConcurrencyError extends Error {
  readonly leadId: string;
  readonly operation: string;

  constructor(operation: string, leadId: string) {
    super(
      `Exhausted ${MAX_CAS_ATTEMPTS} CAS retries during ${operation} for lead ${leadId}`
    );
    this.name = "WebhookConcurrencyError";
    this.operation = operation;
    this.leadId = leadId;
  }
}

const HANDLED_EVENT_TYPES = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "payment_intent.payment_failed",
  "charge.refunded",
]);

export function isHandledStripeEventType(eventType: string): boolean {
  return HANDLED_EVENT_TYPES.has(eventType);
}

export function normalizeEmail(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function extractStripeId(
  ref: string | { id: string } | null | undefined
): string | null {
  if (!ref) return null;
  if (typeof ref === "string") {
    const trimmed = ref.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof ref === "object" && typeof ref.id === "string") {
    const trimmed = ref.id.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasStripeNoteToken(
  notes: string | null | undefined,
  key: string,
  value: string
): boolean {
  if (!notes || !value) return false;
  const pattern = new RegExp(
    `(?:^|\\s)${escapeRegExp(key)}: ${escapeRegExp(value)}(?=\\s|$)`
  );
  return pattern.test(notes);
}

function extractLatestStripeNoteNumber(
  notes: string | null | undefined,
  key: string
): number | null {
  if (!notes || !key) return null;
  const pattern = new RegExp(
    `(?:^|\\s)${escapeRegExp(key)}: (\\d+)(?=\\s|$)`,
    "g"
  );
  let latest: number | null = null;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(notes)) !== null) {
    const parsed = Number(match[1]);
    if (Number.isSafeInteger(parsed)) {
      latest = latest === null ? parsed : Math.max(latest, parsed);
    }
  }
  return latest;
}

function extractSessionCreated(
  session: Stripe.Checkout.Session
): number | null {
  return typeof session.created === "number" &&
    Number.isFinite(session.created) &&
    session.created >= 0
    ? Math.floor(session.created)
    : null;
}

function getPaidStatusRank(status: string | null | undefined): number {
  if (!status) return 0;
  return PAID_STATUS_RANK[status] ?? 0;
}

function appendNote(existing: string | null | undefined, line: string): string {
  return existing ? `${existing}\n${line}` : line;
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export function resolveProductAndStatus(
  metadata: Stripe.Metadata | null | undefined,
  amountTotal: number | null | undefined,
  amountSubtotal: number | null | undefined = null
): { productType: string; status: string } {
  const rawType = metadata?.productType?.trim();
  const normalizedType = rawType?.toLowerCase();
  if (normalizedType && PRODUCT_STATUS_MAP[normalizedType]) {
    return {
      productType: normalizedType,
      status: PRODUCT_STATUS_MAP[normalizedType],
    };
  }

  for (const candidateAmount of [amountTotal, amountSubtotal]) {
    if (candidateAmount === 150000) {
      return { productType: "intensive", status: PRODUCT_STATUS_MAP.intensive };
    }
    if (candidateAmount === 4700) {
      return {
        productType: "repair_kit",
        status: PRODUCT_STATUS_MAP.repair_kit,
      };
    }
    if (candidateAmount === 35000 || candidateAmount === 49700) {
      return { productType: "roadmap", status: PRODUCT_STATUS_MAP.roadmap };
    }
  }

  return {
    productType: rawType || "roadmap",
    status: PRODUCT_STATUS_MAP.roadmap,
  };
}

export function resolveTier(
  metadataTier: string | null | undefined,
  productType: string
): "A" | "B" | "C" {
  const normalized = metadataTier?.trim().toUpperCase();
  if (normalized && VALID_TIERS.has(normalized)) {
    return normalized as "A" | "B" | "C";
  }
  if (productType === "repair_kit") return "C";
  return "B";
}

async function findLeadForCheckoutSession(
  prisma: WebhookPrismaClient,
  leadId: string | null,
  customerEmail: string | null,
  stripeCustomerId: string | null
): Promise<WebhookLeadRecord | null> {
  if (leadId) {
    const byId = await prisma.lead.findUnique({ where: { id: leadId } });
    if (byId) return byId;
  }

  if (customerEmail) {
    const nonMagnet = await prisma.lead.findFirst({
      where: {
        email: { equals: customerEmail, mode: "insensitive" },
        source: { not: "lead_magnet_blueprint" },
      },
      orderBy: { createdAt: "desc" },
    });
    if (nonMagnet) return nonMagnet;

    const byEmail = await prisma.lead.findFirst({
      where: { email: { equals: customerEmail, mode: "insensitive" } },
      orderBy: { createdAt: "desc" },
    });
    if (byEmail) return byEmail;
  }

  if (stripeCustomerId) {
    return prisma.lead.findFirst({
      where: { stripeCustomerId },
      orderBy: { createdAt: "desc" },
    });
  }

  return null;
}

async function findLeadByPaymentIntentNote(
  prisma: WebhookPrismaClient,
  paymentIntentId: string,
  includeSuperseded = false
): Promise<WebhookLeadRecord | null> {
  const bySpace = await prisma.lead.findFirst({
    where: { notes: { contains: ` PI: ${paymentIntentId}` } },
    orderBy: { createdAt: "desc" },
  });
  if (bySpace && hasStripeNoteToken(bySpace.notes, "PI", paymentIntentId)) {
    return bySpace;
  }

  const byPrefix = await prisma.lead.findFirst({
    where: { notes: { contains: `PI: ${paymentIntentId}` } },
    orderBy: { createdAt: "desc" },
  });
  if (byPrefix && hasStripeNoteToken(byPrefix.notes, "PI", paymentIntentId)) {
    return byPrefix;
  }

  if (includeSuperseded) {
    const bySuperseded = await prisma.lead.findFirst({
      where: { notes: { contains: ` SupersededPI: ${paymentIntentId}` } },
      orderBy: { createdAt: "desc" },
    });
    if (
      bySuperseded &&
      hasStripeNoteToken(bySuperseded.notes, "SupersededPI", paymentIntentId)
    ) {
      return bySuperseded;
    }
  }

  return null;
}

function classifySettledTransition(
  lead: WebhookLeadRecord,
  sessionId: string,
  paidStatus: string,
  incomingAmount: number | null,
  incomingCreated: number | null
): "apply" | "stale_refunded" | "stale_paid" | "downgrade_paid" {
  if (lead.stripeSessionId === sessionId) {
    return "apply";
  }

  const recordedCreated = extractLatestStripeNoteNumber(
    lead.notes,
    "SessionCreated"
  );
  const isLowerAmount =
    incomingAmount !== null &&
    lead.paidAmount !== null &&
    incomingAmount < lead.paidAmount;
  const isLowerTier =
    getPaidStatusRank(paidStatus) < getPaidStatusRank(lead.status);

  if (lead.paymentStatus === "refunded") {
    if (
      incomingCreated !== null &&
      recordedCreated !== null &&
      incomingCreated <= recordedCreated
    ) {
      return "stale_refunded";
    }
    if (
      incomingCreated === null &&
      recordedCreated === null &&
      (isLowerAmount || isLowerTier)
    ) {
      return "stale_refunded";
    }
    return "apply";
  }

  if (lead.paymentStatus === "paid") {
    if (
      incomingCreated !== null &&
      recordedCreated !== null &&
      incomingCreated < recordedCreated
    ) {
      return "stale_paid";
    }
    const incomingRank = getPaidStatusRank(paidStatus);
    const currentRank = getPaidStatusRank(lead.status);
    if (incomingRank < currentRank) {
      return "downgrade_paid";
    }
    if (incomingRank === currentRank && isLowerAmount) {
      return "downgrade_paid";
    }
  }

  return "apply";
}

async function handleCheckoutSettled(
  prisma: WebhookPrismaClient,
  session: Stripe.Checkout.Session,
  eventId: string
): Promise<WebhookProcessOutcome> {
  const sessionId = typeof session.id === "string" ? session.id.trim() : "";
  if (!sessionId) {
    return { status: "skipped_missing_identifier" };
  }
  if (session.mode === "setup") {
    return { status: "unhandled", eventType: "checkout.session.completed:setup" };
  }

  const customerEmail = normalizeEmail(
    session.customer_details?.email || session.customer_email
  );
  const leadId =
    session.metadata?.leadId?.trim() ||
    session.client_reference_id?.trim() ||
    null;
  const stripeCustomerId = extractStripeId(session.customer);
  const paymentIntentId = extractStripeId(session.payment_intent);
  const sessionCreated = extractSessionCreated(session);
  const incomingAmount =
    typeof session.amount_total === "number" ? session.amount_total : null;

  if (!customerEmail && !leadId && !stripeCustomerId) {
    return { status: "skipped_missing_identifier" };
  }

  const existingBySession = await prisma.lead.findUnique({
    where: { stripeSessionId: sessionId },
  });
  if (
    existingBySession &&
    (existingBySession.paymentStatus === "paid" ||
      existingBySession.paymentStatus === "refunded" ||
      hasStripeNoteToken(existingBySession.notes, "Session", sessionId))
  ) {
    return { status: "duplicate_ignored", leadId: existingBySession.id };
  }

  let lead =
    existingBySession ??
    (await findLeadForCheckoutSession(
      prisma,
      leadId,
      customerEmail,
      stripeCustomerId
    ));

  const { productType, status: paidStatus } = resolveProductAndStatus(
    session.metadata,
    session.amount_total,
    session.amount_subtotal
  );
  const piSuffix = paymentIntentId ? ` PI: ${paymentIntentId}` : "";
  const supersededPiSuffix = paymentIntentId
    ? ` SupersededPI: ${paymentIntentId}`
    : "";
  const createdSuffix =
    sessionCreated !== null ? ` SessionCreated: ${sessionCreated}` : "";
  const paymentNote = `[Stripe] Payment received for ${productType}. Session: ${sessionId}${piSuffix}${createdSuffix} Event: ${eventId}`;

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS && lead; attempt++) {
    if (
      (lead.stripeSessionId === sessionId &&
        (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded")) ||
      hasStripeNoteToken(lead.notes, "Session", sessionId) ||
      hasStripeNoteToken(lead.notes, "SupersededSession", sessionId) ||
      hasStripeNoteToken(lead.notes, "Event", eventId)
    ) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    const transition = classifySettledTransition(
      lead,
      sessionId,
      paidStatus,
      incomingAmount,
      sessionCreated
    );

    if (transition === "stale_refunded") {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (transition === "stale_paid" || transition === "downgrade_paid") {
      const auditNote = `[Stripe] Superseded session ignored for status (${productType}). SupersededSession: ${sessionId}${supersededPiSuffix} Event: ${eventId}`;
      const recorded = await prisma.lead.updateMany({
        where: {
          id: lead.id,
          stripeSessionId: lead.stripeSessionId,
          paymentStatus: lead.paymentStatus,
          notes: lead.notes,
        },
        data: {
          notes: appendNote(lead.notes, auditNote),
        },
      });
      if (recorded.count > 0) {
        return { status: "ignored_already_settled", leadId: lead.id };
      }
      lead = await prisma.lead.findUnique({ where: { id: lead.id } });
      continue;
    }

    const targetLeadId = lead.id;
    try {
      const updated = await prisma.lead.updateMany({
        where: {
          id: targetLeadId,
          stripeSessionId: lead.stripeSessionId,
          paymentStatus: lead.paymentStatus,
          notes: lead.notes,
        },
        data: {
          paymentStatus: "paid",
          paidAmount: incomingAmount,
          paidAt: new Date(),
          stripeSessionId: sessionId,
          stripeCustomerId: stripeCustomerId ?? lead.stripeCustomerId,
          status: paidStatus,
          notes: appendNote(lead.notes, paymentNote),
          ...(customerEmail && !lead.email ? { email: customerEmail } : {}),
        },
      });

      if (updated.count > 0) {
        return { status: "updated", leadId: targetLeadId };
      }

      lead = await prisma.lead.findUnique({ where: { id: targetLeadId } });
    } catch (err) {
      if (isPrismaUniqueConstraintError(err)) {
        return { status: "duplicate_ignored", leadId: targetLeadId };
      }
      throw err;
    }
  }

  if (lead) {
    throw new WebhookConcurrencyError("checkout.session.settled", lead.id);
  }

  if (!customerEmail) {
    return { status: "skipped_missing_identifier" };
  }

  try {
    const created = await prisma.lead.create({
      data: {
        email: customerEmail,
        businessName: session.metadata?.businessName?.trim() || "TBD",
        ownerName: session.customer_details?.name?.trim() || "TBD",
        status: paidStatus,
        paymentStatus: "paid",
        paidAmount: incomingAmount,
        paidAt: new Date(),
        stripeSessionId: sessionId,
        stripeCustomerId,
        tier: resolveTier(session.metadata?.tier, productType),
        source: "stripe_checkout",
        notes: `[Stripe] New lead created from payment for ${productType}. Session: ${sessionId}${piSuffix}${createdSuffix} Event: ${eventId}`,
      },
    });
    return { status: "created", leadId: created.id };
  } catch (err) {
    if (isPrismaUniqueConstraintError(err)) {
      return { status: "duplicate_ignored" };
    }
    throw err;
  }
}

async function handleCheckoutPending(
  prisma: WebhookPrismaClient,
  session: Stripe.Checkout.Session,
  eventId: string
): Promise<WebhookProcessOutcome> {
  const sessionId = typeof session.id === "string" ? session.id.trim() : "";
  if (!sessionId) {
    return { status: "skipped_missing_identifier" };
  }

  const existingBySession = await prisma.lead.findUnique({
    where: { stripeSessionId: sessionId },
  });
  if (existingBySession) {
    if (
      existingBySession.paymentStatus === "paid" ||
      existingBySession.paymentStatus === "refunded"
    ) {
      return { status: "ignored_already_settled", leadId: existingBySession.id };
    }
    return { status: "duplicate_ignored", leadId: existingBySession.id };
  }

  const customerEmail = normalizeEmail(
    session.customer_details?.email || session.customer_email
  );
  const leadId =
    session.metadata?.leadId?.trim() ||
    session.client_reference_id?.trim() ||
    null;
  const stripeCustomerId = extractStripeId(session.customer);
  const sessionCreated = extractSessionCreated(session);

  if (!customerEmail && !leadId && !stripeCustomerId) {
    return { status: "skipped_missing_identifier" };
  }

  let lead = await findLeadForCheckoutSession(
    prisma,
    leadId,
    customerEmail,
    stripeCustomerId
  );

  const { productType } = resolveProductAndStatus(
    session.metadata,
    session.amount_total,
    session.amount_subtotal
  );
  const createdSuffix =
    sessionCreated !== null ? ` SessionCreated: ${sessionCreated}` : "";
  const pendingNote = `[Stripe] Checkout completed pending async payment for ${productType}. PendingSession: ${sessionId}${createdSuffix} Event: ${eventId}`;

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS && lead; attempt++) {
    if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (
      hasStripeNoteToken(lead.notes, "Session", sessionId) ||
      hasStripeNoteToken(lead.notes, "PendingSession", sessionId) ||
      hasStripeNoteToken(lead.notes, "FailedSession", sessionId) ||
      hasStripeNoteToken(lead.notes, "ExpiredSession", sessionId) ||
      hasStripeNoteToken(lead.notes, "Event", eventId)
    ) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    if (
      (lead.paymentStatus === "pending" || lead.paymentStatus === "failed") &&
      lead.stripeSessionId !== sessionId
    ) {
      const recordedCreated = extractLatestStripeNoteNumber(
        lead.notes,
        "SessionCreated"
      );
      if (
        sessionCreated !== null &&
        recordedCreated !== null &&
        sessionCreated < recordedCreated
      ) {
        return { status: "ignored_already_settled", leadId: lead.id };
      }
    }

    const targetLeadId = lead.id;
    try {
      const updated = await prisma.lead.updateMany({
        where: {
          id: targetLeadId,
          stripeSessionId: lead.stripeSessionId,
          paymentStatus: lead.paymentStatus,
          notes: lead.notes,
        },
        data: {
          paymentStatus: "pending",
          stripeSessionId: sessionId,
          stripeCustomerId: stripeCustomerId ?? lead.stripeCustomerId,
          notes: appendNote(lead.notes, pendingNote),
        },
      });

      if (updated.count > 0) {
        return { status: "pending_recorded", leadId: targetLeadId };
      }

      lead = await prisma.lead.findUnique({ where: { id: targetLeadId } });
    } catch (err) {
      if (isPrismaUniqueConstraintError(err)) {
        return { status: "duplicate_ignored", leadId: targetLeadId };
      }
      throw err;
    }
  }

  if (lead) {
    if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
      return { status: "ignored_already_settled", leadId: lead.id };
    }
    throw new WebhookConcurrencyError("checkout.session.pending", lead.id);
  }

  if (!customerEmail) {
    return { status: "skipped_missing_identifier" };
  }

  try {
    const created = await prisma.lead.create({
      data: {
        email: customerEmail,
        businessName: session.metadata?.businessName?.trim() || "TBD",
        ownerName: session.customer_details?.name?.trim() || "TBD",
        status: "PENDING_PAYMENT",
        paymentStatus: "pending",
        stripeSessionId: sessionId,
        stripeCustomerId,
        tier: resolveTier(session.metadata?.tier, productType),
        source: "stripe_checkout",
        notes: pendingNote,
      },
    });

    return { status: "pending_recorded", leadId: created.id };
  } catch (err) {
    if (isPrismaUniqueConstraintError(err)) {
      return { status: "duplicate_ignored" };
    }
    throw err;
  }
}

async function handleAsyncPaymentFailed(
  prisma: WebhookPrismaClient,
  session: Stripe.Checkout.Session,
  eventId: string
): Promise<WebhookProcessOutcome> {
  const sessionId = typeof session.id === "string" ? session.id.trim() : "";
  const customerEmail = normalizeEmail(
    session.customer_details?.email || session.customer_email
  );
  const leadId =
    session.metadata?.leadId?.trim() ||
    session.client_reference_id?.trim() ||
    null;
  const stripeCustomerId = extractStripeId(session.customer);

  let lead =
    (sessionId
      ? await prisma.lead.findUnique({ where: { stripeSessionId: sessionId } })
      : null) ??
    (await findLeadForCheckoutSession(
      prisma,
      leadId,
      customerEmail,
      stripeCustomerId
    ));

  if (!lead) {
    return { status: "lead_not_found" };
  }

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS && lead; attempt++) {
    if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (
      lead.paymentStatus === "pending" &&
      lead.stripeSessionId &&
      sessionId &&
      lead.stripeSessionId !== sessionId
    ) {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (
      hasStripeNoteToken(lead.notes, "Event", eventId) ||
      (sessionId && hasStripeNoteToken(lead.notes, "FailedSession", sessionId))
    ) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    const failNote = `[Stripe] Async payment failed.${sessionId ? ` FailedSession: ${sessionId}` : ""} Event: ${eventId}`;
    const updated = await prisma.lead.updateMany({
      where: {
        id: lead.id,
        stripeSessionId: lead.stripeSessionId,
        paymentStatus: lead.paymentStatus,
        notes: lead.notes,
      },
      data: {
        paymentStatus: "failed",
        notes: appendNote(lead.notes, failNote),
      },
    });

    if (updated.count > 0) {
      return { status: "failed_recorded", leadId: lead.id };
    }

    lead = await prisma.lead.findUnique({ where: { id: lead.id } });
  }

  if (!lead) {
    return { status: "lead_not_found" };
  }
  if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
    return { status: "ignored_already_settled", leadId: lead.id };
  }
  throw new WebhookConcurrencyError("checkout.session.async_payment_failed", lead.id);
}

async function handleCheckoutExpired(
  prisma: WebhookPrismaClient,
  session: Stripe.Checkout.Session,
  eventId: string
): Promise<WebhookProcessOutcome> {
  const sessionId = typeof session.id === "string" ? session.id.trim() : "";
  if (!sessionId) {
    return { status: "skipped_missing_identifier" };
  }

  let lead = await prisma.lead.findUnique({
    where: { stripeSessionId: sessionId },
  });
  if (!lead) {
    return { status: "lead_not_found" };
  }

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS && lead; attempt++) {
    if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (
      hasStripeNoteToken(lead.notes, "Event", eventId) ||
      hasStripeNoteToken(lead.notes, "ExpiredSession", sessionId)
    ) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    if (lead.paymentStatus !== "pending" || lead.stripeSessionId !== sessionId) {
      return { status: "ignored_not_paid", leadId: lead.id };
    }

    const expiredNote = `[Stripe] Checkout session expired. ExpiredSession: ${sessionId} Event: ${eventId}`;
    const updated = await prisma.lead.updateMany({
      where: {
        id: lead.id,
        stripeSessionId: sessionId,
        paymentStatus: "pending",
        notes: lead.notes,
      },
      data: {
        paymentStatus: "failed",
        notes: appendNote(lead.notes, expiredNote),
      },
    });

    if (updated.count > 0) {
      return { status: "failed_recorded", leadId: lead.id };
    }

    lead = await prisma.lead.findUnique({ where: { id: lead.id } });
  }

  if (!lead) {
    return { status: "lead_not_found" };
  }
  if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
    return { status: "ignored_already_settled", leadId: lead.id };
  }
  if (lead.paymentStatus !== "pending" || lead.stripeSessionId !== sessionId) {
    return { status: "ignored_not_paid", leadId: lead.id };
  }
  throw new WebhookConcurrencyError("checkout.session.expired", lead.id);
}

async function handlePaymentIntentFailed(
  prisma: WebhookPrismaClient,
  failedIntent: Stripe.PaymentIntent,
  eventId: string
): Promise<WebhookProcessOutcome> {
  const failEmail = normalizeEmail(
    failedIntent.receipt_email ||
      failedIntent.last_payment_error?.payment_method?.billing_details?.email ||
      failedIntent.metadata?.email
  );
  const leadId = failedIntent.metadata?.leadId?.trim() || null;
  const stripeCustomerId = extractStripeId(failedIntent.customer);
  const failReason =
    failedIntent.last_payment_error?.message || "Unknown failure";
  const unpaidLeadFilter = {
    OR: [
      { paymentStatus: null },
      { paymentStatus: "pending" },
      { paymentStatus: "failed" },
    ],
  };

  let lead: WebhookLeadRecord | null = null;
  if (leadId) {
    lead = await prisma.lead.findUnique({ where: { id: leadId } });
  }
  if (!lead && stripeCustomerId) {
    lead =
      (await prisma.lead.findFirst({
        where: { stripeCustomerId, ...unpaidLeadFilter },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.lead.findFirst({
        where: { stripeCustomerId },
        orderBy: { createdAt: "desc" },
      }));
  }
  if (!lead && failedIntent.id) {
    lead = await findLeadByPaymentIntentNote(prisma, failedIntent.id);
  }
  if (!lead && failEmail) {
    lead =
      (await prisma.lead.findFirst({
        where: {
          email: { equals: failEmail, mode: "insensitive" },
          ...unpaidLeadFilter,
        },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.lead.findFirst({
        where: { email: { equals: failEmail, mode: "insensitive" } },
        orderBy: { createdAt: "desc" },
      }));
  }

  if (!lead) {
    return { status: "lead_not_found" };
  }

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS && lead; attempt++) {
    if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (
      lead.paymentStatus === "pending" &&
      lead.stripeSessionId &&
      failedIntent.metadata?.checkoutSessionId?.trim() !== lead.stripeSessionId
    ) {
      return { status: "ignored_already_settled", leadId: lead.id };
    }

    if (
      hasStripeNoteToken(lead.notes, "Event", eventId) ||
      (failedIntent.id &&
        hasStripeNoteToken(lead.notes, "FailedPI", failedIntent.id))
    ) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    const failNote = `[Stripe] Payment failed: ${failReason}.${failedIntent.id ? ` FailedPI: ${failedIntent.id}` : ""} Event: ${eventId}`;
    const updated = await prisma.lead.updateMany({
      where: {
        id: lead.id,
        stripeSessionId: lead.stripeSessionId,
        paymentStatus: lead.paymentStatus,
        notes: lead.notes,
      },
      data: {
        paymentStatus: "failed",
        notes: appendNote(lead.notes, failNote),
      },
    });

    if (updated.count > 0) {
      return { status: "failed_recorded", leadId: lead.id };
    }

    lead = await prisma.lead.findUnique({ where: { id: lead.id } });
  }

  if (!lead) {
    return { status: "lead_not_found" };
  }
  if (lead.paymentStatus === "paid" || lead.paymentStatus === "refunded") {
    return { status: "ignored_already_settled", leadId: lead.id };
  }
  throw new WebhookConcurrencyError("payment_intent.payment_failed", lead.id);
}

function isSupersededPaymentIntent(
  notes: string | null | undefined,
  paymentIntentId: string | null
): boolean {
  if (!notes || !paymentIntentId) return false;
  if (hasStripeNoteToken(notes, "SupersededPI", paymentIntentId)) {
    return true;
  }
  const pattern = new RegExp(
    `(?:^|\\s)PI: ${escapeRegExp(paymentIntentId)}(?=\\s|$)`
  );
  const match = pattern.exec(notes);
  if (!match) return false;
  const tail = notes.slice(match.index + match[0].length);
  return /(?:^|\s)PI:\s*\S+/.test(tail);
}

async function handleChargeRefunded(
  prisma: WebhookPrismaClient,
  refundedCharge: Stripe.Charge,
  eventId: string
): Promise<WebhookProcessOutcome> {
  const amount =
    typeof refundedCharge.amount === "number" ? refundedCharge.amount : null;
  const amountRefunded =
    typeof refundedCharge.amount_refunded === "number"
      ? refundedCharge.amount_refunded
      : null;

  if (
    (amountRefunded === null || amountRefunded <= 0) &&
    refundedCharge.refunded !== true
  ) {
    return { status: "ignored_zero_refund" };
  }

  const isPartialRefund =
    refundedCharge.refunded === false ||
    (amount !== null &&
      amountRefunded !== null &&
      amount > 0 &&
      amountRefunded < amount);

  const refundEmail = normalizeEmail(
    refundedCharge.billing_details?.email || refundedCharge.receipt_email
  );
  const stripeCustomerId = extractStripeId(refundedCharge.customer);
  const paymentIntentId = extractStripeId(refundedCharge.payment_intent);
  const metadataLeadId = refundedCharge.metadata?.leadId?.trim() || null;

  let lead: WebhookLeadRecord | null = null;
  if (paymentIntentId) {
    lead = await findLeadByPaymentIntentNote(prisma, paymentIntentId, true);
  }
  if (!lead && metadataLeadId) {
    lead = await prisma.lead.findUnique({ where: { id: metadataLeadId } });
  }
  if (!lead && stripeCustomerId) {
    lead =
      (await prisma.lead.findFirst({
        where: { stripeCustomerId, paymentStatus: "paid" },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.lead.findFirst({
        where: { stripeCustomerId },
        orderBy: { createdAt: "desc" },
      }));
  }
  if (!lead && refundEmail) {
    lead =
      (await prisma.lead.findFirst({
        where: {
          email: { equals: refundEmail, mode: "insensitive" },
          paymentStatus: "paid",
        },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.lead.findFirst({
        where: { email: { equals: refundEmail, mode: "insensitive" } },
        orderBy: { createdAt: "desc" },
      }));
  }

  if (!lead) {
    return { status: "lead_not_found" };
  }

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS && lead; attempt++) {
    if (hasStripeNoteToken(lead.notes, "Event", eventId)) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    if (isPartialRefund) {
      if (lead.paymentStatus !== "paid") {
        return { status: "ignored_not_paid", leadId: lead.id };
      }

      const partialMarker = `${refundedCharge.id}:${amountRefunded ?? 0}`;
      if (hasStripeNoteToken(lead.notes, "PartialCharge", partialMarker)) {
        return { status: "duplicate_ignored", leadId: lead.id };
      }

      const partialNote = `[Stripe] Partial refund processed (${amountRefunded ?? 0}/${amount ?? 0} cents). PartialCharge: ${partialMarker} Event: ${eventId}`;
      const updated = await prisma.lead.updateMany({
        where: {
          id: lead.id,
          paymentStatus: "paid",
          notes: lead.notes,
        },
        data: {
          notes: appendNote(lead.notes, partialNote),
        },
      });

      if (updated.count > 0) {
        return { status: "partial_refund_recorded", leadId: lead.id };
      }

      lead = await prisma.lead.findUnique({ where: { id: lead.id } });
      continue;
    }

    if (
      lead.paymentStatus === "refunded" ||
      hasStripeNoteToken(lead.notes, "Charge", refundedCharge.id)
    ) {
      return { status: "duplicate_ignored", leadId: lead.id };
    }

    if (lead.paymentStatus !== "paid") {
      return { status: "ignored_not_paid", leadId: lead.id };
    }

    // If this refund corresponds to an earlier payment superseded by a newer purchase on the same lead,
    // record the refund for auditability without revoking the newer paid purchase.
    if (isSupersededPaymentIntent(lead.notes, paymentIntentId)) {
      const priorNote = `[Stripe] Refund processed for prior charge. Charge: ${refundedCharge.id} Event: ${eventId}`;
      const updated = await prisma.lead.updateMany({
        where: {
          id: lead.id,
          paymentStatus: "paid",
          notes: lead.notes,
        },
        data: {
          notes: appendNote(lead.notes, priorNote),
        },
      });
      if (updated.count > 0) {
        return { status: "partial_refund_recorded", leadId: lead.id };
      }
      lead = await prisma.lead.findUnique({ where: { id: lead.id } });
      continue;
    }

    const refundNote = `[Stripe] Refund processed. Charge: ${refundedCharge.id} Event: ${eventId}`;
    const updated = await prisma.lead.updateMany({
      where: {
        id: lead.id,
        paymentStatus: "paid",
        notes: lead.notes,
      },
      data: {
        paymentStatus: "refunded",
        status: "REFUNDED",
        notes: appendNote(lead.notes, refundNote),
      },
    });

    if (updated.count > 0) {
      return { status: "refunded", leadId: lead.id };
    }

    lead = await prisma.lead.findUnique({ where: { id: lead.id } });
  }

  if (!lead) {
    return { status: "lead_not_found" };
  }
  if (lead.paymentStatus === "refunded") {
    return { status: "duplicate_ignored", leadId: lead.id };
  }
  if (lead.paymentStatus !== "paid") {
    return { status: "ignored_not_paid", leadId: lead.id };
  }
  throw new WebhookConcurrencyError("charge.refunded", lead.id);
}

export async function processStripeWebhookEvent(
  event: Stripe.Event,
  prisma: WebhookPrismaClient
): Promise<WebhookProcessOutcome> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (
        session.payment_status === "paid" ||
        session.payment_status === "no_payment_required"
      ) {
        return handleCheckoutSettled(prisma, session, event.id);
      }
      if (session.payment_status === "unpaid") {
        return handleCheckoutPending(prisma, session, event.id);
      }
      return { status: "unhandled", eventType: `${event.type}:${session.payment_status}` };
    }

    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "unpaid") {
        return { status: "unhandled", eventType: `${event.type}:unpaid` };
      }
      return handleCheckoutSettled(prisma, session, event.id);
    }

    case "checkout.session.async_payment_failed": {
      const session = event.data.object as Stripe.Checkout.Session;
      return handleAsyncPaymentFailed(prisma, session, event.id);
    }

    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      return handleCheckoutExpired(prisma, session, event.id);
    }

    case "payment_intent.payment_failed": {
      const failedIntent = event.data.object as Stripe.PaymentIntent;
      return handlePaymentIntentFailed(prisma, failedIntent, event.id);
    }

    case "charge.refunded": {
      const refundedCharge = event.data.object as Stripe.Charge;
      return handleChargeRefunded(prisma, refundedCharge, event.id);
    }

    default:
      return { status: "unhandled", eventType: event.type };
  }
}
