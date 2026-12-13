"use client";
import { motion, easeInOut } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { useRef } from "react";
import { cn } from "@/lib/utils";

const steps = [
  {
    number: "1",
    title: "Assess Your Fundability",
    description:
      "Complete the three-step assessment. Verdic™ scores your credit profile exactly as a lender would — Metro 2 errors, inquiry count, entity structure. You&apos;ll know your tier in minutes.",
  },
  {
    number: "2",
    title: "Architect the Foundation",
    description:
      "Your roadmap is built from your score. Tier C gets a rebuild plan. Tier B gets an optimization sprint. Tier A gets routed to funding options matched to your business profile — no guesswork.",
  },
  {
    number: "3",
    title: "Access the Capital",
    description:
      "We position you as the borrower lenders want to approve — then we help you deploy that capital with discipline. Offense, defense, or hold the line. The move depends on your business, not our commission.",
  },
];

export default function ProcessSection() {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.15 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Container variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.2, delayChildren: 0.15 },
    },
  };

  // Step variants
  const stepVariants = {
    hidden: { opacity: 0, y: 60, scale: 0.9 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        type: "spring" as const,
        damping: 25,
        stiffness: 100,
      },
    },
    hover: {
      y: -6,
      scale: 1.02,
      transition: { type: "spring" as const, damping: 18, stiffness: 300 },
    },
  };

  // Connector line animation
  const lineVariants = {
    hidden: { pathLength: 0, opacity: 0 },
    visible: {
      pathLength: 1,
      opacity: 1,
      transition: { duration: 1.2, ease: easeInOut, delay: 0.4 },
    },
  };

  return (
    <section className="process" id="process">
      <div className="section-header-container">
        <motion.div
          className="section-eyebrow"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: inView ? 1 : 0, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <span className="highlight">The Process</span>
        </motion.div>

        <motion.h2
          className="section-title"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: inView ? 1 : 0, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut", delay: 0.1 }}
        >
          Three steps from where you are to where you need to be.
        </motion.h2>
      </div>

      <div ref={containerRef}>
        {/* Progress line */}
        <svg className="process-line-svg" aria-hidden="true">
          <motion.line
            x1="16%"
            y1="50%"
            x2="84%"
            y2="50%"
            stroke="var(--gold)"
            strokeWidth="2"
            strokeDasharray="1000"
            strokeDashoffset="1000"
            variants={lineVariants}
            initial="hidden"
            animate={inView ? "visible" : "hidden"}
            style={{ opacity: 0.25 }}
          />
        </svg>

        <motion.div
          className="process-steps"
          ref={ref}
          variants={containerVariants}
          initial="hidden"
          animate={inView ? "visible" : "hidden"}
        >
          {steps.map((step, index) => (
            <motion.div
              key={step.number}
              className={cn("step", inView && "visible")}
              variants={stepVariants}
              whileHover="hover"
              style={{ transitionDelay: `${index * 0.12}s` }}
            >
              <motion.div
                className="step-number"
                initial={{ scale: 0 }}
                animate={inView ? { scale: 1 } : { scale: 0 }}
                transition={{
                  type: "spring" as const,
                  damping: 20,
                  stiffness: 200,
                  delay: index * 0.15 + 0.2,
                }}
              >
                {step.number}
              </motion.div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
              {index < steps.length - 1 && (
                <motion.div
                  className="step-connector"
                  initial={{ scaleX: 0 }}
                  animate={inView ? { scaleX: 1 } : { scaleX: 0 }}
                  transition={{ delay: 0.6 + index * 0.2, duration: 0.5, ease: easeInOut }}
                  style={{ transformOrigin: "left center" }}
                />
              )}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
