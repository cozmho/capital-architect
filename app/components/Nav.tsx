"use client";

import { useEffect, useState } from "react";
import { SignInButton, UserButton, Show } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { navConfig } from "@/config/navigation";

interface NavProps {
  clerkEnabled?: boolean;
}

export default function Nav({ clerkEnabled = true }: NavProps) {
  const pathname = usePathname();
  const [openPathname, setOpenPathname] = useState<string | null>(null);
  const menuOpen = openPathname === pathname;
  const closeMenu = () => setOpenPathname(null);
  const { header, policyLinks } = navConfig;

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPathname(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <>
      <nav aria-label="Main navigation">
        <Link href="/" className="nav-logo">
          <div className="nav-logo-mark">
            <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M3 20l9-16 9 16H3z" stroke="#C8A84B" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
              <path d="M7.5 20l4.5-8 4.5 8" stroke="#C8A84B" strokeWidth="1" fill="none" strokeLinejoin="round" opacity="0.5" />
            </svg>
          </div>
          <span className="nav-brand">Capital Architect</span>
        </Link>

        <ul className="nav-links">
          {header.primaryLinks.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={pathname === item.href ? "active" : undefined}
              >
                {item.label}
              </Link>
            </li>
          ))}

          {clerkEnabled && (
            <>
              <Show when="signed-out">
                <li>
                  <SignInButton mode="redirect">
                    <button type="button" className="nav-signin">
                      Sign In
                    </button>
                  </SignInButton>
                </li>
              </Show>
              <Show when="signed-in">
                <li>
                  <Link
                    href="/dashboard/client"
                    className={pathname?.startsWith("/dashboard") ? "active" : undefined}
                  >
                    Dashboard
                  </Link>
                </li>
                <li>
                  <UserButton />
                </li>
              </Show>
            </>
          )}

          <li>
            <Link href={header.actions.primaryCta.href} className="nav-cta">
              {header.actions.primaryCta.label}
            </Link>
          </li>
        </ul>

        <div className="nav-mobile-actions">
          <Link href={header.actions.primaryCta.href} className="nav-cta nav-cta-mobile">
            {header.actions.primaryCta.label}
          </Link>
          <button
            type="button"
            className={`nav-hamburger${menuOpen ? " open" : ""}`}
            onClick={() => setOpenPathname((prev) => (prev === pathname ? null : pathname))}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div
          className="mobile-menu-backdrop"
          aria-hidden="true"
          onClick={closeMenu}
        />
      )}

      <div
        id="mobile-nav-drawer"
        className={`mobile-menu${menuOpen ? " open" : ""}`}
        aria-hidden={!menuOpen}
      >
        <div className="mobile-menu-inner">
          {header.sections.map((section) => (
            <div key={section.title} className="mobile-menu-section">
              <div className="mobile-menu-heading">{section.title}</div>
              <div className="mobile-menu-links">
                {section.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMenu}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}

          <div className="mobile-menu-section">
            <div className="mobile-menu-heading">Policies</div>
            <div className="mobile-menu-links">
              {policyLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="mobile-menu-ctas">
            <Link
              href={header.actions.primaryCta.href}
              className="btn-primary mobile-menu-cta"
              onClick={closeMenu}
            >
              {header.actions.primaryCta.label}
            </Link>
            {clerkEnabled && (
              <>
                <Show when="signed-out">
                  <SignInButton mode="redirect">
                    <button
                      type="button"
                      className="btn-ghost mobile-menu-cta"
                      onClick={closeMenu}
                    >
                      Sign In
                    </button>
                  </SignInButton>
                </Show>
                <Show when="signed-in">
                  <Link
                    href="/dashboard/client"
                    className="btn-ghost mobile-menu-cta"
                    onClick={closeMenu}
                  >
                    Dashboard
                  </Link>
                </Show>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
