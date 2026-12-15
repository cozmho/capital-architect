export const metadata = {
  title: "Verdic Underwriting Engine | Capital Architect",
  description: "Meet Verdic - Capital Architect's automated underwriting engine for business fundability scoring and credit optimization.",
};

export default function VerdicPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Verdic Underwriting Engine</h1>
      <p className="text-muted">
        Capital Architect&apos;s proprietary automated underwriting system for business fundability optimization.
      </p>
      
      <h2>How Verdic Works</h2>
      <p>
        Verdic combines institutional-grade underwriting models with automated credit repair workflows. 
        We analyze your business profile and identify knockout fixes that improve scores in 48-72 hours.
      </p>
      
      <h2>Key Capabilities</h2>
      <ul>
        <li><strong>Automated Scoring:</strong> FICO 627 → 720+ Tier A optimization</li>
        <li><strong>Deterministic Fixes:</strong> Dispute removal, Metro2 error correction, inquiry optimization</li>
        <li><strong>Capital Matching:</strong> Match with appropriate funding sources based on risk profile</li>
      </ul>
      
      <h2>Get Started</h2>
      <p>
        Run your free assessment to see your Verdic Score breakdown and specific recommendations.
      </p>
      <p>
        <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Start Assessment ($497) →</a>
      </p>
    </div>
  );
}