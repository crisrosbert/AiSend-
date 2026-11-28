import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import '../../(marketing)/landing.css'

export const metadata: Metadata = {
  title: 'WhatsApp Broadcast Tool — Official Cloud API',
  description:
    'Send approved WhatsApp template broadcasts to contacts who opted in, through the official Meta Cloud API. Delivery tracking, opt-out handling and template approval built in.',
  robots: { index: true, follow: true },
  alternates: { canonical: 'https://app.performancemktg.net/tools/whatsapp-bulk-sender' },
}

const COMPARE: Array<{ label: string; official: string | boolean; unofficial: string | boolean }> = [
  { label: 'Built on Meta’s official Cloud API', official: true, unofficial: false },
  { label: 'Risk of number restrictions', official: 'Lower if you follow policy', unofficial: 'Higher' },
  { label: 'Delivery / read receipts per recipient', official: true, unofficial: false },
  { label: 'Message templates reviewed by Meta', official: true, unofficial: false },
  { label: 'STOP / START keyword handling', official: true, unofficial: false },
  { label: 'Message charges', official: 'Meta’s rates + platform charges', unofficial: 'Varies' },
  { label: 'Keeps working if WhatsApp changes their app', official: true, unofficial: false },
]

const STEPS = [
  { n: '1', t: 'Connect your number', d: 'A guided flow links your WhatsApp number to Meta’s official API — no code, no developer.' },
  { n: '2', t: 'Pick a template & audience', d: 'Write or choose an approved message template, then pick contacts who opted in, by tag, list, or upload.' },
  { n: '3', t: 'Send & track', d: 'Watch sent, delivered, and read counts update. Contacts who reply STOP are marked opted out.' },
]

const WHO_FOR = [
  { t: 'E-commerce & D2C', d: 'Order confirmations, shipping updates and offers for customers who opted in to hear from you.' },
  { t: 'Real estate & property', d: 'New-listing alerts to buyers who’ve enquired and asked for updates, segmented by budget or locality.' },
  { t: 'Coaching, courses & education', d: 'Batch reminders, assignment nudges, and enrolment updates to students and leads who agreed to receive them.' },
  { t: 'Clinics & healthcare', d: 'Appointment reminders and service updates the patient asked for, using the correct template category.' },
  { t: 'Agencies managing multiple clients', d: 'Run separate broadcasts per client number from one dashboard instead of juggling logins.' },
  { t: 'Events & webinars', d: 'Registration confirmations, day-before reminders, and post-event follow-ups to people who signed up.' },
]

const FAQS = [
  {
    q: 'Why do some WhatsApp sender tools get numbers banned?',
    a: 'Many cheap sender tools work by automating the WhatsApp Web browser session, which WhatsApp does not allow. The official Cloud API (what PerfChat uses) is a sanctioned integration. Even so, WhatsApp can restrict any number that gets many blocks or reports, so only message people who opted in.',
  },
  {
    q: 'Is this the same WhatsApp Business Platform other businesses use?',
    a: 'Yes. It is Meta’s Cloud API, and PerfChat is a dashboard on top of it: templates, contact lists, scheduling and delivery tracking, without writing any code.',
  },
  {
    q: 'How much does sending a broadcast cost?',
    a: 'WhatsApp charges per message at Meta’s rates, which depend on the message category and the recipient’s country. PerfChat charges apply on top of Meta’s rates and are deducted from your wallet. PerfChat plan fees are separate. See the Pricing page for details. Replies inside an open 24-hour customer service window are free.',
  },
  {
    q: 'Do I need a developer to set this up?',
    a: 'No. Connect your WhatsApp number through a guided flow, pick or write a message template, add contacts who opted in, and send. It is a dashboard, not an API you integrate yourself.',
  },
  {
    q: 'What happens to contacts who reply STOP?',
    a: 'They are marked opted out so they can be excluded from future broadcasts. You remain responsible for keeping proof of opt-in for your contacts.',
  },
  {
    q: 'How many people can I message in one broadcast?',
    a: 'The limit is Meta’s own messaging limit for your number, which depends on your account’s verification and message quality and can grow over time. You can see your current limit in your Meta Business settings.',
  },
  {
    q: 'What is a message template, and why can’t I just send free text?',
    a: 'Outside a 24-hour conversation window, WhatsApp only allows pre-approved template messages. You write the template once, submit it to Meta for review (review times vary), and reuse it for your broadcasts.',
  },
  {
    q: 'Can I schedule a broadcast for later, or send it right now?',
    a: 'Both: send immediately or schedule for a specific date and time.',
  },
]

export default function WhatsAppBroadcastToolPage() {
  return (
    <>
      <div className="lp" style={{ fontFamily: "'Inter', sans-serif" }}>
        <SiteHeader />

        <section className="relative pt-16 pb-16 overflow-hidden gradient-hero-bg">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
            <span className="inline-block px-3.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-[#14523A] mb-5">
              Official Meta Cloud API
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              WhatsApp broadcasts to your opted-in contacts
            </h1>
            <p className="mt-5 text-base sm:text-lg text-gray-600 leading-relaxed">
              Send approved template messages to people who agreed to hear from you. PerfChat runs on
              Meta&apos;s official Cloud API, not on browser automation.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center bg-[#1B6B4A] hover:bg-[#14523A] text-[#fff] font-bold text-base px-8 py-4 rounded-xl shadow-lg transition-all duration-200 transform hover:-translate-y-0.5"
              >
                Start free <span className="ml-2">→</span>
              </Link>
              <a href="#compare" className="inline-flex items-center text-[#14523A] font-semibold text-base">
                See how it compares ↓
              </a>
            </div>
          </div>
        </section>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 sm:p-10">
            <h2 className="text-2xl font-bold">Why unofficial sender tools put numbers at risk</h2>
            <p className="mt-4 text-base text-gray-600 leading-relaxed max-w-3xl">
              Many cheap &ldquo;WhatsApp sender&rdquo; tools work by remote-controlling a browser logged into WhatsApp
              Web, which WhatsApp does not allow and can act against. PerfChat never touches WhatsApp Web. Every message
              goes through Meta&apos;s official Cloud API. Using the official API does not make a number immune: WhatsApp
              can still limit numbers that send unwanted messages or get many blocks and reports.
            </p>
          </section>

          <section id="compare" className="mt-16 scroll-mt-24">
            <h2 className="text-3xl font-extrabold tracking-tight text-center mb-10">
              Official API vs. a typical browser-automation tool
            </h2>
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="grid grid-cols-[1fr_110px_130px] sm:grid-cols-[1fr_140px_160px] bg-gray-50 border-b border-gray-100 px-4 sm:px-6 py-3 text-[11px] sm:text-xs font-bold uppercase tracking-wide text-gray-500">
                <span />
                <span className="text-center text-[#14523A]">PerfChat</span>
                <span className="text-center">Typical tool</span>
              </div>
              {COMPARE.map((row, i) => (
                <div
                  key={row.label}
                  className={`grid grid-cols-[1fr_110px_130px] sm:grid-cols-[1fr_140px_160px] items-center px-4 sm:px-6 py-3.5 text-xs sm:text-sm ${i === 0 ? '' : 'border-t border-gray-100'}`}
                >
                  <span className="text-gray-800">{row.label}</span>
                  <span className={`text-center font-bold ${row.official === true ? 'text-[#14523A]' : 'text-gray-800'}`}>
                    {row.official === true ? '✓' : row.official === false ? '—' : row.official}
                  </span>
                  <span className={`text-center ${row.unofficial === false ? 'text-gray-300' : 'text-red-600'}`}>
                    {row.unofficial === true ? '✓' : row.unofficial === false ? '—' : row.unofficial}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-16">
            <h2 className="text-3xl font-extrabold tracking-tight text-center mb-10">Live in three steps</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {STEPS.map((s) => (
                <div key={s.n} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-7">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#14523A] font-extrabold text-sm flex items-center justify-center mb-4">
                    {s.n}
                  </div>
                  <h3 className="text-base font-bold">{s.t}</h3>
                  <p className="mt-2 text-sm text-gray-600 leading-relaxed">{s.d}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-16">
            <h2 className="text-3xl font-extrabold tracking-tight text-center mb-10">Who uses broadcasts</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {WHO_FOR.map((v) => (
                <div key={v.t} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                  <h3 className="text-base font-bold">{v.t}</h3>
                  <p className="mt-2 text-sm text-gray-600 leading-relaxed">{v.d}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-16 bg-[#1B6B4A] rounded-3xl px-8 py-12 sm:px-14 sm:py-14 text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#fff]">Your customers are already on WhatsApp</h2>
            <p className="mt-3 text-sm sm:text-base text-emerald-100">
              Start on the Free plan: 100 contacts and 2 broadcasts a month.
            </p>
            <Link
              href="/signup"
              className="mt-7 inline-flex items-center justify-center bg-[#fff] hover:bg-emerald-50 text-[#1B6B4A] font-bold text-base px-8 py-3.5 rounded-xl shadow-lg transition-colors"
            >
              Start free <span className="ml-2">→</span>
            </Link>
          </section>

          <section className="mt-16 bg-white rounded-2xl border border-gray-100 shadow-sm p-8 sm:p-10">
            <h2 className="text-2xl font-bold">Opt-in policy: message only people who agreed</h2>
            <p className="mt-4 text-base text-gray-600 leading-relaxed max-w-3xl">
              WhatsApp requires businesses to get permission (opt-in) before sending them business-initiated messages,
              and to stop when someone opts out. You are responsible for collecting and keeping proof of opt-in for
              every contact you message with PerfChat. Read the{' '}
              <a
                href="https://business.whatsapp.com/policy/messaging-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#14523A] font-semibold underline"
              >
                WhatsApp Business Messaging Policy
              </a>{' '}
              before you send.
            </p>
          </section>

          <section className="mt-16 max-w-3xl mx-auto">
            <h2 className="text-3xl font-extrabold tracking-tight text-center mb-10">Common questions</h2>
            <div className="divide-y divide-gray-200 border-y border-gray-200">
              {FAQS.map((f) => (
                <details key={f.q} className="group py-5">
                  <summary className="flex justify-between items-center font-semibold text-base sm:text-lg list-none cursor-pointer focus:outline-none">
                    <span>{f.q}</span>
                    <span className="transition group-open:rotate-180 text-gray-500">
                      <svg fill="none" height="20" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="20"><path d="M6 9l6 6 6-6" /></svg>
                    </span>
                  </summary>
                  <p className="text-gray-600 mt-3 text-sm sm:text-base leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </main>
      </div>
      <SiteFooter />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQS.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
          }),
        }}
      />
    </>
  )
}
