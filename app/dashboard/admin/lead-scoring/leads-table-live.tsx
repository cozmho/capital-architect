"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { resolveTierFromScore } from "@/lib/scoring-logic";

type VerdictTier = "A" | "B" | "C" | "UNSCORED";

type LeadRow = {
  id: string;
  businessName: string | null;
  ownerName: string | null;
  email: string | null;
  fundabilityScore: number | null;
  path?: string | null;
  entityType: string | null;
  metro2ErrorCount: number | null;
  recentInquiries: number | null;
  complianceStatus: string | null;
  createdAt: string;
};

type LeadRowWithTier = LeadRow & {
  tier: VerdictTier;
};

type LeadsTableLiveProps = {
  initialLeads: LeadRow[];
  pollIntervalMs?: number;
};

function computeTier(score: number | null, path?: string | null): VerdictTier {
  if (score === null || score === undefined) return "UNSCORED";
  return resolveTierFromScore(score, path);
}

function getTierBadgeClass(tier: VerdictTier): string {
  switch (tier) {
    case "A":
      return "bg-[#C8A84B]/20 text-[#C8A84B] border-[#C8A84B]/40";
    case "B":
      return "bg-yellow-500/20 text-yellow-300 border-yellow-500/40";
    case "C":
      return "bg-red-500/20 text-red-300 border-red-500/40";
    default:
      return "bg-zinc-700/20 text-zinc-400 border-zinc-700/40";
  }
}

function getTierLabel(tier: VerdictTier): string {
  switch (tier) {
    case "A":
      return "Ready for Funding";
    case "B":
      return "Needs Entity Work";
    case "C":
      return "Credit Repair First";
    default:
      return "Not Scored";
  }
}

export default function LeadsTableLive({
  initialLeads,
  pollIntervalMs = 7000,
}: LeadsTableLiveProps) {
  const [leads, setLeads] = useState<LeadRow[]>(initialLeads);

  useEffect(() => {
    setLeads(initialLeads);
  }, [initialLeads]);

  useEffect(() => {
    let isActive = true;

    const refreshLeads = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }

      try {
        const response = await fetch("/api/leads", {
          method: "GET",
          cache: "no-store",
          headers: {
            "Cache-Control": "no-store",
          },
        });

        if (!response.ok) {
          return;
        }

        const nextLeads = (await response.json()) as LeadRow[];
        if (isActive && Array.isArray(nextLeads)) {
          setLeads(nextLeads);
        }
      } catch {
        // Keep current rows on transient polling errors.
      }
    };

    const intervalId = window.setInterval(() => {
      void refreshLeads();
    }, pollIntervalMs);

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshLeads();
      }
    };

    document.addEventListener("visibilitychange", handleVisible);

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [pollIntervalMs]);

  const leadsWithTiers = useMemo<LeadRowWithTier[]>(
    () =>
      leads.map((lead) => ({
        ...lead,
        tier: computeTier(lead.fundabilityScore, lead.path),
      })),
    [leads]
  );

  const tierCounts = useMemo(
    () => ({
      A: leadsWithTiers.filter((l) => l.tier === "A").length,
      B: leadsWithTiers.filter((l) => l.tier === "B").length,
      C: leadsWithTiers.filter((l) => l.tier === "C").length,
    }),
    [leadsWithTiers]
  );

  return (
    <>
      <section className="mb-8 grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-[#C8A84B]/40 bg-[#C8A84B]/10 p-6">
          <p className="text-sm text-zinc-400">Tier A</p>
          <p className="mt-2 text-3xl font-bold text-[#C8A84B]">{tierCounts.A}</p>
          <p className="mt-1 text-xs text-zinc-500">Ready for Funding</p>
        </div>
        <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-6">
          <p className="text-sm text-zinc-400">Tier B</p>
          <p className="mt-2 text-3xl font-bold text-yellow-300">{tierCounts.B}</p>
          <p className="mt-1 text-xs text-zinc-500">Needs Entity Work</p>
        </div>
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-6">
          <p className="text-sm text-zinc-400">Tier C</p>
          <p className="mt-2 text-3xl font-bold text-red-300">{tierCounts.C}</p>
          <p className="mt-1 text-xs text-zinc-500">Credit Repair First</p>
        </div>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/50">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">
                  Name/Email
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">Score</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">Tier</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">
                  Entity Type
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">
                  Metro 2 Errors
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">Inquiries</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">
                  Date Submitted
                </th>
              </tr>
            </thead>
            <tbody>
              {leadsWithTiers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-zinc-500">
                    No leads found. Waiting for first submission.
                  </td>
                </tr>
              ) : (
                leadsWithTiers.map((lead) => (
                  <tr
                    key={lead.id}
                    className="border-b border-zinc-800/50 transition hover:bg-zinc-800/30"
                  >
                    <td className="px-6 py-4">
                      <Link href={`/dashboard/admin/leads/${lead.id}`} className="group block">
                        <div className="text-sm">
                          <p className="font-medium text-zinc-200 group-hover:text-[#C8A84B] transition-colors">
                            {lead.businessName || lead.ownerName || "Unknown"}
                          </p>
                          {lead.email && <p className="text-xs text-zinc-500">{lead.email}</p>}
                        </div>
                      </Link>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-lg font-semibold text-white">
                        {lead.fundabilityScore ?? "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getTierBadgeClass(
                          lead.tier
                        )}`}
                      >
                        {lead.tier} · {getTierLabel(lead.tier)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-zinc-400">{lead.entityType || "—"}</td>
                    <td className="px-6 py-4 text-center text-sm text-zinc-400">
                      {lead.metro2ErrorCount ?? "—"}
                    </td>
                    <td className="px-6 py-4 text-center text-sm text-zinc-400">
                      {lead.recentInquiries ?? "—"}
                    </td>
                    <td className="px-6 py-4 text-sm text-zinc-500">
                      {new Date(lead.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
