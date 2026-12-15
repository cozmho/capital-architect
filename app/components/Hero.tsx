"use client";
import { useEffect, useState, useRef } from "react";
import { motion } from "framer-motion";

export default function Hero() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isLoaded, setIsLoaded] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Use requestAnimationFrame to avoid synchronous setState in effect
    const frameId = requestAnimationFrame(() => {
      setIsLoaded(true);
    });
    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    const handleScroll = () => {
      setScrollY(window.scrollY);
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const parallaxStyle = {
    background: `radial-gradient(circle at ${mousePos.x}px ${mousePos.y}px, rgba(200, 168, 75, 0.12) 0%, transparent 60%),
                 linear-gradient(135deg, #060A14 0%, #0C1220 50%, #111827 100%)`,
    transform: `translateY(${scrollY * 0.3}px)`,
  };

  // Text reveal variants
  const wordVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        type: "spring" as const,
        damping: 25,
        stiffness: 120,
      },
    },
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08,
        delayChildren: 0.1,
      },
    },
  };

  return (
    <section ref={heroRef} className="hero-section">
      <motion.div
        className="hero-background"
        style={parallaxStyle}
        initial={{ opacity: 0 }}
        animate={{ opacity: isLoaded ? 1 : 0 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
      />

      {/* Ambient glow orbs */}
      <div className="hero-ambient">
        <motion.div
          className="ambient-orb orb-1"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 0.4 }}
          transition={{ delay: 0.3, duration: 1, ease: "easeOut" }}
          style={{
            animation: "orbFloat1 8s ease-in-out infinite",
          }}
        />
        <motion.div
          className="ambient-orb orb-2"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 0.3 }}
          transition={{ delay: 0.5, duration: 1, ease: "easeOut" }}
          style={{
            animation: "orbFloat2 10s ease-in-out infinite",
          }}
        />
      </div>

      <div className="hero-content">
        <motion.div
          className="hero-eyebrow"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: isLoaded ? 1 : 0, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <span className="highlight">Institutional-Grade Funding Strategy</span>
        </motion.div>

        <motion.h1
          className="hero-title"
          variants={containerVariants}
          initial="hidden"
          animate={isLoaded ? "visible" : "hidden"}
        >
          <motion.span variants={wordVariants}>Business funding</motion.span>
          <br />
          <motion.span variants={wordVariants}>that fits </motion.span>
          <motion.span variants={wordVariants} className="gold-emphasis">your</motion.span>{" "}
          <motion.span variants={wordVariants}>reality.</motion.span>
        </motion.h1>

        <motion.p
          className="hero-subtitle"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: isLoaded ? 1 : 0, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.35 }}
        >
          Automated fundability scoring. Expert credit architecture. Capital
          secured at terms that actually work for your business — not just the
          lender.
        </motion.p>

        <motion.div
          className="hero-actions"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: isLoaded ? 1 : 0, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.45 }}
        >
          <motion.a
            href="/assess"
            className="btn-primary hero-cta"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <span>Start Your Free Assessment</span>
            <motion.svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              xmlns="http://www.w3.org/2000/svg"
              className="cta-arrow"
              animate={{ x: [0, 2, 0] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <path
                d="M3 8h10M9 4l4 4-4 4"
                stroke="#060A14"
                strokeWidth="1.5"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.svg>
          </motion.a>
          <motion.a
            href="#services"
            className="btn-ghost"
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.98 }}
          >
            See How It Works
          </motion.a>
        </motion.div>

        {/* Trust indicators */}
        <motion.div
          className="hero-trust"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: isLoaded ? 1 : 0, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.55 }}
        >
          <div className="trust-item">
            <span className="trust-dot" style={{ background: "var(--gold)" }} />
            FCRA-Compliant
          </div>
          <div className="trust-item">
            <span className="trust-dot" style={{ background: "var(--gold)" }} />
            No Hard Credit Pull
          </div>
          <div className="trust-item">
            <span className="trust-dot" style={{ background: "var(--gold)" }} />
            256-bit Encrypted
          </div>
        </motion.div>
      </div>

      {/* Scroll indicator */}
      <motion.div
        className="scroll-indicator"
        initial={{ opacity: 0, y: 0 }}
        animate={{
          opacity: isLoaded ? 1 : 0,
          y: [0, 8, 0],
        }}
        transition={{
          opacity: { delay: 1.2, duration: 0.8 },
          y: { duration: 2, repeat: Infinity, ease: "easeInOut" }
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--gold)" strokeWidth="1.5">
          <path d="M12 5v14M19 12l-7 7-7-7" />
        </svg>
      </motion.div>
    </section>
  );
}