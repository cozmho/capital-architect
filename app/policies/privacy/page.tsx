export const metadata = {
  title: "Privacy Policy | Capital Architect",
  description: "Privacy policy for using Capital Architect's website and services.",
};

const businessDetails = {
  name: "Capital Architect",
  address: "Madison, WI",
  email: "hello@capitalarchitect.tech",
  effectiveDate: "September 2025",
};

export default function PrivacyPage() {
  return (
    <div className="policy-container">
      <div className="policy-card">
        <h1>Privacy Policy</h1>
        <p className="policy-date">Last updated: {businessDetails.effectiveDate}</p>

        <section aria-labelledby="intro-heading">
          <h2 id="intro-heading">Introduction</h2>
          <p>
            At Capital Architect, we value your privacy and are committed to protecting
            your personal information. This Privacy Policy describes how we collect, use,
            and safeguard your information when you use our website and services.
          </p>
        </section>

        <section aria-labelledby="information-heading">
          <h2 id="information-heading">Information We Collect</h2>
          <p>We may collect the following information:</p>
          <ul>
            <li>
              <strong>Personal Information:</strong> Name, email, phone number, business
              details, and payment information.
            </li>
            <li>
              <strong>Usage Data:</strong> Pages visited, features used, and interaction
              logs.
            </li>
            <li>
              <strong>Technical Data:</strong> IP address, browser type, device information,
              and cookies.
            </li>
          </ul>
        </section>

        <section aria-labelledby="use-heading">
          <h2 id="use-heading">How We Use Your Information</h2>
          <p>We use your information to:</p>
          <ul>
            <li>Provide and improve our services</li>
            <li>Process payments and manage subscriptions</li>
            <li>Communicate with you about your account and our services</li>
            <li>Comply with legal obligations</li>
            <li>Prevent fraudulent or unauthorized activities</li>
          </ul>
        </section>

        <section aria-labelledby="sharing-heading">
          <h2 id="sharing-heading">Information Sharing</h2>
          <p>
            We do not sell your personal information. We may share information with:
          </p>
          <ul>
            <li>Service providers who assist in operating our website</li>
            <li>Legal authorities when required by law</li>
            <li>Business partners with your explicit consent</li>
          </ul>
        </section>

        <section aria-labelledby="security-heading">
          <h2 id="security-heading">Data Security</h2>
          <p>
            We implement appropriate security measures to protect your information
            against unauthorized access, alteration, disclosure, or destruction.
          </p>
        </section>

        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading">Contact Us</h2>
          <p>
            If you have questions about this Privacy Policy, please contact us at:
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