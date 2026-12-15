// src/lib/verdic/orchestrator.ts

export interface LeadInput {
  businessName: string;
  einAgeMonths: number;
  monthlyRevenue: number;
  creditScore: number;
  notes?: string;
}

export interface SpecialistResult {
  specialist: string;
  score: number; // 0 - 100
  flags: string[];
  summary: string;
}

export interface VerdicScorecard {
  businessName: string;
  overallScore: number;
  tier: "FUNDABLE" | "CONDITIONAL" | "NOT_READY";
  specialists: SpecialistResult[];
  actionPlan: string[];
}

const FREELLMAPI_URL = (
  process.env.FREELLMAPI_BASE_URL ?? "http://127.0.0.1:31415/v1"
).replace(/\/+$/, "");
const FREELLMAPI_KEY = process.env.FREELLMAPI_API_KEY ?? "";
const DEFAULT_MODEL =
  process.env.VERDIC_MODEL ?? "google/gemini-3-flash-preview";
const FREELLMAPI_TIMEOUT_MS = 8000;

function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function clampScore(value: unknown, fallback = 0): number {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean"
  ) {
    return fallback;
  }
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeSpecialistResult(
  raw: unknown,
  fallbackName: string
): SpecialistResult {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    specialist:
      typeof obj.specialist === "string" && obj.specialist.trim()
        ? obj.specialist.trim()
        : fallbackName,
    score: clampScore(obj.score, 0),
    flags: normalizeStringArray(obj.flags),
    summary: typeof obj.summary === "string" ? obj.summary.trim() : "",
  };
}

function resolveScorecardTier(overallScore: number): VerdicScorecard["tier"] {
  if (overallScore >= 75) return "FUNDABLE";
  if (overallScore >= 50) return "CONDITIONAL";
  return "NOT_READY";
}

/**
 * Minimal OpenAI-compatible fetch wrapper for FreeLLMAPI.
 * Forces JSON output so downstream parsing stays deterministic.
 */
async function callFreeLLMAPI<T>(
  systemPrompt: string,
  userPrompt: string
): Promise<T> {
  const res = await fetch(`${FREELLMAPI_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${FREELLMAPI_KEY}`,
    },
    signal: AbortSignal.timeout(FREELLMAPI_TIMEOUT_MS),
    body: JSON.stringify({
      model: DEFAULT_MODEL,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`FreeLLMAPI error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("FreeLLMAPI returned an empty response.");
  }

  try {
    return JSON.parse(extractJsonPayload(content)) as T;
  } catch {
    throw new Error("FreeLLMAPI returned invalid JSON.");
  }
}

/**
 * Bounded-concurrency fan-out (replaces research-desk's Managed Agents fan-out).
 * Prevents overwhelming FreeLLMAPI or local Ollama workers.
 */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current]);
    }
  }

  const workerCount =
    items.length === 0
      ? 0
      : Math.max(1, Math.min(Math.floor(limit || 1), items.length));
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

const SPECIALISTS = [
  {
    name: "credit_compliance",
    prompt: `You are a B2B credit compliance underwriter. Return ONLY valid JSON:
{ "specialist": "credit_compliance", "score": 0-100, "flags": ["..."], "summary": "..." }`,
  },
  {
    name: "entity_readiness",
    prompt: `You are a business entity and fundability auditor. Evaluate EIN age and structural readiness. Return ONLY valid JSON:
{ "specialist": "entity_readiness", "score": 0-100, "flags": ["..."], "summary": "..." }`,
  },
  {
    name: "revenue_health",
    prompt: `You are a cash-flow underwriter. Evaluate monthly revenue against B2B lending thresholds. Return ONLY valid JSON:
{ "specialist": "revenue_health", "score": 0-100, "flags": ["..."], "summary": "..." }`,
  },
];

/**
 * Main Verdic Orchestrator:
 * 1. Fans out specialist checks with bounded concurrency.
 * 2. Fans in results to a coordinator prompt to produce the final scorecard.
 */
export async function runVerdicAudit(
  lead: LeadInput,
  concurrency = 2
): Promise<VerdicScorecard> {
  const leadPayload = JSON.stringify(lead, null, 2);

  // 1. Fan-out to specialists
  const specialistResults = await mapWithConcurrency(
    SPECIALISTS,
    concurrency,
    async (spec) => {
      const raw = await callFreeLLMAPI<unknown>(
        spec.prompt,
        `Audit this business profile:\n${leadPayload}`
      );
      return normalizeSpecialistResult(raw, spec.name);
    }
  );

  // 2. Fan-in coordinator synthesis
  const coordinatorPrompt = `You are the Verdic Head Underwriter. Synthesize the specialist audits into a final fundability scorecard.
Rules:
- overallScore >= 75 -> "FUNDABLE"
- overallScore 50-74 -> "CONDITIONAL"
- overallScore < 50 -> "NOT_READY"
Return ONLY valid JSON matching:
{
  "businessName": "string",
  "overallScore": 0-100,
  "tier": "FUNDABLE" | "CONDITIONAL" | "NOT_READY",
  "specialists": [...],
  "actionPlan": ["step 1", "step 2"]
}`;

  const rawScorecard = await callFreeLLMAPI<Record<string, unknown>>(
    coordinatorPrompt,
    `Lead:\n${leadPayload}\n\nSpecialist Audits:\n${JSON.stringify(
      specialistResults,
      null,
      2
    )}`
  );

  const avgSpecialistScore =
    specialistResults.length > 0
      ? Math.round(
          specialistResults.reduce((sum, s) => sum + s.score, 0) /
            specialistResults.length
        )
      : 0;
  const overallScore = clampScore(
    rawScorecard?.overallScore,
    avgSpecialistScore
  );

  return {
    businessName: lead.businessName,
    overallScore,
    tier: resolveScorecardTier(overallScore),
    specialists: specialistResults,
    actionPlan: normalizeStringArray(rawScorecard?.actionPlan),
  };
}