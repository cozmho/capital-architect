export const metadata = {
  title: "Business & Personal Funding | Capital Architect",
  description: "Access business loans, personal lines of credit, and funding solutions tailored to your fundability profile.",
};

export default function FundingPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Business & Personal Funding</h1>
      <p className="text-muted">
        Connect with institutional and private capital sources matched to your Verdic score.
      </p>
      
      <h2>Funding Options</h2>
      <ul>
        <li><strong>SBA 7(a) Loans:</strong> Up to $5M with DSCR ≥ 1.25 qualification</li>
        <li><strong>Equipment Financing:</strong> 0% down options for qualifying businesses</li>
        <li><strong>Revolving Lines:</strong> Bank statement lines of credit</li>
        <li><strong>Invoice Factoring:</strong> Advance against outstanding invoices</li>
      </ul>
      
      <h2>Pre-Qualified Funding</h2>
      <p>
        Complete your Fundability Audit first to receive pre-qualified offers from our 
        network of institutional partners.
      </p>
      
      <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Start Assessment ($497) →</a>
    </div>
  );
}