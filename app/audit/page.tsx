import { Suspense } from "react";
import type { Metadata } from "next";
import AuditClient from "./AuditClient";
import { AUDIT_PRODUCT } from "./audit-utils";

export const metadata: Metadata = {
  title: `${AUDIT_PRODUCT.name} — ${AUDIT_PRODUCT.priceFormatted} Flat Fee | Capital Architect`,
  description:
    "Comprehensive business funding readiness analysis, lender-sequencing roadmap, and 90-day execution action plan. Get lender-ready with Capital Architect.",
};

export default function AuditPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#060A14] px-4 py-16 text-center text-zinc-400">
          <div className="mx-auto max-w-xl">
            <div className="h-8 w-48 mx-auto animate-pulse rounded bg-zinc-800" />
            <div className="mt-6 h-12 w-3/4 mx-auto animate-pulse rounded bg-zinc-800" />
            <div className="mt-8 h-64 w-full animate-pulse rounded-2xl bg-zinc-900" />
          </div>
        </main>
      }
    >
      <AuditClient />
    </Suspense>
  );
}
