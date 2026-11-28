import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { LEGAL } from '@/lib/brand'

export const metadata = {
  title: 'Disclaimer | PerfChat',
  description:
    'Important notices about using PerfChat: no guarantee of results, WhatsApp and Meta trademarks, your responsibility for consent and message content, and third-party charges.',
  alternates: { canonical: 'https://app.performancemktg.net/disclaimer' },
  robots: { index: true, follow: true },
}

export default function DisclaimerPage() {
  return (
    <LegalShell title="Disclaimer" subtitle="Last updated: November 2026">
      <p>
        This Disclaimer applies to the PerfChat website and software, operated by <strong>{LEGAL.entityName}</strong>,{' '}
        {LEGAL.addressOneLine}. It should be read together with our <Link href="/terms">Terms of Service</Link> and{' '}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>1. Not affiliated with Meta or WhatsApp</h2>
      <p>
        PerfChat is an independent product built on the WhatsApp Business Platform. It is not affiliated with,
        endorsed by, or sponsored by Meta Platforms, Inc. or WhatsApp. WhatsApp, Facebook, Instagram and Meta are
        trademarks of Meta Platforms, Inc. All other names are trademarks of their respective owners.
      </p>

      <h2>2. No guarantee of results</h2>
      <p>
        PerfChat is a tool. We do not guarantee any level of sales, leads, replies, delivery, open or click rates, or
        any other business result. Results depend on your audience, offer, message quality and how you use the
        software. Examples on our site are illustrations, not promises.
      </p>

      <h2>3. Your responsibility for consent and content</h2>
      <p>
        You are responsible for the contacts you add and the messages you send. Send WhatsApp messages only to people
        who have agreed to receive them, follow the WhatsApp Business Messaging Policy and Commerce Policy, and respect
        opt-out requests. WhatsApp may limit or restrict a number that sends unwanted or low-quality messages. We do
        not control these decisions.
      </p>

      <h2>4. Third-party services and charges</h2>
      <p>
        PerfChat relies on third-party services, including the WhatsApp Business Platform, payment providers and AI
        providers. Their availability, pricing and policies can change without notice. WhatsApp charges for some
        message types under its own pricing, separate from PerfChat plans. We are not responsible for outages or
        changes made by third parties.
      </p>

      <h2>5. AI-generated replies</h2>
      <p>
        When you enable an AI agent, it generates replies using the information you provide. AI replies can be
        inaccurate. Review your AI agent settings and monitor conversations. A person can take over any chat.
      </p>

      <h2>6. No professional advice</h2>
      <p>
        Content on this site, including blog posts and free tools, is general information. It is not legal, financial,
        medical or other professional advice. PerfChat does not provide medical services; if you use it in healthcare,
        you are responsible for handling patient information lawfully.
      </p>

      <h2>7. Accuracy and external links</h2>
      <p>
        We try to keep information accurate and current, but we do not warrant that it is complete or error-free.
        Links to other websites are provided for convenience; we are not responsible for their content.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        To the extent permitted by law, {LEGAL.entityName} is not liable for indirect or consequential losses arising
        from the use of PerfChat or this website. Our <Link href="/terms">Terms of Service</Link> set out the full
        terms.
      </p>

      <h2>9. Contact</h2>
      <p>
        Questions about this Disclaimer? Email <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>{' '}
        or visit our <Link href="/contact">Contact page</Link>.
      </p>
    </LegalShell>
  )
}
