"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { navConfig } from "@/config/navigation";

const guarantee = navConfig.guarantee;

export default function Footer() {
  const { ref, inView } = useInView({ triggerOnce: true, threshold: 0.1 });
  const businessDetails = {
    name: "Capital Architect",
    address: "Madison, WI",
    email: "hello@capitalarchitect.tech",
  };

  return (
    <footer className="footer" ref={ref}>
      <motion.div
        className="footer-inner"
        initial={{ opacity: 0, y: 40 }}
        animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
      >
        <div className="footer-top">
          {/* Brand Column */}
          <motion.div
            className="footer-brand"
            initial={{ opacity: 0, x: -20 }}
            animate={inView ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          >
            <motion.div
              className="nav-logo"
              style={{ marginBottom: 14 }}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={inView ? { scale: 1, opacity: 1 } : { scale: 0.8, opacity: 0 }}
              transition={{ delay: 0.1, duration: 0.5, type: "spring", stiffness: 200 }}
            >
              <div className="nav-logo-mark">
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path
                    d="M3 20l9-16 9 16H3z"
                    stroke="#C8A84B"
                    strokeWidth="1.5"
                    fill="none"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M7.5 20l4.5-8 4.5 8"
                    stroke="#C8A84B"
                    strokeWidth="1"
                    fill="none"
                    strokeLinejoin="round"
                    opacity="0.5"
                  />
                </svg>
              </div>
              <span className="nav-brand">Capital Architect</span>
            </motion.div>
            <p>Institutional-grade funding strategy for business owners who are done leaving money on the table.</p>
            <motion.a
              href="/assess"
              className="footer-assess-btn"
              style={{ marginTop: 20 }}
              whileHover={{ x: 6 }}
              whileTap={{ scale: 0.97 }}
              initial={{ opacity: 0 }}
              animate={inView ? { opacity: 1 } : { opacity: 0 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              Get Your Verdic™ Score
              <svg
                viewBox="0 0 16 16"
                width="14"
                height="14"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M3 8h10M9 4l4 4-4 4"
                  stroke="#C8A84B"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </motion.a>
          </motion.div>

          {/* Column Links */}
          {navConfig.footer.columns.map((column, colIndex) => (
            <motion.div
              key={column.title}
              className="footer-col"
              initial={{ opacity: 0, y: 20 }}
              animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
              transition={{ delay: 0.15 + colIndex * 0.1, duration: 0.5 }}
            >
              <h4>{column.title}</h4>
              <ul>
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        {/* Guarantee Badge */}
        <motion.div
          className="footer-guarantee"
          style={{ marginTop: 48, paddingBottom: 32, borderTop: "1px solid var(--border)" }}
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ delay: 0.5, duration: 0.6 }}
        >
          <div
            className="footer-guarantee-badge"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "12px",
              background: "var(--gold-bg)",
              border: "1px solid var(--gold-bdr)",
              borderRadius: "var(--radius)",
              padding: "16px 24px",
              marginBottom: 16,
            }}
          >
            <motion.div
              className="footer-guarantee-icon"
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "6px",
                background: "var(--gold-bg)",
                border: "1px solid var(--gold-bdr)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              whileHover={{ rotate: 12, scale: 1.1 }}
              transition={{ type: "spring", damping: 18, stiffness: 300 }}
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="var(--gold)"
                strokeWidth="1.5"
              >
                <path d="M9 12l2 2 4-4" />
                <circle cx="12" cy="12" r="10" />
              </svg>
            </motion.div>
            <div>
              <strong
                style={{ color: "var(--gold)", fontSize: "14px", fontWeight: 600 }}
              >
                {guarantee.title}
              </strong>
              <div style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 400 }}>
                {guarantee.copy}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Bottom bar */}
        <motion.div
          className="footer-bottom"
          initial={{ opacity: 0 }}
          animate={inView ? { opacity: 1 } : { opacity: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
        >
          <span>&copy; {new Date().getFullYear()} {businessDetails.name}. All rights reserved.</span>
          <span>
            {businessDetails.address} &middot; {businessDetails.email}
          </span>
        </motion.div>
      </motion.div>
    </footer>
  );
}
