export const metadata = {
  title: "Transparent Pricing | Capital Architect",
  description: "Clear, upfront pricing for Capital Architect's Fundability Audit and business funding solutions.",
};

export default function PricingPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Transparent Pricing</h1>
      <p className="text-muted">
        No hidden fees, no upsells. Just clear pricing for professional business fundability.
      </p>
      
      <h2>Fundability Audit $497</h2>
      <p>
        One-time fee for your complete Verdic™ Score assessment, credit analysis, and 
        6-month strategic plan. Includes automated dispute filing and Metro2 correction.
      </p>
      
      <h2>What You Get</h2>
      <ul>
        <li>Automated Verdic™ Score (0-850) with detailed breakdown</li>
        <li>Deterministic credit fix recommendations</li>
        <li>48-72 hour turnaround on most issues</li>
        <li>Personalized capital strategy</li>
      </ul>
      
      <h2>Ready to Start?</h2>
      <p>
        <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Begin Your Audit →</a>
      </p>
    </div>
  );
}