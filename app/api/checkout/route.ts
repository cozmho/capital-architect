import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { getPrismaClient } from "@/lib/prisma";
import { resolveResultsRoute } from "@/lib/email-templates";

const PRODUCTS: Record<
  string,
  { name: string; amount: number; description: string }
> = {
  intensive: {
    name: "Funding Readiness Intensive",
    amount: 150000, // $1,500
    description:
      "14-day program: entity setup, credit positioning, and underwriting prep",
  },
  roadmap: {
    name: "Funding Roadmap",
    amount: 35000, // $350
    description: "Complete funding roadmap with dashboard access",
  },
  repair_kit: {
    name: "DIY Credit Repair Guide",
    amount: 4700, // $47
    description: "Step-by-step disputation process with letter templates",
  },
};

const VALID_TIERS = new Set(["A", "B", "C"]);
const VALID_PATHS = new Set(["business", "pre-business"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export async function POST(req: Request) {
  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: "Stripe not configured" },
      { status: 503 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object" },
      { status: 400 }
    );
  }

  const body = rawBody as Record<string, unknown>;
  const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
  const normalizedEmail = rawEmail.toLowerCase();
  const rawProductType =
    typeof body.productType === "string"
      ? body.productType.trim().toLowerCase()
      : "";

  if (!normalizedEmail || !rawProductType) {
    return NextResponse.json(
      { error: "Missing required fields: email, productType" },
      { status: 400 }
    );
  }

  if (normalizedEmail.length > 254 || !EMAIL_PATTERN.test(normalizedEmail)) {
    return NextResponse.json(
      { error: "Invalid email address" },
      { status: 400 }
    );
  }

  const product = PRODUCTS[rawProductType];
  if (!product) {
    return NextResponse.json(
      { error: `Invalid productType: ${rawProductType}` },
      { status: 400 }
    );
  }

  let requestedTier: string | null = null;
  if (body.tier !== undefined && body.tier !== null && body.tier !== "") {
    if (typeof body.tier !== "string") {
      return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
    }
    const candidateTier = body.tier.trim().toUpperCase();
    if (!VALID_TIERS.has(candidateTier)) {
      return NextResponse.json(
        { error: `Invalid tier: ${candidateTier}` },
        { status: 400 }
      );
    }
    requestedTier = candidateTier;
  }

  let requestedPath: string | null = null;
  if (body.path !== undefined && body.path !== null && body.path !== "") {
    if (typeof body.path !== "string") {
      return NextResponse.json({ error: "Invalid path" }, { status: 400 });
    }
    const candidatePath = body.path.trim().toLowerCase();
    if (!VALID_PATHS.has(candidatePath)) {
      return NextResponse.json(
        { error: `Invalid path: ${candidatePath}` },
        { status: 400 }
      );
    }
    requestedPath = candidatePath;
  }

  let requestedLeadId: string | null = null;
  if (body.leadId !== undefined && body.leadId !== null && body.leadId !== "") {
    if (typeof body.leadId !== "string") {
      return NextResponse.json({ error: "Invalid leadId" }, { status: 400 });
    }
    const trimmedLeadId = body.leadId.trim();
    if (!SAFE_ID_PATTERN.test(trimmedLeadId)) {
      return NextResponse.json({ error: "Invalid leadId" }, { status: 400 });
    }
    requestedLeadId = trimmedLeadId;
  }

  let resolvedLeadId: string | null = requestedLeadId;
  let resolvedBusinessName: string | null = null;
  let resolvedPath: string | null = requestedPath;
  let resolvedLeadTier: string | null = null;

  if (process.env.DATABASE_URL) {
    const prisma = getPrismaClient();

    if (requestedLeadId) {
      let existingLead: {
        id: string;
        email: string | null;
        businessName: string;
        tier: string;
        path: string | null;
      } | null = null;

      try {
        existingLead = await prisma.lead.findUnique({
          where: { id: requestedLeadId },
          select: {
            id: true,
            email: true,
            businessName: true,
            tier: true,
            path: true,
          },
        });
      } catch (dbErr) {
        console.error("Failed to verify lead for checkout:", dbErr);
        return NextResponse.json(
          { error: "Unable to verify lead" },
          { status: 500 }
        );
      }

      if (existingLead) {
        const storedEmail = existingLead.email?.trim().toLowerCase() || null;
        if (storedEmail && storedEmail !== normalizedEmail) {
          return NextResponse.json(
            { error: "Lead does not match checkout email" },
            { status: 403 }
          );
        }
        resolvedLeadId = existingLead.id;
        resolvedBusinessName = existingLead.businessName?.trim() || null;
        resolvedLeadTier = VALID_TIERS.has(existingLead.tier)
          ? existingLead.tier
          : null;
        const normalizedDbPath = existingLead.path?.trim().toLowerCase() || "";
        if (!resolvedPath && VALID_PATHS.has(normalizedDbPath)) {
          resolvedPath = normalizedDbPath;
        }
      } else {
        resolvedLeadId = null;
      }
    }

    if (!resolvedLeadId) {
      try {
        const unpaidFilter = {
          OR: [
            { paymentStatus: null },
            { paymentStatus: "pending" },
            { paymentStatus: "failed" },
          ],
        };
        const matchedLead =
          (await prisma.lead.findFirst({
            where: {
              email: { equals: normalizedEmail, mode: "insensitive" },
              source: { not: "lead_magnet_blueprint" },
              ...unpaidFilter,
            },
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              businessName: true,
              tier: true,
              path: true,
            },
          })) ??
          (await prisma.lead.findFirst({
            where: {
              email: { equals: normalizedEmail, mode: "insensitive" },
              ...unpaidFilter,
            },
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              businessName: true,
              tier: true,
              path: true,
            },
          }));

        if (matchedLead) {
          resolvedLeadId = matchedLead.id;
          resolvedBusinessName = matchedLead.businessName?.trim() || null;
          resolvedLeadTier = VALID_TIERS.has(matchedLead.tier)
            ? matchedLead.tier
            : null;
          const normalizedMatchedPath =
            matchedLead.path?.trim().toLowerCase() || "";
          if (!resolvedPath && VALID_PATHS.has(normalizedMatchedPath)) {
            resolvedPath = normalizedMatchedPath;
          }
        }
      } catch (dbErr) {
        console.warn("Optional checkout lead lookup failed:", dbErr);
      }
    }
  }

  const defaultTierForProduct =
    rawProductType === "repair_kit" ||
    (rawProductType === "roadmap" && resolvedPath === "pre-business")
      ? "C"
      : "B";

  const finalTier =
    requestedTier || resolvedLeadTier || defaultTierForProduct;

  const tierRoute = resolveResultsRoute(finalTier, resolvedPath);

  const rawBaseUrl =
    process.env.NEXT_PUBLIC_BASE_URL?.trim() || "https://capitalarchitect.tech";
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");

  const metadata: Record<string, string> = {
    leadId: resolvedLeadId || "",
    tier: finalTier,
    productType: rawProductType,
  };
  if (resolvedBusinessName) {
    metadata.businessName = resolvedBusinessName;
  }

  if (
    body.idempotencyKey !== undefined &&
    body.idempotencyKey !== null &&
    typeof body.idempotencyKey !== "string"
  ) {
    return NextResponse.json(
      { error: "Invalid idempotencyKey" },
      { status: 400 }
    );
  }
  const headerIdempotencyKey = req.headers.get("idempotency-key")?.trim();
  const bodyIdempotencyKey =
    typeof body.idempotencyKey === "string"
      ? body.idempotencyKey.trim()
      : "";
  const idempotencyKey = headerIdempotencyKey || bodyIdempotencyKey || "";
  if (idempotencyKey.length > 255) {
    return NextResponse.json(
      { error: "Invalid idempotencyKey" },
      { status: 400 }
    );
  }

  const requestOptions: Stripe.RequestOptions | undefined = idempotencyKey
    ? { idempotencyKey }
    : undefined;

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: normalizedEmail,
        ...(resolvedLeadId ? { client_reference_id: resolvedLeadId } : {}),
        metadata,
        payment_intent_data: {
          metadata: {
            leadId: resolvedLeadId || "",
            email: normalizedEmail,
            tier: finalTier,
            productType: rawProductType,
          },
        },
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: product.name,
                description: product.description,
              },
              unit_amount: product.amount,
            },
            quantity: 1,
          },
        ],
        success_url: `${baseUrl}/assess/results/${tierRoute}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/assess/results/${tierRoute}?payment=cancelled`,
      },
      requestOptions
    );

    if (!session.url) {
      return NextResponse.json(
        { error: "Checkout session did not return a redirect URL" },
        { status: 502 }
      );
    }

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    console.error("Checkout session creation failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to create checkout session",
      },
      { status: 500 }
    );
  }
}
