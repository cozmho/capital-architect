"use client";

import { useEffect, useState } from "react";
import type { VerdicScorecard } from "../../src/lib/verdic/orchestrator";

export default function AiScorecardPanel() {
  const [scorecard, setScorecard] = useState<VerdicScorecard | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("verdicResult");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.aiScorecard) {
        setScorecard(parsed.aiScorecard as VerdicScorecard);
      }
    } catch {
      // Fail silently if sessionStorage is unavailable or malformed
    }
  }, []);

  if (!scorecard) return null;

  return (
    <section className="mt-8 rounded-2xl border border-neutral-800 bg-neutral-950/90 p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Verdic™ AI Underwriting Breakdown
          </p>
          <h3 className="text-xl font-bold text-white">
            {scorecard.businessName}
          </h3>
        </div>
        <span className="rounded-full border border-emerald-700/60 bg-emerald-950/60 px-4 py-1.5 text-sm font-semibold text-emerald-300">
          {scorecard.tier} · {scorecard.overallScore}/100
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {scorecard.specialists.map((spec) => (
          <div
            key={spec.specialist}
            className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                {spec.specialist.replace(/_/g, " ")}
              </span>
              <span className="text-lg font-bold text-white">
                {spec.score}/100
              </span>
            </div>
            <p className="text-xs leading-relaxed text-neutral-300">
              {spec.summary}
            </p>
            {spec.flags.length > 0 && (
              <ul className="pt-2 space-y-1">
                {spec.flags.map((flag, i) => (
                  <li
                    key={i}
                    className="text-[11px] text-amber-300/90 before:content-['•_']"
                  >
                    {flag}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {scorecard.actionPlan.length > 0 && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Recommended Underwriting Action Plan
          </p>
          <ol className="mt-2 list-decimal pl-5 space-y-1.5 text-sm text-neutral-200">
            {scorecard.actionPlan.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
