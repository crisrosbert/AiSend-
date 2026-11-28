import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'

export const metadata = {
  title: 'PerfChat FAQ | WhatsApp CRM Questions Answered',
  description: 'Answers about PerfChat: WhatsApp Business Platform, consent, costs, data ownership and deletion.',
  alternates: { canonical: 'https://app.performancemktg.net/faq' },
  robots: { index: true, follow: true },
}

const FAQ: { q: string; a: string }[] = [
  { q: 'What is PerfChat?', a: 'PerfChat is a WhatsApp CRM with a shared team inbox, template broadcasts to opted-in contacts, a lead pipeline, automations and an AI agent.' },
  { q: 'Is PerfChat affiliated with WhatsApp or Meta?', a: 'No. PerfChat is built by WE3 MEDIA on the WhatsApp Business Platform. It is not affiliated with, endorsed by, or sponsored by Meta or WhatsApp.' },
  { q: 'Do I need a WhatsApp Business account?', a: 'You connect your own WhatsApp Business number to PerfChat. The connection uses Meta\'s WhatsApp Business Platform sign-up flow.' },
  { q: 'Can I message anyone from a list?', a: 'No. Business-initiated messages go only to contacts who opted in, using templates approved by WhatsApp, in line with WhatsApp Business Platform policies.' },
  { q: 'What does WhatsApp charge for messages?', a: 'WhatsApp charges for some message types under its own pricing, which depends on the message category and country. These charges are separate from PerfChat, and Meta\'s pricing page has current rates.' },
  { q: 'Who owns my data?', a: 'You do. Your WhatsApp number, contacts and conversations remain yours. See our Privacy Policy for how we process them.' },
  { q: 'How do I delete my data?', a: 'Use the data deletion page, or email admin@performancemktg.net. We process requests as described in the Privacy Policy.' },
  { q: 'How can I contact you?', a: 'Email admin@performancemktg.net, call or message +91 87078 79485 on WhatsApp, or use the Contact page.' },
]

export default function FaqPage() {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  return (
    <LegalShell title="Frequently asked questions" subtitle="Straight answers about PerfChat.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      {FAQ.map((f) => (
        <div key={f.q}>
          <h2>{f.q}</h2>
          <p>{f.a}</p>
        </div>
      ))}
      <p style={{ marginTop: 28 }}>
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms</Link> ·{' '}
        <Link href="/data-deletion">Data deletion</Link> · <Link href="/contact">Contact us</Link>
      </p>
    </LegalShell>
  )
}
