"use client";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { useState, useRef } from "react";
import { cn } from "@/lib/utils";

const features = [
  {
    title: "Automated Verdic™ Scoring",
    description:
      "Your fundability score calculated in minutes — Metro 2 errors, inquiry impact, entity structure and more.",
    iconPath: "M9 12l2 2 4-4m5 2a9 9 0 11-18 0 9 9 0 0118 0z",
  },
  {
    title: "Institutional Credit Architecture",
    description:
      "Clean FCRA dispute strategy, entity optimization, and tradeline positioning — done right, not just done fast.",
    iconPath: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
  },
  {
    title: "Three-Tier Capital Stack",
    description:
      "0% business credit → unsecured lines → term loans and SBA. Sequenced for maximum leverage, minimum risk.",
    iconPath: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  },
  {
    title: "Offense, Defense, or Hold the Line",
    description:
      "Capital isn't just money — it's strategy. We teach you when to grow, when to protect, and when to wait.",
    iconPath: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6",
  },
];

export default function PartnerSection() {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.05 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Staggered container variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.12,
        delayChildren: 0.15,
      },
    },
  };

  // Left side text variants
  const textVariants = {
    hidden: { opacity: 0, x: -30 },
    visible: {
      opacity: 1,
      x: 0,
      transition: { type: "spring" as const, damping: 25, stiffness: 120 },
    },
  };

  // Feature item variants
  const featureVariants = {
    hidden: { opacity: 0, x: 30 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        type: "spring" as const,
        damping: 25,
        stiffness: 120,
      },
    },
    hover: {
      x: 8,
      transition: { type: "spring" as const, damping: 20, stiffness: 300 },
    },
  };

  return (
    <section className="partner" id="about">
      <div ref={containerRef} className="partner-inner">
        <motion.div
          className="partner-left"
          initial="hidden"
          animate={inView ? "visible" : "hidden"}
          variants={textVariants}
        >
          <motion.h2
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { type: "spring", damping: 25, stiffness: 120, delay: 0.1 },
              },
            }}
            initial="hidden"
            animate={inView ? "visible" : "hidden"}
          >
            You don&apos;t just need a lender.<br /><strong>You need a strategist.</strong>
          </motion.h2>
          <motion.p
            className="partner-description"
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { delay: 0.25, duration: 0.6, ease: "easeOut" },
              },
            }}
            initial="hidden"
            animate={inView ? "visible" : "hidden"}
          >
            Most business owners walk into the capital markets speaking the wrong language. Lenders aren&apos;t your friends — they&apos;re decision engines running criteria you&apos;ve probably never seen. We teach you to speak their language before you ever submit an application.
          </motion.p>
        </motion.div>

        <motion.div
          className="partner-right"
          ref={ref}
          variants={containerVariants}
          initial="hidden"
          animate={inView ? "visible" : "hidden"}
        >
          <ul className="feature-list">
            {features.map((feature, index) => (
              <motion.li
                key={index}
                className={cn("feature-item", hoveredIndex === index && "featured")}
                variants={featureVariants}
                whileHover="hover"
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                style={{ transitionDelay: `${index * 0.08}s` }}
              >
                <motion.div
                  className="feature-icon"
                  whileHover={{ scale: 1.1, rotate: 5 }}
                  transition={{ type: "spring", damping: 15, stiffness: 300 }}
                >
                  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d={feature.iconPath} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </motion.div>
                <div className="feature-text">
                  <strong>{feature.title}</strong>
                  <span>{feature.description}</span>
                </div>
                <motion.div
                  className="feature-arrow"
                  animate={hoveredIndex === index ? { x: 6 } : { x: 0 }}
                  transition={{ type: "spring", damping: 20, stiffness: 300 }}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </motion.div>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}
