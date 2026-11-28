import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { LEGAL } from '@/lib/brand'

export const metadata = {
  title: 'About PerfChat | WE3 MEDIA',
  description:
    'PerfChat is a WhatsApp CRM and marketing platform by WE3 MEDIA (brand: PerformanceMktg), based in Kanpur, India.',
  alternates: { canonical: 'https://app.performancemktg.net/about' },
  robots: { index: true, follow: true },
}

export default function AboutPage() {
  return (
    <LegalShell title="About PerfChat" subtitle="A WhatsApp CRM and marketing platform, built in Kanpur, India.">
      <p>
        PerfChat helps businesses talk to their customers on WhatsApp. It brings your conversations, broadcasts,
        leads and follow-ups into one workspace, so your team can reply faster and nothing gets lost.
      </p>

      <h2>What we build</h2>
      <p>
        PerfChat runs on the WhatsApp Business Platform. You connect your own WhatsApp Business number, and your
        team manages chats from a shared inbox, sends approved template messages to contacts who opted in, tracks
        leads through a pipeline, and uses an AI agent for first replies. See the full list on the{' '}
        <Link href="/features">Features</Link> page.
      </p>

      <h2>Who is behind PerfChat</h2>
      <p>
        PerfChat is a product of <strong>{LEGAL.entityName}</strong>, based in Kanpur, Uttar Pradesh, India. We also
        run <a href={LEGAL.agencySite}>PerformanceMktg</a>, a performance marketing agency that uses PerfChat with its
        own clients. Building the software ourselves means we fix problems we meet in real campaigns.
      </p>

      <h2>Business details</h2>
      <ul>
        <li><strong>Legal name:</strong> {LEGAL.entityName}</li>
        <li><strong>Brands:</strong> {LEGAL.brandNames}</li>
        <li><strong>Address:</strong> {LEGAL.addressOneLine}</li>
        <li><strong>Udyam Registration No.:</strong> {LEGAL.udyam}</li>
        <li><strong>GSTIN:</strong> {LEGAL.gstin}</li>
        <li><strong>Phone / WhatsApp:</strong> <a href="https://wa.me/918707879485">+91 87078 79485</a></li>
        <li><strong>Email:</strong> <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a></li>
        <li><strong>Website:</strong> <a href={LEGAL.agencySite}>{LEGAL.agencySite.replace('https://', '')}</a></li>
      </ul>

      <h2>How we handle your data and consent</h2>
      <p>
        You own your WhatsApp number, contacts and conversations. PerfChat is meant for messaging people who agreed
        to hear from you. Read our <Link href="/privacy">Privacy Policy</Link>, <Link href="/terms">Terms of Service</Link>{' '}
        and <Link href="/data-deletion">data deletion</Link> instructions for details.
      </p>

      <h2>Independence from Meta and WhatsApp</h2>
      <p>
        PerfChat is not affiliated with, endorsed by, or sponsored by Meta or WhatsApp. WhatsApp and Meta are
        trademarks of Meta Platforms, Inc.
      </p>

      <h2>Contact</h2>
      <p>
        Questions? Visit our <Link href="/contact">Contact page</Link> or message us on{' '}
        <a href="https://wa.me/918707879485">WhatsApp</a>.
      </p>
    </LegalShell>
  )
}
