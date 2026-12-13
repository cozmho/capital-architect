"use client";

import { useEffect, useState } from "react";
import { Analytics } from "@vercel/analytics/next";

/**
 * AnalyticsGate — gates Vercel Analytics behind cookie consent (Phase 2).
 * Only renders the Analytics component after the user has granted consent
 * via the CookieConsent banner.
 */
export default function AnalyticsGate() {
  const [consentGranted, setConsentGranted] = useState(false);

  useEffect(() => {
    // Defer state update to next microtask to avoid synchronous setState
    // in effect that can cause cascading renders
    let mounted = true;
    try {
      const stored = localStorage.getItem("ca_cookie_consent");
      const granted = stored === "granted";
      // Use setTimeout to defer state update to next tick
      setTimeout(() => {
        if (mounted) {
          setConsentGranted(granted);
        }
      }, 0);
    } catch {
      // localStorage unavailable — do not load analytics
      setTimeout(() => {
        if (mounted) {
          setConsentGranted(false);
        }
      }, 0);
    }
    return () => {
      mounted = false;
    };
  }, []);

  if (!consentGranted) return null;
  return <Analytics />;
}