"use server";

// ============================================================================
// VERDIC™ SCORING ENGINE — SERVER-ONLY
// ============================================================================
// This file runs EXCLUSIVELY on the server. The scoring weights, tier
// thresholds, and underwriting logic are defined in @/lib/scoring-logic.
//
// All prospect submissions are immediately saved to the Postgres database.
// ============================================================================

import { getPrismaClient } from "@/lib/prisma";
import { sendAssessmentCompleteEmail, sendAdminNewLeadAlert } from "./emails";
import {
  calculateVerdicScoreSync,
  type BusinessFormData,
  type PreBusinessFormData,
  type IntakeFormData,
  type VerdicResult,
} from "@/lib/scoring-logic";

const prisma = getPrismaClient();

export type {
  BusinessFormData,
  PreBusinessFormData,
  IntakeFormData,
  VerdicResult,
};

// ============================================================================
// SCORING ENGINE (Server Action)
// ============================================================================
export async function calculateVerdicScore(
  formData: IntakeFormData
): Promise<VerdicResult> {
  const result = calculateVerdicScoreSync(formData);

  let leadId: string | undefined;

  try {
    const lead = await prisma.lead.create({
      data: {
        path: formData.path,
        ownerName: formData.fullName,
        email: formData.email,
        phone: formData.phone || null,
        businessName: (formData as BusinessFormData).businessName || "Pre-Business",
        fundabilityScore: result.score,
        tier: result.tier,
        hasMetro2Errors: result.hasMetro2Errors,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Json field accepts any serializable value
        rawInput: formData as any,
        status: "VERDIC_SCORED",
        source: "verdic_intake",
      },
    });
    leadId = lead.id;
  } catch (error) {
    console.error("Database Error: Failed to save lead.", error);
  }

  // Fire emails asynchronously — never block the scoring response
  try {
    await sendAssessmentCompleteEmail(
      formData.email,
      formData.fullName,
      result.score,
      result.tier,
      result.route
    );
    await sendAdminNewLeadAlert({
      name: formData.fullName,
      email: formData.email,
      score: result.score,
      tier: result.tier,
      path: formData.path,
    });
  } catch (emailError) {
    console.error("Post-scoring email error (non-blocking):", emailError);
  }

  return { ...result, leadId };
}
