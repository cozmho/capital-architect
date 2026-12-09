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

/**
 * Calculates the fundability score based on baseline criteria.
 * Starts at 100 and applies deductions/bonuses.
 */
export function calculateFundabilityScoreSync(input: ScoringInput): number {
  let score = 100;

  // 1. Credit Quality (FICO) - High Impact
  if (input.ficoScore) {
    const fico = Math.max(300, Math.min(850, input.ficoScore));
    if (fico >= 740) score += 5;
    else if (fico < 700) score -= 10;
    else if (fico < 640) score -= 20;
    else if (fico < 580) score -= 40;
  }

  // 2. Metro 2 Compliance Errors - Critical Impact
  if (input.metro2ErrorCount) {
    const errors = Math.max(0, input.metro2ErrorCount);
    score -= errors * 10;
  }

  // 3. Underwriting (Inquiries) - Medium Impact
  if (input.recentInquiries !== null && input.recentInquiries !== undefined) {
    const inquiries = Math.max(0, input.recentInquiries);
    if (inquiries >= 5) score -= 20;
    else if (inquiries >= 3) score -= 10;
    else if (inquiries >= 1) score -= 5;
  }

  // 4. Revenue & Stability - Positive Impact
  if (input.monthlyRevenue) {
    const revenue = Math.max(0, input.monthlyRevenue);
    if (revenue >= 50000) score += 10;
    else if (revenue >= 10000) score += 5;
  }

  if (input.timeInBusiness) {
    const months = Math.max(0, input.timeInBusiness);
    if (months >= 24) score += 10;
    else if (months >= 12) score += 5;
  }

  // 5. Entity Structure
  if (input.entityType === "LLC" || input.entityType === "Corporation") score += 5;
  else if (input.entityType === "Private Trust") score += 10;
  else if (!input.entityType || input.entityType === "Sole Prop" || input.entityType === "No Entity") score -= 10;

  return Math.max(0, Math.min(100, score));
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

export function scoreBusinessPathSync(data: BusinessFormData): VerdicResult {
  let score = 100;

  switch (data.creditScoreRange) {
    case "750+":      break;
    case "700-749":   score -= 5;  break;
    case "650-699":   score -= 15; break;
    case "600-649":   score -= 25; break;
    case "below-600": score -= 40; break;
    case "not-sure":  score -= 20; break;
  }

  const hasMetro2Errors = data.hasMetro2Errors === "yes";
  if (hasMetro2Errors) score -= 12;
  else if (data.hasMetro2Errors === "not-sure") score -= 6;

  switch (data.hardInquiries) {
    case "0":    break;
    case "1-2":  score -= 4;  break;
    case "3-5":  score -= 10; break;
    case "6-10": score -= 18; break;
    case "10+":  score -= 25; break;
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
  }

  switch (data.creditUtilization) {
    case "under-10": score += 2; break;
    case "10-30":    break;
    case "30-50":    score -= 4; break;
    case "50-75":    score -= 8; break;
    case "over-75":  score -= 8; break;
    case "not-sure": score -= 3; break;
  }

  switch (data.businessType) {
    case "llc":                  score += 3; break;
    case "s-corp":               score += 5; break;
    case "c-corp":               score += 5; break;
    case "partnership":          score += 1; break;
    case "sole-proprietorship":  score -= 3; break;
    case "not-formed":           score -= 8; break;
  }

  switch (data.businessAge) {
    case "5+":          score += 5;  break;
    case "3-5":         score += 3;  break;
    case "1-2":         break;
    case "less-than-1": score -= 5;  break;
    case "not-started": score -= 10; break;
  }

  switch (data.revenueRange) {
    case "1m+":        score += 5;  break;
    case "500k-1m":    score += 3;  break;
    case "150k-500k":  score += 1;  break;
    case "50k-150k":   break;
    case "under-50k":  score -= 3;  break;
    case "pre-revenue": score -= 8; break;
  }

  switch (data.monthlyRevenue) {
    case "50k+":          score += 3; break;
    case "15k-50k":       score += 1; break;
    case "5k-15k":        break;
    case "under-5k":      score -= 3; break;
    case "inconsistent":  score -= 5; break;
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
  }

  if (data.hasFiledBusinessTaxes === "yes") score += 6;
  else if (data.hasFiledBusinessTaxes === "no") score -= 5;

  if (data.hasOpenBusinessLoans === "yes") score += 2;

  switch (data.existingBusinessCredit) {
    case "multiple": score += 5; break;
    case "1-2":      score += 2; break;
    case "none":     score -= 3; break;
  }

  if (data.deniedFunding === "yes") score -= 5;

  score = Math.max(0, Math.min(100, score));

  let tier: "A" | "B" | "C";
  let route: "ready" | "prep" | "repair";
  if (score >= 80) { tier = "A"; route = "ready"; }
  else if (score >= 65) { tier = "B"; route = "prep"; }
  else { tier = "C"; route = "repair"; }

  const complianceItems: VerdicResult["complianceItems"] = [
    { id: "ein", label: "Tax ID (EIN)", status: data.hasEIN === "yes" ? "pass" : "fail", description: "Business EIN registration" },
    { id: "bank", label: "Business Bank", status: data.hasBusinessBank === "yes" ? "pass" : "fail", description: "Dedicated commercial banking" },
    { id: "address", label: "Business Address", status: data.addressType === "commercial" || data.addressType === "virtual-office" ? "pass" : "fail", description: "Professional address requirement" },
    { id: "duns", label: "D-U-N-S Number", status: data.hasDUNS === "yes" ? "pass" : "fail", description: "Registration with D&B" },
    { id: "taxes", label: "Business Taxes", status: data.hasFiledBusinessTaxes === "yes" ? "pass" : "fail", description: "Tax compliance standing" },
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
  }

  const hasMetro2Errors = data.hasMetro2Errors === "yes";
  if (hasMetro2Errors) score -= 12;
  else if (data.hasMetro2Errors === "not-sure") score -= 6;

  switch (data.hardInquiries) {
    case "0":    break;
    case "1-2":  score -= 4;  break;
    case "3-5":  score -= 10; break;
    case "6-10": score -= 18; break;
    case "10+":  score -= 25; break;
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
  }

  switch (data.creditUtilization) {
    case "under-10": score += 2; break;
    case "10-30":    break;
    case "30-50":    score -= 4; break;
    case "50-75":    score -= 8; break;
    case "over-75":  score -= 8; break;
    case "not-sure": score -= 3; break;
  }

  if (data.hasEIN === "yes") score += 4;
  else if (data.hasEIN === "whats-that") score -= 8;
  else score -= 8;

  if (data.hasBusinessBank === "yes") score += 3;
  else score -= 6;

  if (data.hasBusinessName === "no") score -= 2;

  score = Math.max(0, Math.min(100, score));

  let tier: "A" | "B" | "C";
  let route: "ready" | "prep" | "repair" | "prelaunch";
  if (score >= 80) { tier = "A"; route = "ready"; }
  else if (score >= 55) { tier = "B"; route = "prep"; }
  else { tier = "C"; route = "prelaunch"; }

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
