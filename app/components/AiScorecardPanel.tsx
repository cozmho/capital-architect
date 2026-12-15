"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { VerdicScorecard } from "../../src/lib/verdic/orchestrator";

const EMPTY_SUBSCRIBE = () => () => {};

function getVerdicStorageSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem("verdicResult");
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

function getTierBadgeClasses(tier: VerdicScorecard["tier"]): string {
  if (tier === "FUNDABLE") {
    return "border-emerald-700/60 bg-emerald-950/60 text-emerald-300";
  }
  if (tier === "CONDITIONAL") {
    return "border-amber-700/60 bg-amber-950/60 text-amber-300";
  }
  return "border-red-700/60 bg-red-950/60 text-red-300";
}

export default function AiScorecardPanel() {
  const rawStorage = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    getVerdicStorageSnapshot,
    getServerSnapshot
  );

  const scorecard = useMemo<VerdicScorecard | null>(() => {
    if (!rawStorage) return null;
    try {
      const parsed = JSON.parse(rawStorage);
      const ai = parsed?.aiScorecard;
      if (!ai || typeof ai !== "object") return null;
      return {
        businessName:
          typeof ai.businessName === "string" ? ai.businessName : "Applicant",
        overallScore:
          typeof ai.overallScore === "number" && Number.isFinite(ai.overallScore)
            ? ai.overallScore
            : 0,
        tier:
          ai.tier === "FUNDABLE" ||
          ai.tier === "CONDITIONAL" ||
          ai.tier === "NOT_READY"
            ? ai.tier
            : "NOT_READY",
        specialists: Array.isArray(ai.specialists) ? ai.specialists : [],
        actionPlan: Array.isArray(ai.actionPlan) ? ai.actionPlan : [],
      };
    } catch {
      return null;
    }
  }, [rawStorage]);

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
        <span
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${getTierBadgeClasses(scorecard.tier)}`}
        >
          {scorecard.tier} · {scorecard.overallScore}/100
        </span>
      </div>

      {scorecard.specialists.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {scorecard.specialists.map((spec, idx) => {
            const flags = Array.isArray(spec.flags) ? spec.flags : [];
            const name =
              typeof spec.specialist === "string"
                ? spec.specialist.replace(/_/g, " ")
                : `Specialist ${idx + 1}`;
            return (
              <div
                key={`${name}-${idx}`}
                className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                    {name}
                  </span>
                  <span className="text-lg font-bold text-white">
                    {spec.score ?? 0}/100
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-neutral-300">
                  {spec.summary}
                </p>
                {flags.length > 0 && (
                  <ul className="pt-2 space-y-1">
                    {flags.map((flag, i) => (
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
            );
          })}
        </div>
      )}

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
