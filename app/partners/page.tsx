export const metadata = {
  title: "Affiliate & ISO Partner Program | Capital Architect",
  description: "Join our partner program to refer clients and earn commissions on successful fundability audits.",
};

export default function PartnersPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Affiliate & Partner Program</h1>
      <p className="text-muted">
        Become a Capital Architect partner and refer clients to our fundability and funding solutions.
      </p>

      <h2>Who We&apos;re Looking For</h2>
      <ul>
        <li>CPAs and tax professionals</li>
        <li>Business consultants and coaches</li>
        <li>Chamber of Commerce partners</li>
        <li>Industry-focused financial advisors</li>
        <li>Independent Sales Organizations (ISOs)</li>
      </ul>
      
      <h2>Partner Benefits</h2>
      <ul>
        <li><strong>30% Recurring Commission:</strong> Earn when clients renew their Verdic subscription</li>
        <li><strong>White-labeled Materials:</strong> Custom-branded audit pages and presentations</li>
        <li><strong>Dedicated Support:</strong> Partner success manager for your clients</li>
        <li><strong>Marketing Resources:</strong> Sales scripts, email templates, social media assets</li>
      </ul>
      
      <p>
        <a href="mailto:support@capitalarchitect.tech" className="text-gold hover:text-gold-lt font-medium">
          Contact us about partnership opportunities →
        </a>
      </p>
    </div>
  );
}