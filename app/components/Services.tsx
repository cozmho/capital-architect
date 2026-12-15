"use client";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { useState, useRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export default function Services() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.05 });
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);

  const services = [
    {
      id: 1,
      badge: "Start Here · $497",
      title: "Fundability Audit",
      description:
        "Not sure if you're ready for capital? Your Verdic™ score tells you exactly where you stand — Metro 2 errors, entity gaps, inquiry damage, and everything lenders actually look at.",
      href: "/assess",
      label: "Get Your Audit",
    },
    {
      id: 2,
      badge: "Credit Architecture",
      title: "Credit Optimization",
      description:
        "Ready to repair the damage and build institutional-grade credit? FCRA-compliant dispute strategy, tradeline positioning, and entity structure — built for the funding application, not just a better score.",
      href: "/assess",
      label: "Learn How",
    },
    {
      id: 3,
      badge: "Capital Strategy · 10% success fee",
      title: "Funding Strategy",
      description:
        "Get a true capital partner. From application positioning through lender routing and term negotiation — we don't take a fee until you're funded. Your win is the only win that counts.",
      href: "/assess",
      label: "Start the Conversation",
    },
  ];

  // Staggered container variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15,
        delayChildren: 0.1,
      },
    },
  };

  // Card variants for entrance animation
  const cardVariants = {
    hidden: { opacity: 0, y: 32, scale: 0.97 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        type: "spring" as const,
        damping: 25,
        stiffness: 120,
      },
    },
  };

  return (
    <section className="services-section" id="services">
      <div className="section-header-container">
        <motion.div
          className="section-eyebrow"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: inView ? 1 : 0, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <span className="highlight">What We Do</span>
        </motion.div>

        <motion.h2
          className="section-title"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: inView ? 1 : 0, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut", delay: 0.1 }}
        >
          Everything you need to access capital with confidence.
        </motion.h2>
      </div>

      <motion.div
        ref={ref}
        className="service-cards-container"
        variants={containerVariants}
        initial="hidden"
        animate={inView ? "visible" : "hidden"}
      >
        {services.map((service, index) => {
          const isActive = activeIndex === index;
          const isHovered = hoveredIndex === index;

          return (
            <motion.div
              key={service.id}
              ref={el => { if (el) cardRefs.current[index] = el; }}
              className={cn(
                "service-card",
                isActive && "active",
                isHovered && "hovered"
              )}
              variants={cardVariants}
              transition={{ delay: index * 0.15 }}
              onMouseEnter={() => {
                setActiveIndex(index);
                setHoveredIndex(index);
              }}
              onMouseLeave={() => {
                setActiveIndex(null);
                setHoveredIndex(null);
              }}
              whileHover={{
                y: -8,
                transition: { type: "spring" as const, damping: 20, stiffness: 300 }
              }}
            >
              <div className="card-badge">{service.badge}</div>
              <h3 className="card-title">{service.title}</h3>
              <p className="card-description">{service.description}</p>
              <Link
                href={service.href}
                className={cn(
                  "card-link",
                  isActive && "pulse",
                  isHovered && "link-hovered"
                )}
              >
                <span>{service.label}</span>
                <motion.span
                  className="link-arrow-wrapper"
                  animate={isHovered ? { x: 4 } : { x: 0 }}
                  transition={{ type: "spring" as const, damping: 20, stiffness: 300 }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="link-arrow"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </motion.span>
              </Link>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}