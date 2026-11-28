import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { FEATURES as PRODUCT_FEATURES, INDUSTRIES } from '@/content/product-pages'

export const metadata = {
  title: 'PerfChat Features | WhatsApp CRM, Broadcasts and AI Agent',
  description:
    'Shared team inbox, template broadcasts to opted-in contacts, lead pipeline, automations and an AI agent, built on the WhatsApp Business Platform.',
  alternates: { canonical: 'https://app.performancemktg.net/features' },
  robots: { index: true, follow: true },
}

const FEATURES: { t: string; d: string }[] = [
  { t: 'Shared team inbox', d: 'Every WhatsApp conversation in one place. Assign chats to teammates, add internal notes and see the full history.' },
  { t: 'Template broadcasts', d: 'Send approved WhatsApp template messages to contacts who opted in, schedule them, and review delivery and replies.' },
  { t: 'Contacts and pipeline', d: 'Keep contacts, tags and lead stages together, so your team always knows who needs a reply or a follow-up.' },
  { t: 'Automations', d: 'Set up welcome messages, follow-ups and routing rules, with a person able to take over any chat.' },
  { t: 'AI agent', d: 'Answer common questions instantly using your own business information, and hand over to your team when needed.' },
  { t: 'Bookings and orders', d: 'Collect appointment requests and orders in chat and keep track of them in the dashboard.' },
  { t: 'Website chat widget', d: 'Add a WhatsApp chat button or widget to your website and capture leads from your visitors.' },
  { t: 'Leads from ads and forms', d: 'Bring leads from Click-to-WhatsApp ads and website forms into the same inbox.' },
  { t: 'Analytics', d: 'See conversations, campaign results and lead stages, so you know what is working.' },
  { t: 'Integrations', d: 'Connect your WhatsApp Business account and other tools you use from the Integrations page.' },
]

export default function FeaturesPage() {
  return (
    <LegalShell
      title="PerfChat features"
      subtitle="A WhatsApp CRM built on the WhatsApp Business Platform. Features may vary by plan and account."
    >
      <p>
        PerfChat brings your WhatsApp conversations, campaigns and leads into one workspace. Here is what you can do
        with it.
      </p>
      {FEATURES.map((f) => (
        <div key={f.t}>
          <h2>{f.t}</h2>
          <p>{f.d}</p>
        </div>
      ))}

      <h2>Explore each feature</h2>
      <ul>
        {PRODUCT_FEATURES.map((f) => (
          <li key={f.slug}>
            <Link href={`/features/${f.slug}`}>{f.nav}</Link>
          </li>
        ))}
      </ul>

      <h2>Who uses it</h2>
      <ul>
        {INDUSTRIES.map((i) => (
          <li key={i.slug}>
            <Link href={`/industries/${i.slug}`}>{i.nav}</Link>
          </li>
        ))}
      </ul>
      <p>
        See <Link href="/pricing">pricing</Link> or try the <Link href="/tools">free tools</Link>.
      </p>

      <h2>Consent and platform rules</h2>
      <p>
        Broadcasts go only to contacts who opted in, using templates that follow WhatsApp Business Platform
        policies. WhatsApp may charge for some message types under its own pricing, separate from PerfChat.
      </p>

      <p style={{ marginTop: 28 }}>
        <Link href="/signup">Create a free account</Link> · <Link href="/whatsapp-business-api">WhatsApp Business API</Link> ·{' '}
        <Link href="/faq">FAQ</Link> · <Link href="/contact">Contact us</Link>
      </p>
    </LegalShell>
  )
}
