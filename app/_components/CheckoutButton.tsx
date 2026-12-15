"use client";

import {
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isSafeRedirectUrl(
  url: string | undefined,
  allowMailto: boolean
): url is string {
  if (!url) return false;
  if (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    (url.startsWith("/") && !url.startsWith("//"))
  ) {
    return true;
  }
  return allowMailto && url.startsWith("mailto:");
}

export function resolveCheckoutFallback(options: {
  status?: number;
  error?: string;
  fallbackUrl?: string;
  isNetworkError?: boolean;
}): { redirectUrl?: string; errorMessage?: string } {
  if (options.isNetworkError) {
    if (isSafeRedirectUrl(options.fallbackUrl, false)) {
      return { redirectUrl: options.fallbackUrl };
    }
    return { errorMessage: "Network error starting checkout. Please try again." };
  }

  if (options.status === 503 && isSafeRedirectUrl(options.fallbackUrl, true)) {
    return { redirectUrl: options.fallbackUrl };
  }

  return {
    errorMessage:
      options.error || "Unable to start checkout right now. Please try again.",
  };
}

export interface StoredVerdicData {
  score?: number;
  tier?: string;
  hasMetro2Errors?: boolean;
  fullName?: string;
  path?: string;
  leadId?: string;
  email?: string;
  businessName?: string;
}

const EMPTY_SUBSCRIBE = () => () => {};

function getSearchSnapshot(): string {
  if (typeof window === "undefined") return "";
  return window.location.search;
}

function getServerSearchSnapshot(): string {
  return "";
}

function getStoredVerdicSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem("verdicResult");
  } catch {
    return null;
  }
}

function getServerVerdicSnapshot(): string | null {
  return null;
}

export function readStoredVerdicResult(): StoredVerdicData | null {
  const raw = getStoredVerdicSnapshot();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as StoredVerdicData)
      : null;
  } catch {
    return null;
  }
}

export function useStoredVerdicResult(): StoredVerdicData | null {
  const raw = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    getStoredVerdicSnapshot,
    getServerVerdicSnapshot
  );

  return useMemo(() => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object"
        ? (parsed as StoredVerdicData)
        : null;
    } catch {
      return null;
    }
  }, [raw]);
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

interface CheckoutButtonProps {
  productType: "intensive" | "roadmap" | "repair_kit";
  defaultTier: "A" | "B" | "C";
  defaultPath?: "business" | "pre-business";
  leadId?: string;
  email?: string;
  tier?: string;
  path?: string;
  fallbackUrl?: string;
  label: string;
  className: string;
  icon?: ReactNode;
}

export default function CheckoutButton({
  productType,
  defaultTier,
  defaultPath = "business",
  leadId,
  email,
  tier,
  path,
  fallbackUrl,
  label,
  className,
  icon,
}: CheckoutButtonProps) {
  const search = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    getSearchSnapshot,
    getServerSearchSnapshot
  );
  const paymentState = new URLSearchParams(search).get("payment");

  const [manualEmail, setManualEmail] = useState("");
  const [promptEmail, setPromptEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);

  const effectiveEmail = (email || manualEmail).trim().toLowerCase();

  function getIdempotencyKey(payload: Record<string, string | undefined>): string {
    const signature = JSON.stringify([
      payload.email || "",
      payload.leadId || "",
      payload.tier || "",
      payload.path || "",
      payload.productType || "",
    ]);
    if (idempotencyRef.current?.signature === signature) {
      return idempotencyRef.current.key;
    }
    const key = createIdempotencyKey();
    idempotencyRef.current = { signature, key };
    return key;
  }

  async function startCheckout(targetEmail: string) {
    setLoading(true);
    setError(null);

    const requestBody = {
      email: targetEmail,
      leadId: leadId || undefined,
      tier: tier || defaultTier,
      path: path || defaultPath,
      productType,
    };
    const idempotencyKey = getIdempotencyKey(requestBody);

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };

      if (response.ok && isSafeRedirectUrl(payload.url, false)) {
        idempotencyRef.current = null;
        window.location.assign(payload.url);
        return;
      }

      const outcome = resolveCheckoutFallback({
        status: response.status,
        error: payload.error,
        fallbackUrl,
      });
      if (outcome.redirectUrl) {
        idempotencyRef.current = null;
        window.location.assign(outcome.redirectUrl);
        return;
      }

      setError(
        outcome.errorMessage ||
          "Unable to start checkout right now. Please try again."
      );
    } catch {
      const outcome = resolveCheckoutFallback({
        fallbackUrl,
        isNetworkError: true,
      });
      if (outcome.redirectUrl) {
        window.location.assign(outcome.redirectUrl);
        return;
      }
      setError(
        outcome.errorMessage || "Network error starting checkout. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function handlePrimaryClick() {
    if (loading) return;
    if (effectiveEmail && EMAIL_PATTERN.test(effectiveEmail)) {
      void startCheckout(effectiveEmail);
      return;
    }
    setPromptEmail(true);
    setError(null);
  }

  function handleEmailFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    const trimmed = manualEmail.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError("Please enter a valid email address.");
      return;
    }
    void startCheckout(trimmed);
  }

  if (paymentState === "success") {
    return (
      <div
        role="status"
        className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-6 py-5 text-center text-emerald-200"
      >
        <div className="flex items-center justify-center gap-2 text-base font-semibold">
          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
          Payment Confirmed
        </div>
        <p className="mt-2 text-sm text-emerald-100/80">
          Your order is confirmed and linked to your assessment. Check your inbox for next steps.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      {paymentState === "cancelled" && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
        >
          Checkout was cancelled. Your results remain saved below whenever you are ready.
        </div>
      )}

      {!promptEmail ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          disabled={loading}
          className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {loading ? "Redirecting to Secure Checkout..." : label}
          {!loading ? icon : null}
        </button>
      ) : (
        <form
          onSubmit={handleEmailFormSubmit}
          className="space-y-3 rounded-xl border border-zinc-700/80 bg-zinc-900/80 p-4 text-left"
        >
          <label
            htmlFor={`checkout-email-${productType}`}
            className="block text-xs font-medium uppercase tracking-wider text-zinc-300"
          >
            Confirm your assessment email for secure Stripe checkout
          </label>
          <input
            id={`checkout-email-${productType}`}
            type="email"
            required
            placeholder="you@company.com"
            value={manualEmail}
            onChange={(e) => setManualEmail(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 outline-none focus:border-[#C8A84B]"
          />
          <button
            type="submit"
            disabled={loading}
            className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {loading ? "Redirecting to Secure Checkout..." : label}
            {!loading ? icon : null}
          </button>
        </form>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-center justify-center gap-2 text-sm text-red-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
