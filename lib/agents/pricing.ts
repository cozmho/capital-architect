/**
 * Model-specific pricing configuration for Gemini models
 *
 * Google's Gemini uses combined token pricing where input and output tokens
 * are priced together at a single rate per 1M tokens.
 *
 * Pricing from: https://ai.google.dev/pricing
 */

export const DEFAULT_MODEL = "gemini-3-flash-preview";

interface ModelPricing {
  inputCostPer1MTokens: number;  // Cost in USD for 1 million tokens (input + output combined)
}

export const MODEL_PRICING: Record<string, ModelPricing> = {
  // Gemini 2.5 Flash
  "gemini-2.5-flash": {
    inputCostPer1MTokens: 0.30,
  },
  // Gemini 2.5 Pro
  "gemini-2.5-pro": {
    inputCostPer1MTokens: 15.00,
  },
  // Gemini 2.0 Flash
  "gemini-2.0-flash": {
    inputCostPer1MTokens: 0.15,
  },
  "gemini-2.0-flash-preview": {
    inputCostPer1MTokens: 0.15,
  },
  // Gemini 1.5 Flash
  "gemini-1.5-flash": {
    inputCostPer1MTokens: 0.075,
  },
  // Gemini 1.5 Flash (07/2024)
  "gemini-1.5-flash-002": {
    inputCostPer1MTokens: 0.075,
  },
  // Gemini 1.5 Pro
  "gemini-1.5-pro": {
    inputCostPer1MTokens: 3.50,
  },
  // Legacy Flash models
  "gemini-pro": {
    inputCostPer1MTokens: 0.00125,
  },
};

/**
 * Get pricing for a specific model, falling back to a reasonable default
 */
export function getModelPricing(model: string): ModelPricing {
  return MODEL_PRICING[model] ?? MODEL_PRICING[DEFAULT_MODEL];
}

/**
 * Estimate cost in USD for a given model and token count
 * Uses Gemini's combined token pricing model
 *
 * @param model - The Gemini model name
 * @param totalTokens - Total tokens used (prompt + completion)
 * @returns Estimated cost in USD, rounded to 4 decimal places
 */
export function estimateCost(model: string, totalTokens: number): number {
  if (totalTokens === 0) return 0;

  const pricing = getModelPricing(model);
  const costInCents = (totalTokens / 1_000_000) * pricing.inputCostPer1MTokens;

  // Round to 4 decimal places for precision
  return Math.round(costInCents * 10000) / 10000;
}

/**
 * Estimate detailed cost breakdown for a specific model
 *
 * @param model - The Gemini model name
 * @param promptTokens - Number of input tokens
 * @param completionTokens - Number of output tokens
 * @returns Object with total cost and breakdown
 */
export function estimateDetailedCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
): {
  totalTokens: number;
  promptCost: number;
  completionCost: number;
  totalCost: number;
} {
  const totalTokens = promptTokens + completionTokens;
  const pricing = getModelPricing(model);

  // Gemini uses combined pricing, but we can show proportional breakdown
  const totalCost = estimateCost(model, totalTokens);
  const promptCost = totalTokens > 0
    ? (promptTokens / totalTokens) * totalCost
    : 0;
  const completionCost = totalCost - promptCost;

  return {
    totalTokens,
    promptCost: Math.round(promptCost * 10000) / 10000,
    completionCost: Math.round(completionCost * 10000) / 10000,
    totalCost,
  };
}

/**
 * Get all supported models
 */
export function getSupportedModels(): string[] {
  return Object.keys(MODEL_PRICING);
}