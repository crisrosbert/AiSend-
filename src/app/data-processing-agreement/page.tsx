import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { LEGAL } from '@/lib/brand'

export const metadata = {
  title: 'Data Processing Agreement | PerfChat',
  description:
    'How PerfChat processes personal data for business customers: roles, instructions, security, sub-processors, international transfers, breach notice, and deletion or return of data.',
  alternates: { canonical: 'https://app.performancemktg.net/data-processing-agreement' },
  robots: { index: true, follow: true },
}

/**
 * Plain-language DPA for customers who are data controllers of the contacts
 * they upload. Sub-processor list must match the Privacy Policy (section 4).
 * Not legal advice; have a lawyer review before relying on it.
 */
export default function DpaPage() {
  return (
    <LegalShell title="Data Processing Agreement" subtitle="Last updated: December 2026">
      <p>
        This agreement applies when you (&quot;Customer&quot;) use PerfChat, operated by{' '}
        <strong>{LEGAL.entityName}</strong>, {LEGAL.addressOneLine} (&quot;PerfChat&quot;), and PerfChat processes
        personal data of your contacts and customers for you. It forms part of our{' '}
        <Link href="/terms">Terms &amp; Conditions</Link>, and applies together with our{' '}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>1. Roles</h2>
      <p>
        You are the controller (in Indian law, the data fiduciary) of the personal data of the people you message: you
        decide why and how it is used. PerfChat is the processor (data processor) and handles that data only on your behalf.
        For our own account, billing and security data about you, PerfChat is the controller; the Privacy Policy covers that.
      </p>

      <h2>2. What we process and why</h2>
      <ul>
        <li><strong>Data:</strong> contact names, phone numbers and fields you add, conversations, message content and delivery status, campaign data, and any files you send.</li>
        <li><strong>Purpose:</strong> to provide the Service: storing contacts, sending and receiving WhatsApp messages, running campaigns and automations, and, if you switch it on, generating AI replies.</li>
        <li><strong>Duration:</strong> while your account is active, and until deletion as set out in section 7.</li>
      </ul>

      <h2>3. Your instructions</h2>
      <p>
        We process the data only as you instruct through the Service, these Terms and this agreement, unless the law requires
        otherwise. You are responsible for having a lawful basis and the consent needed to message your contacts, and for giving
        them any notices the law requires.
      </p>

      <h2>4. Confidentiality and security</h2>
      <ul>
        <li>People who can access the data are bound by confidentiality.</li>
        <li>We use access controls, encryption of sensitive credentials such as WhatsApp access tokens, separation of customer data between accounts, and monitoring and backups of our systems.</li>
        <li>No system is completely secure. We do not promise otherwise.</li>
      </ul>

      <h2>5. Sub-processors</h2>
      <p>You agree that we may use the following sub-processors. We stay responsible for them.</p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, margin: '8px 0' }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #d5ded9' }}>Provider</th>
            <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #d5ded9' }}>Purpose</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['Meta Platforms (WhatsApp Business Platform)', 'Delivering and receiving WhatsApp messages'],
            ['Supabase', 'Database and sign-in'],
            ['Our hosting provider', 'Running the application'],
            ['OpenAI, Google (Gemini)', 'AI replies, only when you enable AI features'],
            ['Google (Sheets)', 'Only if you enable the Google Sheets integration'],
            ['Razorpay', 'Subscription payments (your payment details, not your contacts)'],
          ].map(([a, b]) => (
            <tr key={a}>
              <td style={{ padding: 8, borderBottom: '1px solid #eef2ef' }}>{a}</td>
              <td style={{ padding: 8, borderBottom: '1px solid #eef2ef' }}>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        If we add or replace a sub-processor that handles your contacts&apos; data, we update this page and the Privacy Policy.
        If you object on reasonable data-protection grounds, email us and we will work with you; if we cannot agree, you may
        stop using the Service.
      </p>

      <h2>6. International transfers</h2>
      <p>
        Some sub-processors store or process data outside India. We transfer data only to the providers above, only to deliver
        the Service, and we rely on their contractual and security commitments. Where the law of your contacts&apos; country needs
        extra transfer terms, tell us and we will agree them in writing.
      </p>

      <h2>7. Return and deletion</h2>
      <ul>
        <li>While your account is active you can export your contacts and delete data in the app.</li>
        <li>When you delete your account or ask in writing, we delete your account data within 30 days. Backups and records we must keep by law (for example tax records) may remain for the period the law requires, and are not used for anything else.</li>
        <li>You can also use the <Link href="/data-deletion">data deletion page</Link>.</li>
      </ul>

      <h2>8. Helping you meet your duties</h2>
      <p>
        We help with requests from your contacts (access, correction, deletion, opt-out) as far as the Service allows. Email us
        and we will reply within a reasonable time. Opt-out replies such as STOP are recorded automatically and those contacts are skipped in broadcasts.
      </p>

      <h2>9. Personal data breach</h2>
      <p>
        If we learn of a breach affecting your contacts&apos; personal data, we tell you without undue delay, with what we know:
        what happened, what data is involved, and the steps taken. You decide whether and how to notify your contacts or authorities.
      </p>

      <h2>10. Audits and information</h2>
      <p>
        On reasonable written request, we provide information about how we protect the data. We do not currently hold an
        independent security certification, so we do not claim one.
      </p>

      <h2>11. Liability and order of documents</h2>
      <p>
        The limits in our Terms apply to this agreement. If this agreement and the Terms conflict about the processing of your
        contacts&apos; personal data, this agreement applies.
      </p>

      <h2>12. Contact</h2>
      <p>
        <a href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>, {LEGAL.entityName}, {LEGAL.addressOneLine}.
      </p>
    </LegalShell>
  )
}
