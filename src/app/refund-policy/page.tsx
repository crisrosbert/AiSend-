import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { LEGAL } from '@/lib/brand'
import { isWalletMode } from '@/lib/billing/mode'

export const metadata = {
  title: 'Refund & Cancellation Policy | PerfChat',
  description:
    'How cancellation and refunds work for PerfChat subscriptions: what is refundable, how to request a refund, how long it takes, and how WhatsApp message charges are handled.',
  alternates: { canonical: 'https://app.performancemktg.net/refund-policy' },
  robots: { index: true, follow: true },
}

/** Standalone version of Terms section 4. Keep both in step. Not legal advice. */
export default function RefundPolicyPage() {
  const wallet = isWalletMode()
  return (
    <LegalShell title="Refund & Cancellation Policy" subtitle="Last updated: December 2026">
      <p>
        This policy applies to paid plans of PerfChat, operated by <strong>{LEGAL.entityName}</strong>,{' '}
        {LEGAL.addressOneLine}. It forms part of our <Link href="/terms">Terms &amp; Conditions</Link>.
      </p>

      <h2>1. Free plan</h2>
      <p>You can use the Free plan without paying and without adding a card. Nothing is charged until you choose a paid plan.</p>

      <h2>2. Cancelling a subscription</h2>
      <ul>
        <li>You can cancel at any time from your account or by emailing us.</li>
        <li>Cancellation takes effect at the end of the billing period you have already paid for. You keep access until then, and you are not charged again.</li>
        <li>We do not refund the unused part of a period that has already started, except as set out below.</li>
      </ul>

      <h2>3. When we do refund</h2>
      <ul>
        <li><strong>Charged in error:</strong> a duplicate charge, a wrong amount, or a charge after you cancelled in time. Tell us within 7 days of the charge and, once checked, we refund it in full.</li>
        <li><strong>Service problem on our side:</strong> if the Service was unusable because of a fault that we caused and could not fix, we may refund or credit part or all of the affected period. We decide this case by case, in good faith.</li>
        <li><strong>Where the law requires it.</strong></li>
      </ul>

      <h2>4. What is not refundable</h2>
      <ul>
        <li>Subscription fees for a billing period that has already started, when you simply no longer need the plan.</li>
        <li>Charges made by Meta for WhatsApp messages. {wallet ? 'These are included in your message credits; prepaid credits are not refundable once bought, but unused credits stay in your wallet while your account is active.' : 'Meta bills these directly to your WhatsApp Business account, so we cannot refund them. Raise such questions with Meta.'}</li>
        <li>Loss caused by Meta or WhatsApp limiting, pausing or banning your number or templates, or by messages being undelivered (for example when the person is not on WhatsApp or has not opted in).</li>
        <li>Taxes already paid to the tax authority, where the law does not allow us to return them.</li>
      </ul>

      <h2>5. How to ask for a refund</h2>
      <p>
        Email <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a> from your account email.
        Send the date and amount of the payment, the payment reference (from your receipt), and the reason.
        We reply within 3 working days.
      </p>

      <h2>6. How and when the money returns</h2>
      <p>
        Approved refunds go back to the original payment method through our payment partner (Razorpay). Your bank
        or card issuer usually takes 5 to 10 working days to show it. We cannot speed up the bank&apos;s part.
      </p>

      <h2>7. Changes to this policy</h2>
      <p>If we change this policy, the new version applies to payments made after the &quot;Last updated&quot; date above.</p>

      <h2>8. Contact</h2>
      <p>
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>, or write to {LEGAL.entityName},{' '}
        {LEGAL.addressOneLine}.
      </p>
    </LegalShell>
  )
}
