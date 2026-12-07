export const metadata = {
  title: "Cookie Policy | Capital Architect",
  description: "Cookie policy for using Capital Architect's website and services.",
};

const businessDetails = {
  name: "Capital Architect",
  address: "Madison, WI",
  email: "hello@capitalarchitect.tech",
  effectiveDate: "September 2025",
};

export default function CookiesPage() {
  return (
    <div className="policy-container">
      <div className="policy-card">
        <h1>Cookie Policy</h1>
        <p className="policy-date">Last updated: {businessDetails.effectiveDate}</p>

        <section aria-labelledby="intro-heading">
          <h2 id="intro-heading">Introduction</h2>
          <p>
            This Cookie Policy explains how Capital Architect uses cookies and similar
            technologies on our website. By using our site, you consent to our use of
            cookies in accordance with this policy.
          </p>
        </section>

        <section aria-labelledby="what-cookies-heading">
          <h2 id="what-cookies-heading">What Are Cookies?</h2>
          <p>
            Cookies are small text files stored on your device when you visit websites.
            They help websites function properly and provide useful information to site
            operators.
          </p>
        </section>

        <section aria-labelledby="how-we-use-heading">
          <h2 id="how-we-use-heading">How We Use Cookies</h2>
          <p>
            We use cookies for the following purposes:
          </p>
          <ul>
            <li>
              <strong>Essential Cookies:</strong> Necessary for the website to function
              properly (e.g., login authentication).
            </li>
            <li>
              <strong>Analytics Cookies:</strong> Help us understand how visitors
              interact with our site so we can improve the user experience.
            </li>
            <li>
              <strong>Preference Cookies:</strong> Remember your settings and
              preferences for a better experience.
            </li>
          </ul>
        </section>

        <section aria-labelledby="your-rights-heading">
          <h2 id="your-rights-heading">Your Cookie Rights</h2>
          <p>You have the right to:</p>
          <ul>
            <li>Access information about cookies used on our site</li>
            <li>Delete existing cookies from your device</li>
            <li>Block cookies from being placed on your device</li>
            <li>Manage cookie settings through your browser controls</li>
          </ul>
        </section>

        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading">Contact Us</h2>
          <p>
            For questions about our Cookie Policy, contact us at:
          </p>
          <p>
            <strong>{businessDetails.name}</strong><br />
            {businessDetails.address}<br />
            <a href={`mailto:${businessDetails.email}`} className="policy-link">
              {businessDetails.email}
            </a>
          </p>
        </section>
      </div>
    </div>
  );
}