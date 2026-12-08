import LegalShell from '../(marketing)/legal-shell'
import { isWalletMode } from '@/lib/billing/mode'

export const metadata = {
  title: 'Terms & Conditions — PerfChat',
  description: 'The terms governing your use of PerfChat.',
  robots: { index: true, follow: true },
}

/**
 * Public Terms & Conditions. Required for Razorpay (which specifically
 * checks for clear pricing, refund/cancellation, and acceptable-use
 * terms) and for Meta review. Baseline for an Indian SaaS — not legal
 * advice; have a lawyer review and fill bracketed details.
 */
export default function TermsPage() {
  // Default: customers pay Meta directly (Tech Provider model). Wallet wording
  // only appears when the app is explicitly switched to wallet billing.
  const wallet = isWalletMode()
  return (
    <LegalShell title="Terms &amp; Conditions" subtitle="Last updated: December 2026">
      <p>
        These Terms &amp; Conditions (&quot;Terms&quot;) govern your access to and use of the
        <strong> PerfChat</strong> platform (the &quot;Service&quot;), operated by <strong>WE3 MEDIA, 138 A Block 1st, 138 Teachers Housing Society, Kanpur, Uttar Pradesh 208013, India (Udyam Reg. No. UDYAM-UP-43-0099102)</strong> (brand: PerformanceMktg). By creating an account or
        using the Service, you agree to these Terms. If you do not agree, do not use the Service.
      </p>

      <h2>1. The Service</h2>
      <p>
        PerfChat provides software to send and receive messages, run campaigns, automate
        replies, and manage customers on the WhatsApp Business Platform via the WhatsApp
        Business API, and to collect leads from websites into one dashboard. We are an independent
        software provider; WhatsApp and Meta are trademarks of Meta Platforms, Inc.
      </p>

      <h2>2. Accounts</h2>
      <ul>
        <li>You must provide accurate information and keep your credentials secure.</li>
        <li>You are responsible for all activity under your account.</li>
        <li>You must be at least 18 and able to enter into a binding contract.</li>
      </ul>

      <h2>{wallet ? '3. Plans, message credits & billing' : '3. Plans & billing'}</h2>
      <ul>
        <li>
          We offer a Free plan and paid plans: Starter ₹500 per month, Growth ₹1,000 per month and
          Scale ₹1,500 per month, billed in advance. Yearly billing is 10 times the monthly price.
          All prices are in Indian rupees and exclusive of tax.
        </li>
        {wallet ? (
          <>
            <li>
              WhatsApp message charges apply per message in addition to your plan. They consist of
              Meta&apos;s per-message rates for the message category and the recipient&apos;s country,
              plus PerfChat platform charges. Rates set by Meta may change. See the{' '}
              <a href="/pricing">Pricing page</a> for the current details.
            </li>
            <li>Message credits are prepaid and deducted from your wallet as messages are sent.</li>
          </>
        ) : (
          <li>
            WhatsApp message charges are separate from your plan. Meta bills them directly to the
            payment method you add to your WhatsApp Business account, at Meta&apos;s per-message rates
            for the message category and the recipient&apos;s country. PerfChat does not collect or
            resell message charges. Rates set by Meta may change. See the{' '}
            <a href="/pricing">Pricing page</a> for details.
          </li>
        )}
        <li>Applicable taxes (e.g. GST) are added to the prices above where they apply.</li>
      </ul>

      <h2>4. Refunds &amp; cancellation</h2>
      <ul>
        <li>You may cancel your subscription at any time; cancellation takes effect at the end of the current billing cycle.</li>
        <li>
          Subscription fees are generally non-refundable once a billing cycle has begun, except
          where required by law. If you believe you were charged in error, contact us within 7 days
          and we will review the request in good faith.
        </li>
        {wallet && (
          <li>
            Prepaid message credits are non-refundable once purchased, but unused credits remain
            available in your wallet while your account is active.
          </li>
        )}
        <li>Refunds, where approved, are processed to the original payment method via our payment partner.</li>
      </ul>

      <p>The full rules are in our <a href="/refund-policy">Refund &amp; Cancellation Policy</a>.</p>

      <h2>5. Acceptable use</h2>
      <p>The detailed rules are in our <a href="/acceptable-use">Acceptable Use Policy</a>. You agree not to use the Service to:</p>
      <ul>
        <li>Send spam, unsolicited, or unlawful messages, or message people without required consent.</li>
        <li>Violate WhatsApp&apos;s or Meta&apos;s policies, or any applicable law.</li>
        <li>Send content that is fraudulent, abusive, hateful, or infringing.</li>
        <li>Attempt to disrupt, reverse-engineer, or gain unauthorized access to the Service.</li>
      </ul>
      <p>
        Violations may result in suspension or termination, and may cause Meta to restrict your
        WhatsApp Business Account — for which we are not responsible.
      </p>

      <h2>6. WhatsApp Business Solution</h2>
      <p>
        PerfChat is a technology provider that connects to the WhatsApp Business Platform. You are
        the business customer: you are the one who agrees to Meta&apos;s and WhatsApp&apos;s terms,
        and those terms apply to your use of the WhatsApp Business Platform through PerfChat. In
        particular you must comply with the{' '}
        <a href="https://www.whatsapp.com/legal/business-solution-terms" target="_blank" rel="noopener noreferrer">WhatsApp Business Solution Terms</a>, the{' '}
        <a href="https://business.whatsapp.com/policy/commerce-policy" target="_blank" rel="noopener noreferrer">WhatsApp Commerce Policy</a> and the{' '}
        <a href="https://business.whatsapp.com/policy/messaging-policy" target="_blank" rel="noopener noreferrer">WhatsApp Business Messaging Policy</a>,
        including obtaining opt-in before you send business-initiated messages and honouring
        opt-out requests. If Meta or WhatsApp restricts or suspends your WhatsApp Business Account
        or phone number, that decision is theirs and not ours.
      </p>

      <h2>7. Your content and contacts</h2>
      <p>
        You retain ownership of your content and contact data. You grant us a limited license to
        process it solely to provide the Service. You are solely responsible for obtaining consent
        to message your contacts and for the content you send.
      </p>

      <h2>8. Service availability</h2>
      <p>
        We aim for high availability but do not guarantee uninterrupted service. The Service depends
        on third parties (including Meta/WhatsApp and payment and hosting providers) whose outages or
        policy changes may affect functionality.
      </p>

      <h2>9. Disclaimers &amp; limitation of liability</h2>
      <p>
        The Service is provided &quot;as is&quot; without warranties of any kind. To the maximum
        extent permitted by law, PerfChat shall not be liable for indirect, incidental, or
        consequential damages, and our total liability shall not exceed the amount you paid to us in
        the three months preceding the claim.
      </p>

      <h2>10. Termination</h2>
      <p>
        You may stop using the Service at any time. We may suspend or terminate access for breach of
        these Terms or for legal/safety reasons. On termination, your right to use the Service ends;
        certain provisions survive termination.
      </p>

      <h2>11. Governing law</h2>
      <p>
        These Terms are governed by the laws of India, and any disputes are subject to the exclusive
        jurisdiction of the courts at Kanpur, Uttar Pradesh, India.
      </p>

      <h2>12. Intellectual property</h2>
      <p>
        PerfChat, its software, design and documentation belong to us. We give you a limited, non-exclusive,
        non-transferable right to use the Service while your account is active. WhatsApp and Meta names and logos belong to
        Meta Platforms, Inc.
      </p>

      <h2>13. Indemnity</h2>
      <p>
        You will cover our reasonable losses and legal costs arising from a third-party claim that your content, your messages,
        or your lack of consent to message a contact broke the law or someone&apos;s rights, or from your breach of these Terms.
      </p>

      <h2>14. Data protection</h2>
      <p>
        Our <a href="/privacy">Privacy Policy</a> explains how we handle personal data. For your contacts&apos; data, our{' '}
        <a href="/data-processing-agreement">Data Processing Agreement</a> applies.
      </p>

      <h2>15. Changes to these Terms</h2>
      <p>
        We may update these Terms. For material changes we will notify you in the app or by email before they apply. If you keep
        using the Service after the change date, the new Terms apply; if you disagree, you can cancel before then.
      </p>

      <h2>16. General</h2>
      <p>
        If a part of these Terms is found invalid, the rest stays in force. These Terms, the Privacy Policy, the
        Acceptable Use Policy, the Refund &amp; Cancellation Policy and the Data Processing Agreement are the whole agreement
        between you and us. We are not liable for delay caused by events outside our reasonable control, including outages at
        Meta, WhatsApp, payment or hosting providers.
      </p>

      <h2>17. Contact</h2>
      <p>
        Questions about these Terms? Email{' '}
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>.
      </p>
    </LegalShell>
  )
}
