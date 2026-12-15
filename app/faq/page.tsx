export const metadata = {
  title: "FAQ | Capital Architect",
  description: "Frequently Asked Questions about Capital Architect's fundability audit, Verdic underwriting engine, and business funding solutions.",
};

export default function FAQPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Frequently Asked Questions</h1>

      <h2>How does the $497 Fundability Audit work?</h2>
      <p>
        Our audit is an automated scoring process that analyzes your business profile, credit factors,
        and financial data to generate a Verdic Score (0-850) with specific, actionable recommendations.
      </p>

      <h2>What is the Verdic Underwriting Engine?</h2>
      <p>
        Verdic is Capital Architect&apos;s proprietary automated underwriting system that evaluates fundability
        factors and provides deterministic fixes for credit issues, enabling 48-72 hour turnaround times.
      </p>
      
      <h2>How long does the audit take?</h2>
      <p>
        Most clients receive their Verdic Score and recommendations within 48-72 hours after submitting 
        their intake information.
      </p>
      
      <h2>Will Capital Architect check my credit?</h2>
      <p>
        No hard inquiries are made to your personal or business credit files. We work with the data 
        you provide and publicly available scoring models.
      </p>
      
      <p>
        Have more questions? <a href="mailto:support@capitalarchitect.tech" className="text-gold hover:text-gold-lt font-medium">Contact support</a>.
      </p>
    </div>
  );
}