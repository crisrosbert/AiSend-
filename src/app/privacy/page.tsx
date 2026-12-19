import LegalShell from '../(marketing)/legal-shell'

export const metadata = {
  title: 'Privacy Policy — PerfChat',
  description: 'How PerfChat collects, uses, and protects your data.',
  robots: { index: true, follow: true },
}

/**
 * Public Privacy Policy. Required for Razorpay onboarding and Meta Tech
 * Provider / App Review. Covers data collected, WhatsApp/Meta platform
 * data, payment data, sharing, retention, security, and user rights.
 *
 * NOTE: This is a solid, honest baseline written for an Indian SaaS. It
 * is not legal advice — have a lawyer review before relying on it for
 * compliance, and fill in the bracketed company/contact details.
 */
export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" subtitle="Last updated: December 2026">
      <p>
        This Privacy Policy explains how <strong>PerfChat</strong> (&quot;PerfChat&quot;,
        &quot;we&quot;, &quot;us&quot;), a product of <strong>WE3 MEDIA, 138 A Block 1st, 138 Teachers Housing Society, Kanpur, Uttar Pradesh 208013, India (Udyam Reg. No. UDYAM-UP-43-0099102)</strong> (brand: PerformanceMktg), collects, uses, shares, and protects information when you use our
        WhatsApp marketing and engagement platform (the &quot;Service&quot;) available at
        app.performancemktg.net and related domains. By using the Service, you agree to this Policy.
      </p>

      <h2>1. Who we are</h2>
      <p>
        PerfChat provides software that lets businesses send and receive messages, run
        campaigns, automate replies, and manage customers on the WhatsApp Business Platform, using
        the WhatsApp Business Platform provided by Meta Platforms, Inc.
      </p>

      <h2>2. Information we collect</h2>
      <h3>Information you provide</h3>
      <ul>
        <li><strong>Account data:</strong> name, email, phone number, business name, and password.</li>
        <li><strong>Business profile:</strong> your WhatsApp Business Account details, phone number IDs, and message templates you create.</li>
        <li><strong>Contacts you upload:</strong> the phone numbers and contact details of the customers you choose to message.</li>
        <li><strong>Payment data:</strong> when you purchase a plan, payment is processed by our payment partner (Razorpay). We do not store full card numbers.</li>
      </ul>
      <h3>Information collected automatically</h3>
      <ul>
        <li>Usage data such as features used, campaigns sent, and message delivery status.</li>
        <li>Device and log data such as IP address, browser type, and timestamps, used for security and reliability.</li>
      </ul>
      <h3>WhatsApp / Meta data</h3>
      <p>
        When you connect your WhatsApp Business Account, we process messages and related metadata
        (sender, recipient, timestamp, delivery and read status) strictly to provide the Service.
        This data is handled in accordance with Meta&apos;s WhatsApp Business Platform terms and
        policies.
      </p>
      <p>
        You connect your WhatsApp Business Account through Meta&apos;s Embedded Signup, using Facebook
        Login for Business. During signup you grant us the <em>whatsapp_business_management</em> and{' '}
        <em>whatsapp_business_messaging</em> permissions. We use them only to (a) read your WhatsApp
        Business Account and phone number details, (b) create and manage your message templates, and
        (c) send and receive messages and delivery status on your behalf, as you direct. We store the
        access token that Meta issues for your account encrypted, and you can disconnect your number at
        any time from the Settings screen, which removes the stored token. We do not use WhatsApp or
        Meta platform data for advertising, for profiling beyond your own customer management, or sell it.
      </p>

      <h3>Ad-click referral data</h3>
      <p>
        When someone messages your WhatsApp number from a Click-to-WhatsApp ad, WhatsApp includes
        ad reference details (such as the ad ID and headline) in the incoming message. We save
        these with the contact so you can see which ad produced the conversation. We do not use
        Meta platform data for advertising to anyone, build profiles for any purpose other than
        your own customer management, or sell it.
      </p>
      <h3>Optional integrations</h3>
      <p>
        If you enable the Google Sheets integration, new leads are appended to a spreadsheet you
        own and have shared with our service account. We only write rows to that sheet.
      </p>
      <h3>AI agents</h3>
      <p>
        If you or your team turn on an AI agent or AI-assisted features, the text of your
        customers&apos; WhatsApp messages, together with the business information and
        conversation context needed to write a reply, may be sent to our AI providers (OpenAI and
        Google Gemini) so they can generate a response. This only happens when AI features are
        enabled for your account. The providers act as sub-processors for us (see Section 4).
      </p>

      <h2>3. How we use information</h2>
      <ul>
        <li>To provide, operate, and maintain the Service.</li>
        <li>To send and receive WhatsApp messages on your behalf, as you direct.</li>
        <li>To process payments and manage your subscription.</li>
        <li>To provide customer support and respond to your requests.</li>
        <li>To improve the Service, prevent fraud, and ensure security.</li>
        <li>To comply with legal obligations.</li>
      </ul>

      <h2>4. How we share information</h2>
      <p>We do not sell your personal data. We share information only with the following recipients:</p>
      <ul>
        <li><strong>Meta / WhatsApp:</strong> to deliver messages through the WhatsApp Business Platform.</li>
        <li><strong>OpenAI and Google (Gemini):</strong> AI providers that process customer message text and conversation context when a business enables AI agents, to generate replies.</li>
        <li><strong>Supabase:</strong> our database and authentication provider, which stores account data, contacts, conversations and messages. Our database is hosted in Tokyo, Japan.</li>
        <li><strong>Our hosting provider (Vercel):</strong> which runs the application and processes requests and logs on our behalf.</li>
        <li><strong>Razorpay:</strong> our payment processor, for subscription payments.</li>
        <li><strong>Google (only if you enable the Google Sheets integration):</strong> to write lead rows to your spreadsheet.</li>
        <li><strong>Authorities</strong> when required by law or to protect rights and safety.</li>
      </ul>
      <p>
        These providers process data on our behalf under confidentiality and data-protection
        obligations and only for the purposes described in this Policy.
      </p>

      <h3>Transfers outside India</h3>
      <p>
        Some of these providers (including Meta, OpenAI, Google and Supabase) store or process data
        on servers located outside India (for example, our database is hosted by Supabase in Tokyo,
        Japan). By using the Service you understand that your data, and
        your customers&apos; message data, may be transferred to and processed in other countries.
        We transfer data only to the providers listed above and only to deliver the Service.
      </p>

      <h2>5. Data retention</h2>
      <p>
        We keep data only as long as needed for the purposes in this Policy. In practice:
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, margin: '8px 0' }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid #d5ded9' }}>Data</th>
            <th style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid #d5ded9' }}>How long we keep it</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>Account, contacts, conversations and messages</td>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>While your account is active. Deleted within 30 days of an account deletion request, unless the law requires us to keep it.</td>
          </tr>
          <tr>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>WhatsApp access token</td>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>Stored encrypted while your number is connected. Removed when you disconnect or when your account is deleted.</td>
          </tr>
          <tr>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>Billing and tax records (invoices, payment references)</td>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>Kept for the period required by Indian tax and accounting law, even after account deletion.</td>
          </tr>
          <tr>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>Security and server logs (IP address, timestamps)</td>
            <td style={{ padding: '8px', borderBottom: '1px solid #eef2ef' }}>Kept for a limited period for security and reliability, then deleted or anonymised.</td>
          </tr>
        </tbody>
      </table>
      <p>
        You may request deletion of your account and associated data at any time (see Section 7).
        When your account is deleted we remove your data as described above, except records that we
        must keep to comply with legal obligations such as tax and accounting rules.
      </p>

      <h2>5A. Cookies and similar technologies</h2>
      <p>
        We use only the cookies and browser storage that the Service needs to work: a sign-in session so you stay logged in,
        and small settings such as remembered filters. We do not use advertising cookies and we do not run third-party
        advertising trackers on the app. The website chat widget that a business installs on its own site stores an anonymous
        visitor ID in the visitor&apos;s browser so a conversation can continue; that business is responsible for telling its
        visitors. You can clear or block cookies in your browser, but the app will not work without the sign-in session.
      </p>

      <h2>6. Security</h2>
      <p>
        We use industry-standard measures to protect your data, including encryption of sensitive
        credentials (such as access tokens) and access controls. No method of transmission or
        storage is completely secure, but we work to protect your information and notify you of
        material incidents as required by law.
      </p>

      <p>
        If we learn of a personal data breach that affects your account, we will tell you without undue delay and explain
        what happened and what you should do. Our agreement for customers who are controllers of their contacts&apos; data is the{' '}
        <a href="/data-processing-agreement">Data Processing Agreement</a>.
      </p>

      <h2>7. Your rights</h2>
      <p>
        Subject to applicable law, you may request to access, correct, export, or delete your
        personal data, and you may withdraw consent for certain processing. To exercise these
        rights, contact us at the address in Section 10.
      </p>
      <p>
        <strong>Deleting your account and data:</strong> email{' '}
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a> from your account
        email address, or use our <a href="/data-deletion">data deletion page</a>, which also shows
        the status of requests made through Facebook. We process deletion requests within 30 days.
      </p>

      <h2>8. Your customers&apos; data</h2>
      <p>
        You are responsible for obtaining any consents required to message the contacts you upload,
        and for complying with WhatsApp&apos;s policies and applicable laws (including anti-spam and
        data-protection laws). You act as the data controller for your contacts; we act as a
        processor on your behalf.
      </p>

      <h2>9. Children</h2>
      <p>The Service is not directed to individuals under 18, and we do not knowingly collect their data.</p>

      <h2>10. Contact us</h2>
      <p>
        For any privacy questions or requests, contact us at{' '}
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>. We aim to respond within a
        reasonable timeframe.
      </p>

      <h3>Grievance Officer</h3>
      <p>
        Grievance Officer, WE3 MEDIA, 138 A Block 1st, 138 Teachers Housing Society, Kanpur, Uttar
        Pradesh 208013, India. Email:{' '}
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>. Phone: +91 87078
        79485. Write to this address with any complaint about how your personal data is handled and
        we will acknowledge it and reply within a reasonable time.
      </p>

      <h2>11. Changes to this Policy</h2>
      <p>
        We may update this Policy from time to time. Material changes will be posted on this page
        with an updated &quot;Last updated&quot; date.
      </p>
    </LegalShell>
  )
}
