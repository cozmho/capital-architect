export const metadata = {
  title: "DIY Fundability Audit | Capital Architect",
  description: "Self-service fundability audit tool for entrepreneurs who want to diagnose credit issues on their own.",
};

export default function DiyAuditPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Express DIY Fundability Audit</h1>
      <p className="text-muted">
        Self-service credit diagnosis and remediation for entrepreneurs ready to fix their fundability.
      </p>
      
      <h2>What You Get</h2>
      <ul>
        <li>Automated score diagnostic tool</li>
        <li>Step-by-step fix guides</li>
        <li>Dispute letter templates</li>
        <li>30-day action plan</li>
      </ul>
      
      <h2>Who This Is For</h2>
      <p>
        Entrepreneurs who want to understand and improve their credit profile independently, 
        or as a precursor to our full audit service.
      </p>
      
      <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Upgrade to Full Audit ($497) →</a>
    </div>
  );
}