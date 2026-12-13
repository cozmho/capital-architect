"use client";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";

interface StatItem {
  value: string;
  label: string;
  prefix?: string;
  suffix?: string;
}

const stats: StatItem[] = [
  { value: "497", label: "Fundability Audit — full diagnostic", prefix: "$" },
  { value: "10", label: "Success fee — only pay when funded", suffix: "%" },
  { value: "0", label: "Intro rate business credit available", suffix: "%" },
  { value: "3", label: "Funding tiers — matched to your score" },
];

export default function StatsBar() {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.2 });

  // Container variants for staggered reveal
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.12,
        delayChildren: 0.1,
      },
    },
  };

  // Individual stat variants
  const statVariants = {
    hidden: { opacity: 0, y: 30, scale: 0.9 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        damping: 22,
        stiffness: 100,
      },
    },
    hover: {
      scale: 1.02,
      y: -4,
      transition: { damping: 20, stiffness: 300 },
    },
  };

  // Counter animation variants
  const counterVariants = {
    initial: { opacity: 0, scale: 0.8 },
    animate: { opacity: 1, scale: 1 },
  };

  return (
    <motion.div
      ref={ref}
      className="stats-bar"
      variants={containerVariants}
      initial="hidden"
      animate={inView ? "visible" : "hidden"}
    >
      <div className="stats-bar-inner">
        {stats.map((stat, index) => (
          <motion.div
            key={index}
            className="stat-item"
            variants={statVariants}
            whileHover="hover"
          >
            <div className="stat-number-wrapper">
              <span className="stat-prefix">{stat.prefix ?? ""}</span>
              <motion.span
                className="stat-number"
                initial={counterVariants.initial}
                animate={inView ? counterVariants.animate : counterVariants.initial}
                transition={{
                  damping: 20,
                  stiffness: 100,
                  delay: 0.2 + index * 0.1,
                  duration: 1.2
                }}
              >
                {stat.value}
              </motion.span>
              <span className="stat-suffix">{stat.suffix ?? ""}</span>
            </div>
            <div className="stat-label">{stat.label}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}