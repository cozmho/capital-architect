export const metadata = {
  title: "Fundability Education Center | Capital Architect",
  description: "Learn how to improve your business's fundability score with our comprehensive education center.",
};

export default function EducationPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Fundability Education Center</h1>
      <p className="text-muted">
        Master the fundamentals of business fundability and learn how to optimize your profile for capital access.
      </p>

      <h2>Understanding Your Verdic Score</h2>
      <p>
        Our Verdic Underwriting Engine produces a 0-850 score based on 12 key fundability factors,
        including credit profile, financial health, and business stability.
      </p>

      <h2>Key Topics</h2>
      <ul>
        <li><a href="/assess" className="text-gold hover:text-gold-lt font-medium">Fundability Audit Process</a></li>
        <li><a href="/verdic" className="text-gold hover:text-gold-lt font-medium">How Verdic Scores Work</a></li>
        <li><a href="/pricing" className="text-gold hover:text-gold-lt font-medium">Pricing & Packages</a></li>
        <li><a href="/solutions/funding" className="text-gold hover:text-gold-lt font-medium">Funding Solutions</a></li>
      </ul>
      
      <p className="mt-8">
        Ready to get your personalized Verdic Score? <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Start your $497 Fundability Audit</a>.
      </p>
    </div>
  );
}