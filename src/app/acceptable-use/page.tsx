import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { LEGAL } from '@/lib/brand'

export const metadata = {
  title: 'Acceptable Use Policy | PerfChat',
  description:
    'What you may and may not do with PerfChat: consent and opt-in rules for WhatsApp messaging, prohibited content and conduct, how to report abuse, and how we enforce the rules.',
  alternates: { canonical: 'https://app.performancemktg.net/acceptable-use' },
  robots: { index: true, follow: true },
}

/** Expands Terms section 5. Not legal advice. */
export default function AcceptableUsePage() {
  return (
    <LegalShell title="Acceptable Use Policy" subtitle="Last updated: December 2026">
      <p>
        This policy sets the rules for using PerfChat, operated by <strong>{LEGAL.entityName}</strong>. It is part of
        our <Link href="/terms">Terms &amp; Conditions</Link>. WhatsApp messages only work well, and only stay
        allowed, when people want them. These rules protect your recipients, your WhatsApp number and our platform.
      </p>

      <h2>1. Consent comes first</h2>
      <ul>
        <li>Message a person on WhatsApp only if they have given you clear permission (opt-in) to receive that kind of message from your business.</li>
        <li>Keep a record of how and when each person opted in. We may ask you to show it.</li>
        <li>Do not use bought, rented, scraped or shared contact lists.</li>
        <li>Make it easy to stop. When someone asks to stop (for example by replying STOP), do not message them again. PerfChat records these opt-outs and skips those contacts in broadcasts, but you remain responsible for honouring them everywhere else you contact people.</li>
      </ul>

      <h2>2. WhatsApp and Meta rules apply</h2>
      <p>
        You must follow the{' '}
        <a href="https://www.whatsapp.com/legal/business-solution-terms" target="_blank" rel="noopener noreferrer">WhatsApp Business Solution Terms</a>,
        the{' '}
        <a href="https://business.whatsapp.com/policy/messaging-policy" target="_blank" rel="noopener noreferrer">WhatsApp Business Messaging Policy</a>{' '}
        and the{' '}
        <a href="https://business.whatsapp.com/policy/commerce-policy" target="_blank" rel="noopener noreferrer">WhatsApp Commerce Policy</a>,
        including the limits on what businesses and products may be promoted. Meta&apos;s decisions about your account, number or templates are theirs.
      </p>

      <h2>3. You may not use PerfChat to</h2>
      <ul>
        <li>Send spam, bulk unsolicited messages, or messages that hide who is sending them.</li>
        <li>Send content that is illegal, fraudulent, deceptive, threatening, harassing, hateful, sexually exploitative, or that infringes someone&apos;s rights.</li>
        <li>Phish, collect passwords, card numbers or one-time codes, or impersonate another person or business.</li>
        <li>Promote goods or services that WhatsApp prohibits, such as illegal drugs, weapons, gambling without the required licence, or other restricted items.</li>
        <li>Spread malware, or try to break, overload, probe or reverse-engineer the Service, or get around limits, security or opt-out tools.</li>
        <li>Share your login with people outside your business, or resell the Service without our written agreement.</li>
        <li>Collect or use customer data for any purpose other than serving that customer, and never sell WhatsApp data.</li>
      </ul>

      <h2>4. AI features</h2>
      <p>
        If you switch on AI replies, you are responsible for what the AI sends in your name. Check the instructions you
        give it, do not use it to mislead people about who they are talking to when the law requires disclosure, and
        offer a way to reach a human.
      </p>

      <h2>5. Reporting abuse</h2>
      <p>
        If you received an unwanted message that was sent through PerfChat, or you see misuse of the Service, email{' '}
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a> with the number that messaged you, the
        date and a screenshot if you can. We review reports and reply within 3 working days.
      </p>

      <h2>6. What happens if rules are broken</h2>
      <ul>
        <li>We may pause a campaign, limit features, suspend or end the account, with or without notice where the harm is serious.</li>
        <li>We may share information with Meta, courts, or law enforcement when required or to prevent harm.</li>
        <li>Fees already paid are not refunded for an account closed for breaking these rules.</li>
        <li>Meta may separately restrict your WhatsApp number. That is outside our control.</li>
      </ul>

      <h2>7. Changes and contact</h2>
      <p>
        We may update this policy; the date above shows the latest version. Questions:{' '}
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>.
      </p>
    </LegalShell>
  )
}
