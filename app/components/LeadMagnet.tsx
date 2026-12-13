"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { submitLeadMagnet } from "@/app/actions/leads";

const listItems = [
  "Understand exactly how lenders score your credit profile",
  "Learn what Metro 2 errors are — and how to eliminate them",
  "Discover the three-tier capital stack and where you fit",
  "See the entity structures that unlock premium lending products",
];

// Static variants defined at module scope to prevent hydration mismatch
const formVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

// Field variants for staggered reveal
const fieldVariants = {
  hidden: { opacity: 0, x: 10 },
  visible: { opacity: 1, x: 0 },
};

// Shimmer effect for button
const shimmerVariants = {
  initial: { backgroundPosition: "-200% 0" },
  animate: { backgroundPosition: "200% 0" },
};

export default function LeadMagnet() {
  const [form, setForm] = useState({ name: "", email: "", business: "" });
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Ensure component is fully mounted before animating to prevent hydration mismatch
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const result = await submitLeadMagnet(form);
      if (result.success) {
        setSubmitted(true);
      } else {
        setError(result.error || "Something went wrong. Please try again.");
      }
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="magnet" id="resources">
      <div className="magnet-inner">
        {/* Left: bullet list */}
        <div className="magnet-left">
          <motion.div
            className="section-eyebrow"
            initial={{ opacity: 0, x: -20 }}
            animate={isMounted ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <span className="highlight">
              <svg viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <span>Free Resource</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            animate={isMounted ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
          >
            Download the Free Fundability Blueprint
          </motion.h2>

          <motion.p
            initial={{ opacity: 0 }}
            animate={isMounted ? { opacity: 1 } : {}}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="magnet-subtitle"
          >
            A comprehensive guide to capital readiness — from credit profiling to entity structuring for optimal lending outcomes.
          </motion.p>

          <ul className="magnet-list">
            {listItems.map((item, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={isMounted ? { opacity: 1, x: 0 } : {}}
                transition={{ delay: 0.25 + i * 0.12, duration: 0.4 }}
                className="magnet-list-item"
              >
                <span className="bullet-check">
                  <svg viewBox="0 0 18 18" fill="none" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 9l3 3 5-5" />
                  </svg>
                </span>
                {item}
              </motion.li>
            ))}
          </ul>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={isMounted ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 0.4, delay: 0.7, type: "spring", damping: 20, stiffness: 150 }}
            className="magnet-cta"
          >
            <span className="magnet-cta-icon">✦</span>
            <span>Institutional Credit Intelligence</span>
          </motion.div>
        </div>

        {/* Right: form */}
        <div className="magnet-right">
          <motion.h3
            initial={{ opacity: 0, y: 16 }}
            animate={isMounted ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            Get the Blueprint
          </motion.h3>
          <motion.p
            initial={{ opacity: 0 }}
            animate={isMounted ? { opacity: 1 } : {}}
            transition={{ delay: 0.15, duration: 0.5 }}
          >
            Instant download. No spam. Just institutional-grade intel, free.
          </motion.p>

          <AnimatePresence mode="wait">
            {submitted ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="success-message"
              >
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", damping: 15, stiffness: 200, delay: 0.1 }}
                  className="success-check"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5 9-9" />
                  </svg>
                </motion.div>
                <p className="success-text">Check your inbox!</p>
                <p className="success-subtext">Your blueprint link has been sent to <strong>{form.email}</strong>.</p>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                onSubmit={handleSubmit}
                variants={formVariants}
                initial="hidden"
                animate="visible"
                transition={{ delay: 0.2, duration: 0.5, type: "spring", damping: 15, stiffness: 300 }}
              >
                <motion.div
                  className="form-field-wrap"
                  variants={fieldVariants}
                  initial="hidden"
                  animate="visible"
                  transition={{ delay: 0.25, duration: 0.35 }}
                >
                  <label htmlFor="lm-name" className="sr-only">
                    Your name
                  </label>
                  <input
                    id="lm-name"
                    className="form-field"
                    type="text"
                    name="name"
                    placeholder="Your name"
                    value={form.name}
                    onChange={handleChange}
                    required
                    autoComplete="name"
                  />
                </motion.div>

                <motion.div
                  variants={fieldVariants}
                  initial="hidden"
                  animate="visible"
                  transition={{ delay: 0.35, duration: 0.35 }}
                >
                  <label htmlFor="lm-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="lm-email"
                    className="form-field"
                    type="email"
                    name="email"
                    placeholder="Email address"
                    value={form.email}
                    onChange={handleChange}
                    required
                    autoComplete="email"
                  />
                </motion.div>

                <motion.div
                  variants={fieldVariants}
                  initial="hidden"
                  animate="visible"
                  transition={{ delay: 0.45, duration: 0.35 }}
                >
                  <label htmlFor="lm-business" className="sr-only">
                    Business name (optional)
                  </label>
                  <input
                    id="lm-business"
                    className="form-field"
                    type="text"
                    name="business"
                    placeholder="Business name (optional)"
                    value={form.business}
                    onChange={handleChange}
                    autoComplete="organization"
                  />
                </motion.div>

                <motion.button
                  className="form-submit"
                  type="submit"
                  disabled={isSubmitting}
                  whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
                  whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
                >
                  {isSubmitting ? (
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      style={{ display: "inline-block" }}
                    >
                      ⏳
                    </motion.span>
                  ) : (
                    "Send Me the Blueprint"
                  )}
                </motion.button>
              </motion.form>
            )}
          </AnimatePresence>

          {error && !submitted && (
            <motion.p
              className="form-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              {error}
            </motion.p>
          )}

          <motion.p
            className="form-note"
            initial={{ opacity: 0 }}
            animate={isMounted ? { opacity: 1 } : {}}
            transition={{ delay: 0.65, duration: 0.5 }}
          >
            We don&apos;t sell lists. We&apos;re not built that way.
          </motion.p>
        </div>
      </div>
    </section>
  );
}