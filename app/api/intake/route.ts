import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { getPrismaClient } from "@/lib/prisma";
import {
  assignTier,
  normalizeText,
  normalizeYesNo,
  parseUtilizationBand,
  type IntakePayload,
} from "@/lib/scoring-logic";

type IntakeSource = "website" | "google" | "calendly" | "unknown";

function getStableLeadId(payload: IntakePayload): string {
  const businessName = payload.businessName ?? payload.leadName ?? "unknown";
  const seed = payload.sourceLeadId ?? `${businessName}|${payload.ficoBand ?? ""}|${payload.utilizationBand ?? ""}`;
  const digest = createHash("sha256").update(seed).digest("hex").slice(0, 24);
  return `intake_${digest}`;
}

function normalizeSource(value?: string): IntakeSource {
  if (!value) return "unknown";

  const normalized = normalizeText(value);
  if (normalized.includes("website") || normalized.includes("web")) return "website";
  if (normalized.includes("google") || normalized.includes("form") || normalized.includes("sheet")) return "google";
  if (normalized.includes("calendly")) return "calendly";

  return "unknown";
}

function inferSourceFromLeadId(sourceLeadId?: string): IntakeSource {
  if (!sourceLeadId) return "unknown";

  const normalized = normalizeText(sourceLeadId);
  if (normalized.includes("form") || normalized.includes("google")) return "google";
  if (normalized.includes("calendly")) return "calendly";

  return "unknown";
}

function resolveSource(payload: IntakePayload): IntakeSource {
  const explicit = normalizeSource(payload.source);
  if (explicit !== "unknown") return explicit;

  const inferred = inferSourceFromLeadId(payload.sourceLeadId);
  if (inferred !== "unknown") return inferred;

  return "website";
}

function toStatusFromSource(source: IntakeSource): string {
  if (source === "website") return "INTAKE_WEBSITE";
  if (source === "google") return "INTAKE_GOOGLE";
  if (source === "calendly") return "INTAKE_CALENDLY";
  return "INTAKE_FORM";
}

function isSameOriginBrowserRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    const requestUrl = new URL(request.url);
    return origin === requestUrl.origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const prisma = getPrismaClient();
  const configuredApiKey = process.env.INTAKE_API_KEY;
  const requestApiKey = request.headers.get("x-intake-key");

  const isAuthorizedByApiKey = Boolean(configuredApiKey && requestApiKey === configuredApiKey);
  const isAuthorizedBrowserPost = isSameOriginBrowserRequest(request);

  if (configuredApiKey && !isAuthorizedByApiKey && !isAuthorizedBrowserPost) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: IntakePayload;
  try {
    payload = (await request.json()) as IntakePayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const businessName = payload.businessName?.trim() || payload.leadName?.trim();
  if (!businessName) {
    return NextResponse.json({ error: "leadName or businessName is required" }, { status: 400 });
  }

  const tier = assignTier(payload);
  const source = resolveSource(payload);
  const status = toStatusFromSource(source);

  // Validate numeric fields before database insertion
  const adbValue = parseUtilizationBand(payload.utilizationBand) ?? 0;
  const nsfsValue = normalizeYesNo(payload.recentLates) === "yes" ? 1 : 0;

  if (!Number.isInteger(adbValue) || adbValue < 0 || adbValue > 100) {
    return NextResponse.json(
      { error: "Invalid adb value - must be integer between 0 and 100" },
      { status: 400 }
    );
  }

  if (!Number.isInteger(nsfsValue) || (nsfsValue !== 0 && nsfsValue !== 1)) {
    return NextResponse.json(
      { error: "Invalid nsfs value - must be 0 or 1" },
      { status: 400 }
    );
  }

  const lead = await prisma.lead.upsert({
    where: { id: getStableLeadId(payload) },
    update: {
      businessName,
      tier,
      status,
      adb: adbValue,
      nsfs: nsfsValue,
    },
    create: {
      id: getStableLeadId(payload),
      businessName,
      tier,
      status,
      adb: adbValue,
      nsfs: nsfsValue,
    },
  });

  try {
    revalidatePath("/dashboard/admin/scoring");
  } catch (revalidationError) {
    console.error("Intake revalidation warning:", revalidationError);
  }

  return NextResponse.json({
    ok: true,
    leadId: lead.id,
    assignedTier: lead.tier,
    source,
  });
}
