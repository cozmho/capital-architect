export const metadata = {
  title: "About Capital Architect | Business Funding That Fits Your Reality",
  description: "Meet the team behind Capital Architect's automated fundability scoring and B2B funding solutions.",
};

export default function AboutPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>About Capital Architect</h1>
      <p className="text-muted">
        Capital Architect builds institutional-grade funding infrastructure for business owners who are 
        done leaving money on the table.
      </p>
      
      <h2>Our Mission</h2>
      <p>
        We automate the fundability assessment process using our proprietary Verdic Underwriting Engine, 
        then match qualified businesses with capital at terms that actually work for their reality.
      </p>
      
      <h2>The Capital Architect Difference</h2>
      <ul>
        <li><strong>Verdic Score:</strong> Automated fundability scoring (0-850) with deterministic fix recommendations</li>
        <li><strong>Deterministic Fixes:</strong> 48-72 hour turnaround on credit issues like disputes, Metro2 errors, and inquiry optimization</li>
        <li><strong>Capital Partnerships:</strong> Direct relationships with institutional and private capital sources</li>
      </ul>
      
      <p>
        Ready to get your Verdic™ Score? <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Start your $497 Fundability Audit</a>.
      </p>
    </div>
  );
}