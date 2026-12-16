/**
 * Pure utility functions and compliance copy for the /audit ($497) conversion flow.
 */

export const AUDIT_PRODUCT = {
  name: "Business Funding Readiness Audit",
  priceFormatted: "$497",
  priceAmount: 497,
  badgeText: "FLAT-FEE DIAGNOSTIC",
  turnaroundTime: "48-72 Business Hours",
  deliverables: [
    {
      title: "Business Funding Readiness Analysis",
      description:
        "Comprehensive structural evaluation of entity standing, EIN credit profile, banking tier, and cash-flow fundability.",
    },
    {
      title: "Lender-Sequencing Roadmap",
      description:
        "Strategic matching with Tier 1 through Tier 3 institutional and alternative lenders, inquiry pacing, and underwriting targets.",
    },
    {
      title: "90-Day Execution Action Plan",
      description:
        "Deterministic milestone roadmap detailing exact operational and capital-readiness targets to reach Tier A funding qualification.",
    },
  ],
  disclaimer:
    "Educational estimate, not a lending decision or guarantee. Capital Architect is a financial technology and business analytics platform, not a credit repair organization, lender, broker, or financial advisor. All materials, diagnostics, and reports are strictly educational.",
} as const;

export interface AuditCheckoutParams {
  tierBUrl?: string | null;
  membershipUrl?: string | null;
  fallbackUrl?: string;
}

/**
 * Resolves the target checkout URL for the $497 audit.
 * Precedence: NEXT_PUBLIC_TIER_B_STRIPE_URL -> NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL -> fallbackUrl ("/assess")
 */
export function resolveAuditCheckoutUrl(options?: AuditCheckoutParams): string {
  const tierB =
    options?.tierBUrl !== undefined
      ? options.tierBUrl
      : process.env.NEXT_PUBLIC_TIER_B_STRIPE_URL;
  const membership =
    options?.membershipUrl !== undefined
      ? options.membershipUrl
      : process.env.NEXT_PUBLIC_MEMBERSHIP_CHECKOUT_URL;
  const fallback = options?.fallbackUrl || "/assess";

  const candidate = (tierB && tierB.trim()) || (membership && membership.trim());
  return candidate || fallback;
}

/**
 * Validates whether a redirect URL is safe to navigate to.
 */
export function isSafeAuditRedirect(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return true;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }
  return trimmed.startsWith("mailto:");
}

/**
 * Safely appends prefill query parameters to an external checkout URL (e.g. Stripe checkout or payment link).
 */
export function buildStripeCheckoutUrl(
  baseUrl: string,
  prefill?: {
    email?: string;
    leadId?: string;
  }
): string {
  if (!baseUrl || baseUrl.startsWith("/") || baseUrl.startsWith("mailto:")) {
    return baseUrl;
  }

  try {
    const url = new URL(baseUrl);
    if (prefill?.email && prefill.email.includes("@")) {
      url.searchParams.set("prefilled_email", prefill.email.trim().toLowerCase());
    }
    if (prefill?.leadId) {
      url.searchParams.set("client_reference_id", prefill.leadId.trim());
    }
    return url.toString();
  } catch {
    return baseUrl;
  }
}
