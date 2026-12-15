"use server";

import {
  runVerdicAudit,
  type LeadInput,
  type VerdicScorecard,
} from "../../src/lib/verdic/orchestrator";

// ============================================================================
// VERDIC™ SCORING ENGINE — SERVER-ONLY
// ============================================================================
// This file runs EXCLUSIVELY on the server. The canonical scoring weights,
// tier thresholds, and input validation live in @/lib/scoring-logic.
//
// All prospect submissions are persisted to Postgres idempotently.
// ============================================================================

import { getPrismaClient } from "@/lib/prisma";
import {
  calculateVerdicScoreSync,
  validateVerdicFormData,
  type BusinessFormData,
  type PreBusinessFormData,
  type IntakeFormData,
  type VerdicResult,
} from "@/lib/scoring-logic";
import { sendAssessmentCompleteEmail, sendAdminNewLeadAlert } from "./emails";

const prisma = getPrismaClient();
const DUPLICATE_SUBMISSION_WINDOW_MS = 5 * 60 * 1000;

export type {
  BusinessFormData,
  PreBusinessFormData,
  IntakeFormData,
  VerdicResult,
};

function sanitizePromptField(value: string, maxLength = 120): string {
  return value.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLength);
}

// ============================================================================
// SCORING ENGINE
// ============================================================================
export async function calculateVerdicScore(
  formData: IntakeFormData
): Promise<VerdicResult> {
  const validation = validateVerdicFormData(formData);
  if (!validation.ok) {
    const firstError =
      Object.values(validation.errors)[0] || "Invalid assessment input.";
    throw new Error(`Invalid assessment input: ${firstError}`);
  }

  const cleanData = validation.data;
  const result = calculateVerdicScoreSync(cleanData);

  let leadId: string | undefined;
  let isDuplicateSubmission = false;

  try {
    const existingLead = await prisma.lead.findFirst({
      where: {
        email: { equals: cleanData.email, mode: "insensitive" },
        source: "verdic_intake",
        paymentStatus: null,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fundabilityScore: true,
        tier: true,
        path: true,
        updatedAt: true,
      },
    });

    const businessName =
      cleanData.path === "business" ? cleanData.businessName : "Pre-Business";

    if (existingLead) {
      leadId = existingLead.id;
      const ageMs = Date.now() - existingLead.updatedAt.getTime();
      isDuplicateSubmission =
        ageMs >= 0 &&
        ageMs < DUPLICATE_SUBMISSION_WINDOW_MS &&
        existingLead.fundabilityScore === result.score &&
        existingLead.tier === result.tier &&
        existingLead.path === cleanData.path;

      if (!isDuplicateSubmission) {
        await prisma.lead.update({
          where: { id: existingLead.id },
          data: {
            path: cleanData.path,
            ownerName: cleanData.fullName,
            email: cleanData.email,
            phone: cleanData.phone || null,
            businessName,
            fundabilityScore: result.score,
            tier: result.tier,
            hasMetro2Errors: result.hasMetro2Errors,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Json field accepts any serializable value
            rawInput: cleanData as any,
            status: "VERDIC_SCORED",
          },
        });
      }
    } else {
      const lead = await prisma.lead.create({
        data: {
          path: cleanData.path,
          ownerName: cleanData.fullName,
          email: cleanData.email,
          phone: cleanData.phone || null,
          businessName,
          fundabilityScore: result.score,
          tier: result.tier,
          hasMetro2Errors: result.hasMetro2Errors,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Json field accepts any serializable value
          rawInput: cleanData as any,
          status: "VERDIC_SCORED",
          source: "verdic_intake",
        },
      });
      leadId = lead.id;
    }
  } catch (error) {
    console.error("Database Error: Failed to save lead.", error);
  }

  // Dispatch emails in parallel unless this is a rapid duplicate resubmission
  if (!isDuplicateSubmission) {
    const emailResults = await Promise.allSettled([
      sendAssessmentCompleteEmail(
        cleanData.email,
        cleanData.fullName,
        result.score,
        result.tier,
        result.route
      ),
      sendAdminNewLeadAlert({
        name: cleanData.fullName,
        email: cleanData.email,
        score: result.score,
        tier: result.tier,
        path: cleanData.path,
      }),
    ]);

    for (const outcome of emailResults) {
      if (outcome.status === "rejected") {
        console.error("Post-scoring email error (non-blocking):", outcome.reason);
      }
    }
  }

  return { ...result, leadId };
}

// ============================================================================
// AI VERDIC AUDIT — FreeLLMAPI Multi-Agent Enrichment
// ============================================================================
function mapIntakeToLeadInput(formData: IntakeFormData): LeadInput {
  const creditMap: Record<string, number> = {
    "750+": 760,
    "700-749": 725,
    "650-699": 675,
    "600-649": 625,
    "below-600": 560,
    "not-sure": 640,
  };

  const creditScore = creditMap[formData.creditScoreRange] ?? 640;

  if (formData.path === "pre-business") {
    return {
      businessName:
        sanitizePromptField(formData.buildingToward) || "Pre-Business Applicant",
      einAgeMonths: formData.hasEIN === "yes" ? 6 : 0,
      monthlyRevenue: 0,
      creditScore,
      notes: `Pre-business path. Target: ${sanitizePromptField(formData.capitalTarget, 40)}. Obstacle: ${sanitizePromptField(formData.biggestObstacle, 200)}. Metro2 errors: ${formData.hasMetro2Errors}.`,
    };
  }

  const ageMap: Record<string, number> = {
    "5+": 66,
    "3-5": 48,
    "1-2": 18,
    "less-than-1": 6,
    "not-started": 0,
  };

  const revMap: Record<string, number> = {
    "50k+": 60000,
    "15k-50k": 30000,
    "5k-15k": 10000,
    "under-5k": 3000,
    "inconsistent": 2500,
  };

  return {
    businessName:
      sanitizePromptField(formData.businessName) || "Unnamed Business",
    einAgeMonths:
      formData.hasEIN === "yes" ? (ageMap[formData.businessAge] ?? 0) : 0,
    monthlyRevenue:
      formData.revenueRange === "pre-revenue"
        ? 0
        : (revMap[formData.monthlyRevenue] ?? 0),
    creditScore,
    notes: `Entity: ${formData.businessType}. Industry: ${sanitizePromptField(formData.industry, 80)}. Target: ${sanitizePromptField(formData.capitalTarget, 40)}. Metro2 errors: ${formData.hasMetro2Errors}. Collections: ${formData.hasCollections}.`,
  };
}

export async function runAiVerdicAudit(
  formData: IntakeFormData
): Promise<
  { ok: true; scorecard: VerdicScorecard } | { ok: false; error: string }
> {
  const validation = validateVerdicFormData(formData);
  if (!validation.ok) {
    const firstError =
      Object.values(validation.errors)[0] || "Invalid assessment input.";
    return { ok: false, error: firstError };
  }

  try {
    const lead = mapIntakeToLeadInput(validation.data);
    const scorecard = await runVerdicAudit(lead, 2);
    return { ok: true, scorecard };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "AI Verdic audit failed.";
    console.error("[runAiVerdicAudit]", message);
    return { ok: false, error: message };
  }
}
