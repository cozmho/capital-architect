export const metadata = {
  title: "Latest Funding Insights | Capital Architect",
  description: "Latest insights on business funding, credit optimization, and capital strategy from the Capital Architect team.",
};

export default function BlogPage() {
  return (
    <div className="content-page max-w-3xl mx-auto py-12 px-4">
      <h1>Latest Funding Insights</h1>
      <p className="text-muted">
        Analysis, strategies, and industry trends for business owners seeking capital access.
      </p>

      <h2>Featured Insights</h2>
      <ul>
        <li>
          <strong>Understanding SBA 7(a) DSCR Requirements</strong>
          <p>How to qualify for SBA loans with DSCR ≥ 1.25 and avoid common rejection reasons.</p>
        </li>
        <li>
          <strong>Business Credit vs. Personal Credit in Funding</strong>
          <p>Why your business profile matters more than your personal FICO score for commercial loans.</p>
        </li>
        <li>
          <strong>Metro2 Error Detection and Correction</strong>
          <p>The hidden issue that can knock 50+ points off your business credit score and how to fix it.</p>
        </li>
      </ul>

      <h2>Coming Soon</h2>
      <p>
        We&apos;re actively developing comprehensive content on funding strategies, credit optimization,
        and capital access. Check back soon for new insights.
      </p>
      
      <a href="/assess" className="text-gold hover:text-gold-lt font-medium">Get Your Capital Strategy →</a>
    </div>
  );
}