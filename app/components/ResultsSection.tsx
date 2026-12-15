"use client";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";

const results = [
  {
    amount: "$150K",
    description:
      "Unsecured business credit line secured for a Tier A LLC within 45 days of audit completion.",
    tag: "E-commerce · LLC · Tier A",
  },
  {
    amount: "$75K",
    description:
      "0% introductory business credit unlocked after Metro 2 dispute resolution moved client from Tier C to Tier B.",
    tag: "Service Business · Sole Prop → LLC",
  },
  {
    amount: "$250K",
    description:
      "SBA-backed term loan positioned and approved after 90-day entity restructure and tradeline build.",
    tag: "Contractor · S-Corp · Tier A",
  },
];

// Stagger container variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.16, delayChildren: 0.12 },
  },
};

// Card reveal variants
const cardVariants = {
  hidden: { opacity: 0, y: 36, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring" as const,
      damping: 22,
      stiffness: 120,
    },
  },
  hover: {
    y: -8,
    scale: 1.03,
    boxShadow: "0 30px 60px rgba(200, 168, 75, 0.12)",
    transition: {
      type: "spring" as const,
      damping: 18,
      stiffness: 350,
    },
  },
};

export default function ResultsSection() {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.05 });

  return (
    <section className="results" id="results" ref={ref}>
      <div className="section-header-container">
        <motion.div
          className="section-eyebrow"
          initial={{ opacity: 0, y: 10 }}
          animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <span className="highlight">Results</span>
        </motion.div>

        <motion.h2
          className="section-title"
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: 0.6, ease: "easeOut", delay: 0.1 }}
        >
          What business owners have accessed working with Capital Architect.
        </motion.h2>
      </div>

      <motion.div
        className="results-grid"
        variants={containerVariants}
        initial="hidden"
        animate={inView ? "visible" : "hidden"}
      >
        {results.map((result, index) => (
          <motion.div
            key={index}
            className="result-card"
            variants={cardVariants}
            whileHover="hover"
          >
            <motion.div
              className="result-amount"
              initial={{ scale: 0.85, opacity: 0 }}
              animate={inView ? { scale: 1, opacity: 1 } : { scale: 0.85, opacity: 0 }}
              transition={{
                type: "spring" as const,
                damping: 18,
                stiffness: 200,
                delay: index * 0.1 + 0.15,
              }}
            >
              {result.amount}
            </motion.div>
            <div className="result-desc">{result.description}</div>
            <div className="result-entity">{result.tag}</div>
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}
