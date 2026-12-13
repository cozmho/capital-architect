"use client";

import { useEffect, useState } from "react";

const CONSENT_KEY = "ca_cookie_consent";

/**
 * ConsentGate — wraps any non-essential third-party embed and only renders
 * its children after the user has granted cookie consent via the
 * CookieConsent banner.
 *
 * Usage:
 *   <ConsentGate>
 *     <CalendlyWidget />
 *     <SomeOtherEmbed />
 *   </ConsentGate>
 */
export default function ConsentGate({
  children,
  fallback = null,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const [consentGranted, setConsentGranted] = useState(false);

  useEffect(() => {
    // Defer state update to next tick to avoid synchronous setState
    // in effect that can cause cascading renders
    let mounted = true;
    try {
      const stored = localStorage.getItem(CONSENT_KEY);
      const granted = stored === "granted";
      setTimeout(() => {
        if (mounted) {
          setConsentGranted(granted);
        }
      }, 0);
    } catch {
      // localStorage unavailable — do not render gated content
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

  if (!consentGranted) return fallback;
  return <>{children}</>;
}