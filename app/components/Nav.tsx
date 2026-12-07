import Link from "next/link";

export default function Nav() {
  return (
    <nav aria-label="Main navigation">
      <Link href="/" className="nav-logo" aria-label="Capital Architect home">
        <div className="nav-logo-mark">
          <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M3 20l9-16 9 16H3z" stroke="#C8A84B" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            <path d="M7.5 20l4.5-8 4.5 8" stroke="#C8A84B" strokeWidth="1" fill="none" strokeLinejoin="round" opacity="0.5" />
          </svg>
        </div>
        <span className="nav-brand">Capital Architect</span>
      </Link>
      <ul className="nav-links">
        <li><a href="#services">Services</a></li>
        <li><a href="#verdic">How It Works</a></li>
        <li><a href="#results">Results</a></li>
        <li><a href="#resources">Resources</a></li>
        <li><Link href="/assess" className="nav-cta">Get Your Score</Link></li>
      </ul>
    </nav>
  );
}
