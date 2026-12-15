/**
 * Centralized navigation configuration for Capital Architect
 * Contains header actions, sections for desktop/mobile nav, and footer columns
 */

export const navConfig = {
  header: {
    actions: {
      contactEmail: "support@capitalarchitect.tech",
      primaryCta: {
        label: "Start Audit",
        href: "/assess",
      },
    },
    primaryLinks: [
      { label: "Verdic", href: "/verdic" },
      { label: "Pricing", href: "/pricing" },
      { label: "Education", href: "/education" },
      { label: "Partners", href: "/partners" },
      { label: "About", href: "/about" },
      { label: "FAQ", href: "/faq" },
    ],
    sections: [
      {
        title: "Quick Navigation",
        items: [
          { label: "Home", href: "/" },
          { label: "About", href: "/about" },
          { label: "FAQ", href: "/faq" },
          { label: "Education", href: "/education" },
          { label: "Verdic", href: "/verdic" },
          { label: "Pricing", href: "/pricing" },
        ],
      },
      {
        title: "Partner & Solutions",
        items: [
          { label: "Business Credit", href: "/solutions/business-credit" },
          { label: "Funding", href: "/solutions/funding" },
          { label: "DIY Audit", href: "/solutions/diy-audit" },
          { label: "Partners", href: "/partners" },
          { label: "Expedite", href: "/solutions/expedite" },
          { label: "Blog", href: "/blog" },
        ],
      },
    ],
  },
  guarantee: {
    title: "DIAGNOSTIC GUARANTEE",
    copy: "48–72 hour turnaround with deterministic Verdic knockout fixes.",
  },
  policyLinks: [
    { label: "Privacy", href: "/policies/privacy" },
    { label: "Terms", href: "/policies/terms" },
    { label: "Cookies", href: "/policies/cookies" },
  ],
  footer: {
    columns: [
      {
        title: "Quick Navigation",
        links: [
          { label: "Home", href: "/" },
          { label: "About", href: "/about" },
          { label: "FAQ", href: "/faq" },
          { label: "Education", href: "/education" },
          { label: "Verdic", href: "/verdic" },
          { label: "Pricing", href: "/pricing" },
        ],
      },
      {
        title: "Partner & Solutions",
        links: [
          { label: "Business Credit", href: "/solutions/business-credit" },
          { label: "Funding", href: "/solutions/funding" },
          { label: "DIY Audit", href: "/solutions/diy-audit" },
          { label: "Partners", href: "/partners" },
          { label: "Expedite", href: "/solutions/expedite" },
          { label: "Blog", href: "/blog" },
        ],
      },
      {
        title: "Company",
        links: [
          { label: "Free Assessment", href: "/assess" },
          { label: "Contact", href: "mailto:support@capitalarchitect.tech" },
          { label: "Privacy", href: "/policies/privacy" },
          { label: "Terms", href: "/policies/terms" },
          { label: "Cookies", href: "/policies/cookies" },
        ],
      },
    ],
  },
};