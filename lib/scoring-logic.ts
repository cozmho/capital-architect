/**
 * PURE SCORING LOGIC
 * This file contains the "pure" algorithms for calculating scores and tiers.
 * It MUST NOT import any server-only dependencies like Prisma, Next.js headers, or Clerk.
 * This ensures the logic can be directly imported and verified in unit tests and benchmarks.
 */

// ============================== FUNDABILITY SCORE ==============================

export type ScoringInput = {
  metro2ErrorCount?: number | null;
  recentInquiries?: number | null;
  entityType?: string | null;
  ficoScore?: number | null;
  monthlyRevenue?: number | null;
  timeInBusiness?: number | null;
};

export const FUNDABILITY_TIER_THRESHOLDS = {
  A: 80,
  B: 65,
  PRE_BUSINESS_B: 55,
} as const;

export function resolveTierFromScore(
  score: number,
  path?: string | null
): "A" | "B" | "C" {
  if (score >= FUNDABILITY_TIER_THRESHOLDS.A) return "A";
  const tierBThreshold =
    path?.trim().toLowerCase() === "pre-business"
      ? FUNDABILITY_TIER_THRESHOLDS.PRE_BUSINESS_B
      : FUNDABILITY_TIER_THRESHOLDS.B;
  if (score >= tierBThreshold) return "B";
  return "C";
}

export type FundabilityScoreFactor = {
  label: string;
  value: number;
  type: "deduction" | "addition";
};

/**
 * Calculates the fundability score and its deterministic factor breakdown
 * from baseline underwriting criteria. Starts at 100 and applies deductions/bonuses.
 */
export function getFundabilityScoreBreakdown(input: ScoringInput): {
  score: number;
  factors: FundabilityScoreFactor[];
} {
  let score = 100;
  const factors: FundabilityScoreFactor[] = [];

  // 1. Credit Quality (FICO) - High Impact
  if (typeof input.ficoScore === "number" && Number.isFinite(input.ficoScore) && input.ficoScore > 0) {
    const fico = Math.max(300, Math.min(850, input.ficoScore));
    if (fico >= 740) {
      score += 5;
      factors.push({ label: `FICO Score ${fico} (740+ Prime Bonus)`, value: 5, type: "addition" });
    } else if (fico < 580) {
      score -= 40;
      factors.push({ label: `FICO Score ${fico} (<580 Subprime Penalty)`, value: 40, type: "deduction" });
    } else if (fico < 640) {
      score -= 20;
      factors.push({ label: `FICO Score ${fico} (580–639 Penalty)`, value: 20, type: "deduction" });
    } else if (fico < 700) {
      score -= 10;
      factors.push({ label: `FICO Score ${fico} (640–699 Penalty)`, value: 10, type: "deduction" });
    }
  }

  // 2. Metro 2 Compliance Errors - Critical Impact
  if (typeof input.metro2ErrorCount === "number" && Number.isFinite(input.metro2ErrorCount) && input.metro2ErrorCount > 0) {
    const errors = Math.max(0, Math.floor(input.metro2ErrorCount));
    if (errors > 0) {
      const penalty = errors * 10;
      score -= penalty;
      factors.push({
        label: `${errors} Metro 2 Error${errors === 1 ? "" : "s"} (-10 each)`,
        value: penalty,
        type: "deduction",
      });
    }
  }

  // 3. Underwriting (Inquiries) - Medium Impact
  if (typeof input.recentInquiries === "number" && Number.isFinite(input.recentInquiries)) {
    const inquiries = Math.max(0, input.recentInquiries);
    if (inquiries >= 5) {
      score -= 20;
      factors.push({ label: `${inquiries} Recent Inquiries (5+ Critical)`, value: 20, type: "deduction" });
    } else if (inquiries >= 3) {
      score -= 10;
      factors.push({ label: `${inquiries} Recent Inquiries (3–4 Moderate)`, value: 10, type: "deduction" });
    } else if (inquiries >= 1) {
      score -= 5;
      factors.push({
        label: `${inquiries} Recent Inquir${inquiries === 1 ? "y" : "ies"} (1–2 Minor)`,
        value: 5,
        type: "deduction",
      });
    }
  }

  // 4. Revenue & Stability - Positive Impact
  if (typeof input.monthlyRevenue === "number" && Number.isFinite(input.monthlyRevenue) && input.monthlyRevenue > 0) {
    const revenue = Math.max(0, input.monthlyRevenue);
    if (revenue >= 50000) {
      score += 10;
      factors.push({ label: "Monthly Revenue ($50k+ Bonus)", value: 10, type: "addition" });
    } else if (revenue >= 10000) {
      score += 5;
      factors.push({ label: "Monthly Revenue ($10k+ Bonus)", value: 5, type: "addition" });
    }
  }

  if (typeof input.timeInBusiness === "number" && Number.isFinite(input.timeInBusiness) && input.timeInBusiness > 0) {
    const months = Math.max(0, input.timeInBusiness);
    if (months >= 24) {
      score += 10;
      factors.push({ label: `Time in Business (${months} mo, 24+ mo Bonus)`, value: 10, type: "addition" });
    } else if (months >= 12) {
      score += 5;
      factors.push({ label: `Time in Business (${months} mo, 12+ mo Bonus)`, value: 5, type: "addition" });
    }
  }

  // 5. Entity Structure
  if (input.entityType === "LLC" || input.entityType === "Corporation") {
    score += 5;
    factors.push({ label: `${input.entityType} Entity Type Bonus`, value: 5, type: "addition" });
  } else if (input.entityType === "Private Trust") {
    score += 10;
    factors.push({ label: "Private Trust Bonus", value: 10, type: "addition" });
  } else if (
    !input.entityType ||
    input.entityType === "Sole Prop" ||
    input.entityType === "Sole Proprietor" ||
    input.entityType === "No Entity"
  ) {
    score -= 10;
    factors.push({
      label: `${input.entityType || "No Entity"} Structure Penalty`,
      value: 10,
      type: "deduction",
    });
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    factors,
  };
}

/**
 * Calculates the fundability score based on baseline criteria.
 * Starts at 100 and applies deductions/bonuses.
 */
export function calculateFundabilityScoreSync(input: ScoringInput): number {
  return getFundabilityScoreBreakdown(input).score;
}

export const calculateFundabilityScore = calculateFundabilityScoreSync;

// ============================== VERDIC™ SCORE ==============================

export interface BusinessFormData {
  path: "business";
  fullName: string;
  email: string;
  phone: string;
  businessName: string;
  businessType: string;
  industry: string;
  revenueRange: string;
  monthlyRevenue: string;
  businessGoal: string;
  referralSource: string;
  creditScoreRange: string;
  hasMetro2Errors: string;
  hardInquiries: string;
  hasCollections: string;
  hasBankruptcy: string;
  isAuthorizedUser: string;
  oldestAccountAge: string;
  creditUtilization: string;
  businessAge: string;
  hasBusinessBank: string;
  hasEIN: string;
  existingBusinessCredit: string;
  deniedFunding: string;
  hasDUNS: string;
  addressType: string;
  hasOpenBusinessLoans: string;
  hasFiledBusinessTaxes: string;
  capitalTarget: string;
  fundingTimeline: string;
  biggestObstacle: string;
  workedWithCompanyBefore: string;
}

export interface PreBusinessFormData {
  path: "pre-business";
  fullName: string;
  email: string;
  phone: string;
  buildingToward: string;
  referralSource: string;
  creditScoreRange: string;
  hasMetro2Errors: string;
  hardInquiries: string;
  hasCollections: string;
  hasBankruptcy: string;
  oldestAccountAge: string;
  creditUtilization: string;
  isAuthorizedUser: string;
  hasEIN: string;
  hasBusinessBank: string;
  hasBusinessName: string;
  capitalTarget: string;
  biggestObstacle: string;
}

export type IntakeFormData = BusinessFormData | PreBusinessFormData;

export interface VerdicResult {
  score: number;
  tier: "A" | "B" | "C";
  route: "ready" | "prep" | "repair" | "prelaunch";
  hasMetro2Errors: boolean;
  path: "business" | "pre-business";
  leadId?: string;
  complianceItems?: { id: string; label: string; status: "pass" | "fail" | "pending"; description: string }[];
}

export const VERDIC_ALLOWED_VALUES = {
  creditScoreRange: new Set(["750+", "700-749", "650-699", "600-649", "below-600", "not-sure"]),
  hasMetro2Errors: new Set(["yes", "no", "not-sure"]),
  hardInquiries: new Set(["0", "1-2", "3-5", "6-10", "10+"]),
  yesNo: new Set(["yes", "no"]),
  oldestAccountAge: new Set(["less-1", "1-3", "3-7", "7-10", "10+"]),
  creditUtilization: new Set(["under-10", "10-30", "30-50", "50-75", "over-75", "not-sure"]),
  businessType: new Set(["llc", "s-corp", "c-corp", "sole-proprietorship", "partnership", "not-formed"]),
  revenueRange: new Set(["pre-revenue", "under-50k", "50k-150k", "150k-500k", "500k-1m", "1m+"]),
  monthlyRevenue: new Set(["inconsistent", "under-5k", "5k-15k", "15k-50k", "50k+"]),
  businessAge: new Set(["not-started", "less-than-1", "1-2", "3-5", "5+"]),
  existingBusinessCredit: new Set(["multiple", "1-2", "none"]),
  hasDUNS: new Set(["yes", "no", "not-sure"]),
  addressType: new Set(["home", "commercial", "virtual-office", "po-box"]),
  hasFiledBusinessTaxes: new Set(["yes", "no", "not-applicable"]),
  preBusinessEIN: new Set(["yes", "no", "whats-that"]),
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export type VerdicValidationResult =
  | { ok: true; data: IntakeFormData }
  | { ok: false; errors: Record<string, string> };

export function validateVerdicFormData(input: unknown): VerdicValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: { form: "Assessment payload must be an object." } };
  }

  const raw = input as Record<string, unknown>;
  const path = raw.path;
  if (path !== "business" && path !== "pre-business") {
    return { ok: false, errors: { path: "Invalid assessment path." } };
  }

  const errors: Record<string, string> = {};
  const fullName = asTrimmedString(raw.fullName);
  const email = asTrimmedString(raw.email).toLowerCase();

  if (!fullName) errors.fullName = "Full name is required.";
  if (!email || !EMAIL_PATTERN.test(email)) errors.email = "A valid email address is required.";

  const creditScoreRange = asTrimmedString(raw.creditScoreRange);
  const hasMetro2Errors = asTrimmedString(raw.hasMetro2Errors);
  const hardInquiries = asTrimmedString(raw.hardInquiries);
  const hasCollections = asTrimmedString(raw.hasCollections);
  const hasBankruptcy = asTrimmedString(raw.hasBankruptcy);
  const isAuthorizedUser = asTrimmedString(raw.isAuthorizedUser);
  const oldestAccountAge = asTrimmedString(raw.oldestAccountAge);
  const creditUtilization = asTrimmedString(raw.creditUtilization);
  const hasBusinessBank = asTrimmedString(raw.hasBusinessBank);

  if (!VERDIC_ALLOWED_VALUES.creditScoreRange.has(creditScoreRange)) {
    errors.creditScoreRange = "Invalid credit score range.";
  }
  if (!VERDIC_ALLOWED_VALUES.hasMetro2Errors.has(hasMetro2Errors)) {
    errors.hasMetro2Errors = "Invalid Metro 2 error selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.hardInquiries.has(hardInquiries)) {
    errors.hardInquiries = "Invalid hard inquiries selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.yesNo.has(hasCollections)) {
    errors.hasCollections = "Invalid collections selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.yesNo.has(hasBankruptcy)) {
    errors.hasBankruptcy = "Invalid bankruptcy selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.yesNo.has(isAuthorizedUser)) {
    errors.isAuthorizedUser = "Invalid authorized user selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.oldestAccountAge.has(oldestAccountAge)) {
    errors.oldestAccountAge = "Invalid account age selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.creditUtilization.has(creditUtilization)) {
    errors.creditUtilization = "Invalid credit utilization selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.yesNo.has(hasBusinessBank)) {
    errors.hasBusinessBank = "Invalid business bank account selection.";
  }

  if (path === "business") {
    const businessName = asTrimmedString(raw.businessName);
    const businessType = asTrimmedString(raw.businessType);
    const revenueRange = asTrimmedString(raw.revenueRange);
    const monthlyRevenue = asTrimmedString(raw.monthlyRevenue);
    const businessAge = asTrimmedString(raw.businessAge);
    const hasEIN = asTrimmedString(raw.hasEIN);
    const existingBusinessCredit = asTrimmedString(raw.existingBusinessCredit);
    const deniedFunding = asTrimmedString(raw.deniedFunding);
    const hasDUNS = asTrimmedString(raw.hasDUNS);
    const addressType = asTrimmedString(raw.addressType);
    const hasOpenBusinessLoans = asTrimmedString(raw.hasOpenBusinessLoans);
    const hasFiledBusinessTaxes = asTrimmedString(raw.hasFiledBusinessTaxes);

    if (!businessName) errors.businessName = "Business name is required.";
    if (!VERDIC_ALLOWED_VALUES.businessType.has(businessType)) {
      errors.businessType = "Invalid business entity type.";
    }
    if (!VERDIC_ALLOWED_VALUES.revenueRange.has(revenueRange)) {
      errors.revenueRange = "Invalid revenue range.";
    }
    if (!VERDIC_ALLOWED_VALUES.monthlyRevenue.has(monthlyRevenue)) {
      errors.monthlyRevenue = "Invalid monthly revenue selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.businessAge.has(businessAge)) {
      errors.businessAge = "Invalid business age selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.yesNo.has(hasEIN)) {
      errors.hasEIN = "Invalid EIN selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.existingBusinessCredit.has(existingBusinessCredit)) {
      errors.existingBusinessCredit = "Invalid existing business credit selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.yesNo.has(deniedFunding)) {
      errors.deniedFunding = "Invalid denied funding selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.hasDUNS.has(hasDUNS)) {
      errors.hasDUNS = "Invalid D-U-N-S selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.addressType.has(addressType)) {
      errors.addressType = "Invalid business address type.";
    }
    if (!VERDIC_ALLOWED_VALUES.yesNo.has(hasOpenBusinessLoans)) {
      errors.hasOpenBusinessLoans = "Invalid open business loans selection.";
    }
    if (!VERDIC_ALLOWED_VALUES.hasFiledBusinessTaxes.has(hasFiledBusinessTaxes)) {
      errors.hasFiledBusinessTaxes = "Invalid business tax filing selection.";
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    return {
      ok: true,
      data: {
        path: "business",
        fullName,
        email,
        phone: asTrimmedString(raw.phone),
        businessName,
        businessType,
        industry: asTrimmedString(raw.industry),
        revenueRange,
        monthlyRevenue,
        businessGoal: asTrimmedString(raw.businessGoal),
        referralSource: asTrimmedString(raw.referralSource),
        creditScoreRange,
        hasMetro2Errors,
        hardInquiries,
        hasCollections,
        hasBankruptcy,
        isAuthorizedUser,
        oldestAccountAge,
        creditUtilization,
        businessAge,
        hasBusinessBank,
        hasEIN,
        existingBusinessCredit,
        deniedFunding,
        hasDUNS,
        addressType,
        hasOpenBusinessLoans,
        hasFiledBusinessTaxes,
        capitalTarget: asTrimmedString(raw.capitalTarget),
        fundingTimeline: asTrimmedString(raw.fundingTimeline),
        biggestObstacle: asTrimmedString(raw.biggestObstacle),
        workedWithCompanyBefore: asTrimmedString(raw.workedWithCompanyBefore),
      },
    };
  }

  const hasEIN = asTrimmedString(raw.hasEIN);
  const hasBusinessName = asTrimmedString(raw.hasBusinessName);

  if (!VERDIC_ALLOWED_VALUES.preBusinessEIN.has(hasEIN)) {
    errors.hasEIN = "Invalid EIN selection.";
  }
  if (!VERDIC_ALLOWED_VALUES.yesNo.has(hasBusinessName)) {
    errors.hasBusinessName = "Invalid business name selection.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      path: "pre-business",
      fullName,
      email,
      phone: asTrimmedString(raw.phone),
      buildingToward: asTrimmedString(raw.buildingToward),
      referralSource: asTrimmedString(raw.referralSource),
      creditScoreRange,
      hasMetro2Errors,
      hardInquiries,
      hasCollections,
      hasBankruptcy,
      oldestAccountAge,
      creditUtilization,
      isAuthorizedUser,
      hasEIN,
      hasBusinessBank,
      hasBusinessName,
      capitalTarget: asTrimmedString(raw.capitalTarget),
      biggestObstacle: asTrimmedString(raw.biggestObstacle),
    },
  };
}

export function scoreBusinessPathSync(data: BusinessFormData): VerdicResult {
  let score = 100;

  switch (data.creditScoreRange) {
    case "750+":      break;
    case "700-749":   score -= 5;  break;
    case "650-699":   score -= 15; break;
    case "600-649":   score -= 25; break;
    case "below-600": score -= 40; break;
    case "not-sure":  score -= 20; break;
    default:          score -= 20; break;
  }

  const hasMetro2Errors = data.hasMetro2Errors === "yes";
  if (hasMetro2Errors) score -= 12;
  else if (data.hasMetro2Errors !== "no") score -= 6;

  switch (data.hardInquiries) {
    case "0":    break;
    case "1-2":  score -= 4;  break;
    case "3-5":  score -= 10; break;
    case "6-10": score -= 18; break;
    case "10+":  score -= 25; break;
    default:     score -= 10; break;
  }

  if (data.hasCollections === "yes") score -= 15;
  if (data.hasBankruptcy === "yes") score -= 20;
  if (data.isAuthorizedUser === "yes") score += 3;

  switch (data.oldestAccountAge) {
    case "10+":    score += 3; break;
    case "7-10":   score += 2; break;
    case "3-7":    break;
    case "1-3":    score -= 5; break;
    case "less-1": score -= 5; break;
    default:       score -= 5; break;
  }

  switch (data.creditUtilization) {
    case "under-10": score += 2; break;
    case "10-30":    break;
    case "30-50":    score -= 4; break;
    case "50-75":    score -= 8; break;
    case "over-75":  score -= 8; break;
    case "not-sure": score -= 3; break;
    default:         score -= 3; break;
  }

  switch (data.businessType) {
    case "llc":                  score += 3; break;
    case "s-corp":               score += 5; break;
    case "c-corp":               score += 5; break;
    case "partnership":          score += 1; break;
    case "sole-proprietorship":  score -= 3; break;
    case "not-formed":           score -= 8; break;
    default:                     score -= 8; break;
  }

  switch (data.businessAge) {
    case "5+":          score += 5;  break;
    case "3-5":         score += 3;  break;
    case "1-2":         break;
    case "less-than-1": score -= 5;  break;
    case "not-started": score -= 10; break;
    default:            score -= 5;  break;
  }

  switch (data.revenueRange) {
    case "1m+":        score += 5;  break;
    case "500k-1m":    score += 3;  break;
    case "150k-500k":  score += 1;  break;
    case "50k-150k":   break;
    case "under-50k":  score -= 3;  break;
    case "pre-revenue": score -= 8; break;
    default:           score -= 3;  break;
  }

  switch (data.monthlyRevenue) {
    case "50k+":          score += 3; break;
    case "15k-50k":       score += 1; break;
    case "5k-15k":        break;
    case "under-5k":      score -= 3; break;
    case "inconsistent":  score -= 5; break;
    default:              score -= 3; break;
  }

  if (data.hasBusinessBank === "yes") score += 3;
  else score -= 5;

  if (data.hasEIN === "yes") score += 2;
  else score -= 4;

  if (data.hasDUNS === "yes") score += 4;
  else if (data.hasDUNS === "not-sure") score -= 2;
  else score -= 4;

  switch (data.addressType) {
    case "commercial":    score += 4; break;
    case "virtual-office": score += 1; break;
    case "home":          score -= 5; break;
    case "po-box":        score -= 3; break;
    default:              score -= 3; break;
  }

  if (data.hasFiledBusinessTaxes === "yes") score += 6;
  else if (data.hasFiledBusinessTaxes !== "not-applicable") score -= 5;

  if (data.hasOpenBusinessLoans === "yes") score += 2;

  switch (data.existingBusinessCredit) {
    case "multiple": score += 5; break;
    case "1-2":      score += 2; break;
    case "none":     score -= 3; break;
    default:         score -= 3; break;
  }

  if (data.deniedFunding === "yes") score -= 5;

  score = Math.max(0, Math.min(100, score));

  const tier = resolveTierFromScore(score, "business");
  const route: "ready" | "prep" | "repair" =
    tier === "A" ? "ready" : tier === "B" ? "prep" : "repair";

  const complianceItems: VerdicResult["complianceItems"] = [
    { id: "ein", label: "Tax ID (EIN)", status: data.hasEIN === "yes" ? "pass" : "fail", description: "Business EIN registration" },
    { id: "bank", label: "Business Bank", status: data.hasBusinessBank === "yes" ? "pass" : "fail", description: "Dedicated commercial banking" },
    { id: "address", label: "Business Address", status: data.addressType === "commercial" || data.addressType === "virtual-office" ? "pass" : "fail", description: "Professional address requirement" },
    { id: "duns", label: "D-U-N-S Number", status: data.hasDUNS === "yes" ? "pass" : "fail", description: "Registration with D&B" },
    {
      id: "taxes",
      label: "Business Taxes",
      status:
        data.hasFiledBusinessTaxes === "yes"
          ? "pass"
          : data.hasFiledBusinessTaxes === "not-applicable"
            ? "pending"
            : "fail",
      description: "Tax compliance standing",
    },
  ];

  return { score, tier, route, hasMetro2Errors, path: "business", complianceItems };
}

export const scoreBusinessPath = scoreBusinessPathSync;

export function scorePreBusinessPathSync(data: PreBusinessFormData): VerdicResult {
  let score = 85;

  switch (data.creditScoreRange) {
    case "750+":      break;
    case "700-749":   score -= 5;  break;
    case "650-699":   score -= 15; break;
    case "600-649":   score -= 25; break;
    case "below-600": score -= 40; break;
    case "not-sure":  score -= 20; break;
    default:          score -= 20; break;
  }

  const hasMetro2Errors = data.hasMetro2Errors === "yes";
  if (hasMetro2Errors) score -= 12;
  else if (data.hasMetro2Errors !== "no") score -= 6;

  switch (data.hardInquiries) {
    case "0":    break;
    case "1-2":  score -= 4;  break;
    case "3-5":  score -= 10; break;
    case "6-10": score -= 18; break;
    case "10+":  score -= 25; break;
    default:     score -= 10; break;
  }

  if (data.hasCollections === "yes") score -= 15;
  if (data.hasBankruptcy === "yes") score -= 20;
  if (data.isAuthorizedUser === "yes") score += 3;

  switch (data.oldestAccountAge) {
    case "10+":    score += 3; break;
    case "7-10":   score += 2; break;
    case "3-7":    break;
    case "1-3":    score -= 5; break;
    case "less-1": score -= 5; break;
    default:       score -= 5; break;
  }

  switch (data.creditUtilization) {
    case "under-10": score += 2; break;
    case "10-30":    break;
    case "30-50":    score -= 4; break;
    case "50-75":    score -= 8; break;
    case "over-75":  score -= 8; break;
    case "not-sure": score -= 3; break;
    default:         score -= 3; break;
  }

  if (data.hasEIN === "yes") score += 4;
  else if (data.hasEIN === "whats-that") score -= 8;
  else score -= 8;

  if (data.hasBusinessBank === "yes") score += 3;
  else score -= 6;

  if (data.hasBusinessName === "no") score -= 2;

  score = Math.max(0, Math.min(100, score));

  const tier = resolveTierFromScore(score, "pre-business");
  const route: "ready" | "prep" | "prelaunch" =
    tier === "A" ? "ready" : tier === "B" ? "prep" : "prelaunch";

  return { score, tier, route, hasMetro2Errors, path: "pre-business", complianceItems: [] };
}

export const scorePreBusinessPath = scorePreBusinessPathSync;

export function calculateVerdicScoreSync(formData: IntakeFormData): VerdicResult {
  return formData.path === "business" ? scoreBusinessPathSync(formData) : scorePreBusinessPathSync(formData);
}

export const calculateVerdicScore = calculateVerdicScoreSync;

// ============================== INTAKE TIER ASSIGNMENT ==============================

export type IntakePayload = {
  leadName?: string;
  businessName?: string;
  ficoBand?: string;
  utilizationBand?: string;
  bankruptcy?: string;
  recentLates?: string;
  sourceLeadId?: string;
  source?: string;
};

export function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeYesNo(value?: string): "yes" | "no" | "unknown" {
  if (!value) return "unknown";
  const normalized = normalizeText(value);
  if (["yes", "y", "true"].includes(normalized)) return "yes";
  if (["no", "n", "false"].includes(normalized)) return "no";
  return "unknown";
}

export function parseFicoBand(value?: string): number | null {
  if (!value) return null;
  const normalized = normalizeText(value);
  if (normalized.includes("720")) return 720;
  if (normalized.includes("680")) return 680;
  if (normalized.includes("620")) return 620;
  if (normalized.includes("under 620") || normalized.includes("<620")) return 0;
  return null;
}

export function parseUtilizationBand(value?: string): number | null {
  if (!value) return null;
  const normalized = normalizeText(value);
  if (normalized.includes("maxed")) return 100;
  if (normalized.includes("0-30") || normalized.includes("0 - 30")) return 30;
  if (normalized.includes("31-50") || normalized.includes("31 - 50")) return 50;
  if (normalized.includes("51-80") || normalized.includes("51 - 80")) return 80;
  return null;
}

export function assignTier(payload: IntakePayload): "A" | "B" | "C" | "CHECK_MANUALLY" {
  const fico = parseFicoBand(payload.ficoBand);
  const utilization = parseUtilizationBand(payload.utilizationBand);
  const bankruptcy = normalizeYesNo(payload.bankruptcy);
  const recentLates = normalizeYesNo(payload.recentLates);

  if (bankruptcy === "yes" || recentLates === "yes") return "C";
  if (fico === null || utilization === null || bankruptcy === "unknown" || recentLates === "unknown") return "CHECK_MANUALLY";
  if (fico >= 680 && utilization <= 50) return "A";
  return "B";
}
