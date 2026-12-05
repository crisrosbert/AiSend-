import Link from 'next/link'
import LegalShell from '../(marketing)/legal-shell'
import { PLANS } from '@/lib/billing/plans'

export const metadata = {
  title: 'PerfChat Pricing | WhatsApp CRM Plans in INR',
  description:
    'PerfChat plans in INR: Free, Starter, Growth and Scale. Platform subscription only; WhatsApp message charges are billed separately by Meta.',
  alternates: { canonical: 'https://app.performancemktg.net/pricing' },
  robots: { index: true, follow: true },
}

const fmt = (n: number) => (n < 0 ? 'Unlimited' : n.toLocaleString('en-IN'))
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

export default function PricingPage() {
  return (
    <LegalShell
      title="Pricing"
      subtitle="Simple monthly plans in Indian rupees. Prices are exclusive of applicable taxes."
    >
      <p>
        PerfChat has two parts to its cost: a monthly platform subscription (the plans below) and WhatsApp message
        charges. WhatsApp message charges are set by Meta, depend on message category and country, and are billed
        by Meta directly to the payment method on your WhatsApp Business account, separate from the subscription.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, margin: '24px 0' }}>
        {PLANS.map((p) => (
          <div
            key={p.id}
            style={{
              border: p.popular ? '2px solid #1B6B4A' : '1px solid #e6ece9',
              borderRadius: 16,
              padding: 20,
              background: '#fff',
            }}
          >
            <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>{p.name}</h2>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#6b7c73' }}>{p.tagline}</p>
            <div style={{ fontSize: 28, fontWeight: 800 }}>
              {p.priceMonthly === 0 ? '₹0' : inr(p.priceMonthly)}
              {p.priceMonthly > 0 && <span style={{ fontSize: 14, fontWeight: 500, color: '#6b7c73' }}> / month</span>}
            </div>
            {p.priceYearly > 0 && (
              <p style={{ margin: '4px 0 12px', fontSize: 13, color: '#6b7c73' }}>
                or {inr(p.priceYearly)} / year
              </p>
            )}
            <ul style={{ paddingLeft: 18, margin: '12px 0' }}>
              <li>{fmt(p.limits.contacts)} contacts</li>
              <li>{p.limits.broadcastsPerMonth < 0 ? 'Unlimited' : fmt(p.limits.broadcastsPerMonth)} broadcasts / month</li>
              <li>{fmt(p.limits.teamMembers)} team member{p.limits.teamMembers === 1 ? '' : 's'}</li>
              <li>{p.limits.automations < 0 ? 'Unlimited' : fmt(p.limits.automations)} automations</li>
            </ul>
            <Link href="/signup" style={{ fontWeight: 700 }}>
              {p.priceMonthly === 0 ? 'Start free' : `Choose ${p.name}`} →
            </Link>
          </div>
        ))}
      </div>

      <h2>What each plan includes</h2>
      {PLANS.map((p) => (
        <div key={p.id}>
          <h3>{p.name}</h3>
          <ul>
            {p.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      ))}

      <h2>About WhatsApp message charges</h2>
      <p>
        WhatsApp charges for some message types. Rates depend on the message category (marketing, utility,
        authentication) and the recipient&apos;s country, and Meta can change them. See Meta&apos;s current WhatsApp
        Business pricing for exact rates. PerfChat shows your usage inside the app.
      </p>

      <h2>Questions</h2>
      <p>
        Read the <Link href="/faq">FAQ</Link>, see what each plan can do on the <Link href="/features">Features</Link>{' '}
        page, or <Link href="/contact">contact us</Link>. Plans and limits can change; the app shows the current ones.
        PerfChat is not affiliated with or endorsed by Meta or WhatsApp.
      </p>
    </LegalShell>
  )
}
