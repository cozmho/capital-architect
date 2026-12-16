"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  CheckCircle2,
  FileText,
  Compass,
  Calendar,
  Lock,
  ArrowRight,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import { useStoredVerdicResult } from "../_components/CheckoutButton";
import {
  AUDIT_PRODUCT,
  resolveAuditCheckoutUrl,
  buildStripeCheckoutUrl,
  isSafeAuditRedirect,
} from "./audit-utils";

export default function AuditClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const storedVerdic = useStoredVerdicResult();

  // Search param fallbacks
  const paramEmail = searchParams.get("email") || "";
  const paramName = searchParams.get("name") || searchParams.get("fullName") || "";
  const paramBusiness = searchParams.get("business") || searchParams.get("businessName") || "";
  const paramTier = searchParams.get("tier") || "";
  const paramScore = searchParams.get("score") || "";
  const paramLeadId = searchParams.get("leadId") || "";

  // Merged state (sessionStorage has precedence, then searchParams, then user input)
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userFullName, setUserFullName] = useState<string | null>(null);
  const [userBusinessName, setUserBusinessName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const email = userEmail ?? (storedVerdic?.email || paramEmail);
  const fullName = userFullName ?? (storedVerdic?.fullName || paramName);
  const businessName = userBusinessName ?? (storedVerdic?.businessName || paramBusiness);
  const initialLeadId = storedVerdic?.leadId || paramLeadId;
  const resolvedTier = (storedVerdic?.tier || paramTier).toUpperCase();
  const resolvedScore = storedVerdic?.score ?? (paramScore ? parseInt(paramScore, 10) : null);

  const targetCheckoutUrl = useMemo(() => {
    return resolveAuditCheckoutUrl();
  }, []);

  const handleCheckoutClick = () => {
    setIsSubmitting(true);
    setNoticeMessage(null);

    const isExternal =
      targetCheckoutUrl.startsWith("https://") || targetCheckoutUrl.startsWith("http://");

    if (isExternal) {
      const finalUrl = buildStripeCheckoutUrl(targetCheckoutUrl, {
        email: email || undefined,
        leadId: initialLeadId || undefined,
      });

      if (isSafeAuditRedirect(finalUrl)) {
        window.location.href = finalUrl;
        return;
      }
    }

    // Fallback path when no external Stripe URL is configured in dev/staging
    if (targetCheckoutUrl.startsWith("mailto:")) {
      window.location.href = targetCheckoutUrl;
      setIsSubmitting(false);
      return;
    }

    // Internal fallback (typically "/assess")
    setNoticeMessage(
      "Direct checkout link is pending environment setup. Redirecting to preliminary assessment..."
    );
    setTimeout(() => {
      router.push(targetCheckoutUrl);
    }, 800);
  };

  return (
    <main className="min-h-screen bg-[#060A14] px-4 py-12 text-zinc-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Header Eyebrow */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A84B]/30 bg-[#C8A84B]/10 px-4 py-1.5 text-xs font-semibold tracking-widest text-[#C8A84B] uppercase">
            <ShieldCheck className="h-4 w-4" />
            {AUDIT_PRODUCT.badgeText}
          </div>

          <h1 className="mt-6 font-serif text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
            {AUDIT_PRODUCT.name}
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-lg text-zinc-300">
            A deterministic, lender-grade fundability diagnostic. Identify structural bottlenecks,
            sequence institutional capital, and execute a 90-day roadmap to tier-one deployment.
          </p>

          {/* Pricing Highlight */}
          <div className="mt-6 inline-flex items-baseline gap-2 rounded-2xl border border-[#C8A84B]/40 bg-[#0C1220] px-6 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
            <span className="font-serif text-3xl font-bold text-[#C8A84B] sm:text-4xl">
              {AUDIT_PRODUCT.priceFormatted}
            </span>
            <span className="text-sm font-medium text-zinc-400">One-Time Flat Fee</span>
            <span className="mx-2 text-zinc-600">•</span>
            <span className="text-xs text-zinc-400">Turnaround: {AUDIT_PRODUCT.turnaroundTime}</span>
          </div>
        </div>

        {/* Linked Assessment Badge (if prospect has Verdic score) */}
        {resolvedScore !== null && !isNaN(resolvedScore) && (
          <div className="mt-8 flex items-center justify-between rounded-xl border border-[#C8A84B]/30 bg-[#C8A84B]/5 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <TrendingUp className="h-6 w-6 text-[#C8A84B]" />
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#C8A84B] uppercase">
                  Verdic™ Score Linked
                </p>
                <p className="text-sm text-zinc-300">
                  Assessment Record:{" "}
                  <span className="font-semibold text-white">{resolvedScore}/100</span>
                  {resolvedTier ? ` • Tier ${resolvedTier}` : ""}
                </p>
              </div>
            </div>
            <Link
              href="/assess"
              className="text-xs text-[#C8A84B] hover:text-[#E2C97E] underline underline-offset-2"
            >
              Re-score
            </Link>
          </div>
        )}

        {/* Deliverables Section */}
        <div className="mt-12 grid gap-6 sm:grid-cols-3">
          {AUDIT_PRODUCT.deliverables.map((item, idx) => {
            const icons = [
              <FileText key="file" className="h-6 w-6 text-[#C8A84B]" />,
              <Compass key="compass" className="h-6 w-6 text-[#C8A84B]" />,
              <Calendar key="cal" className="h-6 w-6 text-[#C8A84B]" />,
            ];
            return (
              <div
                key={item.title}
                className="flex flex-col rounded-2xl border border-zinc-800/80 bg-[#0C1220]/80 p-6 shadow-md transition hover:border-[#C8A84B]/40"
              >
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#C8A84B]/20 bg-[#C8A84B]/10">
                  {icons[idx]}
                </div>
                <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.description}</p>
              </div>
            );
          })}
        </div>

        {/* Intake & Checkout Action Card */}
        <div className="mt-12 overflow-hidden rounded-3xl border border-[#C8A84B]/30 bg-[#0C1220] shadow-[0_12px_48px_rgba(0,0,0,0.6)]">
          <div className="border-b border-zinc-800/80 bg-zinc-900/40 p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-bold text-white sm:text-3xl">
              Initiate Your Fundability Audit
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Provide your details below to link your audit report directly to your business profile
              before checkout.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor="fullName" className="block text-xs font-medium text-zinc-400">
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setUserFullName(e.target.value)}
                  placeholder="e.g. Alexander Vance"
                  className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-[#C8A84B] focus:outline-none focus:ring-1 focus:ring-[#C8A84B]"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-medium text-zinc-400">
                  Work Email (Audit Delivery)
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="e.g. alex@vanceholdings.com"
                  className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-[#C8A84B] focus:outline-none focus:ring-1 focus:ring-[#C8A84B]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="businessName" className="block text-xs font-medium text-zinc-400">
                  Legal Entity / Business Name
                </label>
                <input
                  id="businessName"
                  type="text"
                  value={businessName}
                  onChange={(e) => setUserBusinessName(e.target.value)}
                  placeholder="e.g. Vance Holdings LLC"
                  className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-[#C8A84B] focus:outline-none focus:ring-1 focus:ring-[#C8A84B]"
                />
              </div>
            </div>

            {/* Scope Summary Checklist */}
            <div className="mt-8 rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
              <p className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                Included in Your $497 Investment:
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-zinc-300">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#C8A84B] shrink-0" />
                  <span>Comprehensive Business Funding Readiness Analysis</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#C8A84B] shrink-0" />
                  <span>Custom Lender-Sequencing Roadmap (Tier 1–3 Lenders)</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#C8A84B] shrink-0" />
                  <span>Deterministic 90-Day Execution Action Plan</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#C8A84B] shrink-0" />
                  <span>48-72 business hour delivery directly to your inbox</span>
                </li>
              </ul>
            </div>

            {/* Notice Message if Fallback / Pending */}
            {noticeMessage && (
              <div className="mt-6 flex items-start gap-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-200">
                <AlertCircle className="h-5 w-5 shrink-0 text-yellow-400" />
                <p>{noticeMessage}</p>
              </div>
            )}

            {/* Primary Action Button */}
            <div className="mt-8">
              <button
                type="button"
                onClick={handleCheckoutClick}
                disabled={isSubmitting}
                className="group flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl bg-[#C8A84B] px-8 py-5 text-lg font-semibold text-[#060A14] transition hover:bg-[#B89A42] disabled:opacity-75"
              >
                <span>
                  {isSubmitting ? "Routing to Checkout..." : "Proceed to Secure Checkout — $497"}
                </span>
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-500">
                <span className="flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-zinc-400" />
                  256-bit encrypted checkout
                </span>
                <span>•</span>
                <span>No recurring subscription</span>
                <span>•</span>
                <span>Dedicated underwriting review</span>
              </div>
            </div>
          </div>
        </div>

        {/* CROA & Regulatory Compliance Firewall */}
        <div className="mt-12 rounded-2xl border border-zinc-800 bg-[#0C1220]/60 p-6 text-center text-xs text-zinc-400 sm:p-8">
          <p className="font-semibold text-zinc-300 uppercase tracking-wider">
            Important Compliance Disclosure & Scope Boundaries
          </p>
          <p className="mt-3 leading-relaxed text-zinc-400">{AUDIT_PRODUCT.disclaimer}</p>
          <p className="mt-2 text-zinc-500">
            Capital Architect does not conduct credit bureau disputations, credit repair, or
            promise specific lending approvals. Lending decisions are determined solely by
            originating underwriting institutions.
          </p>
        </div>
      </div>
    </main>
  );
}
