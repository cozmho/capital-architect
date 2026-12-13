import { SignInButton, SignUpButton, UserButton, Show } from "@clerk/nextjs";
import Link from "next/link";
import { navConfig } from "@/config/navigation";

export default function Nav() {
  const { header } = navConfig;
  const sections = header.sections;
  const policyLinks = navConfig.policyLinks;

  return (
    <nav aria-label="Main navigation">
      <div className="nav-logo">
        <div className="nav-logo-mark">
          <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M3 20l9-16 9 16H3z" stroke="#C8A84B" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            <path d="M7.5 20l4.5-8 4.5 8" stroke="#C8A84B" strokeWidth="1" fill="none" strokeLinejoin="round" opacity="0.5" />
          </svg>
        </div>
        <span className="nav-brand">Capital Architect</span>
      </div>

      {/* Desktop Navigation - Two Column Structured Menu */}
      <ul className="nav-links">
        {/* Section 1: Quick Navigation */}
        {sections[0]?.items.map((item: { label: string; href: string }) => (
          <li key={item.href}>
            <Link href={item.href}>{item.label}</Link>
          </li>
        ))}

        {/* Section 2: Partner & Solutions */}
        {sections[1]?.items.map((item: { label: string; href: string }) => (
          <li key={item.href}>
            <Link href={item.href}>{item.label}</Link>
          </li>
        ))}

        {/* Policy Links */}
        {policyLinks.map((link) => (
          <li key={link.href}>
            <Link href={link.href}>{link.label}</Link>
          </li>
        ))}

        {/* Authentication & CTAs */}
        <Show when="signed-out">
          <li><SignInButton mode="redirect">Sign In</SignInButton></li>
          <li>
            <SignUpButton mode="redirect">{header.actions.primaryCta.label}</SignUpButton>
          </li>
        </Show>
        <Show when="signed-in">
          <li><a href="/dashboard/client" style={{ color: "var(--muted)", fontSize: "14px" }}>Dashboard</a></li>
          <li><UserButton /></li>
          <li><Link href={header.actions.primaryCta.href} className="nav-cta">Get Your Score</Link></li>
        </Show>
      </ul>
    </nav>
  );
}
