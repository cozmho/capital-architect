export const metadata = {
  title: "Expedite Underwriting Process | Capital Architect",
  description: "Accelerate your funding timeline with our expedited underwriting service for time-sensitive capital needs.",
};

export default function ExpeditePage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Expedite Underwriting Process</h1>
      <p className="text-muted">
        Fast-track your funding with our expedited underwriting and verification service.
      </p>
      
      <h2>Standard vs. Expedited</h2>
      <p>
        Our standard process delivers results in 48-72 hours. For time-sensitive capital needs, 
        our expedited service prioritizes your application.
      </p>
      
      <h2>Expedited Service</h2>
      <ul>
        <li><strong>24-hour turnaround:</strong> Priority Verdic scoring and recommendations</li>
        <li><strong>Rush verification:</strong> Expedited document and data validation</li>
        <li><strong>Escalated support:</strong> Dedicated account manager for your case</li>
      </ul>
      
      <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Request Expedited Audit →</a>
    </div>
  );
}