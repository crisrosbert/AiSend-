import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import LegalShell from '../../(marketing)/legal-shell'
import { FEATURES, FEATURE_BY_SLUG, INDUSTRY_BY_SLUG } from '@/content/product-pages'

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const f = FEATURE_BY_SLUG[slug]
  if (!f) return {}
  return {
    title: f.title,
    description: f.desc,
    alternates: { canonical: `https://app.performancemktg.net/features/${f.slug}` },
    robots: { index: true, follow: true },
  }
}

export default async function FeaturePage({ params }: Props) {
  const { slug } = await params
  const f = FEATURE_BY_SLUG[slug]
  if (!f) notFound()

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: f.faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
  }

  return (
    <LegalShell title={f.h1} subtitle={f.lead}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <p>
        <Link href="/features">All features</Link> / {f.nav}
      </p>

      <h2>What you can do</h2>
      <ul>
        {f.points.map((p) => (
          <li key={p.t}>
            <strong>{p.t}.</strong> {p.d}
          </li>
        ))}
      </ul>

      <h2>How it works</h2>
      <ol style={{ paddingLeft: 20 }}>
        {f.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p>
        Features can vary by plan. WhatsApp sets its own rules and charges for some messages, separate from PerfChat.
        PerfChat is not affiliated with or endorsed by Meta or WhatsApp.
      </p>

      <h2>Related features</h2>
      <ul>
        {f.related.map((r) => (
          <li key={r}>
            <Link href={`/features/${r}`}>{FEATURE_BY_SLUG[r].nav}</Link>
          </li>
        ))}
      </ul>

      <h2>Used in these industries</h2>
      <ul>
        {f.industries.map((i) => (
          <li key={i}>
            <Link href={`/industries/${i}`}>{INDUSTRY_BY_SLUG[i].nav}</Link>
          </li>
        ))}
      </ul>

      <h2>Free tools and guides</h2>
      <ul>
        {f.tools.map((t) => (
          <li key={t.href}>
            <Link href={t.href}>{t.label}</Link>
          </li>
        ))}
        {f.guides.map((g) => (
          <li key={g.href}>
            <Link href={g.href}>{g.label}</Link>
          </li>
        ))}
      </ul>

      <h2>Questions</h2>
      {f.faq.map((x) => (
        <div key={x.q}>
          <h3>{x.q}</h3>
          <p>{x.a}</p>
        </div>
      ))}

      <p style={{ marginTop: 28 }}>
        <Link href="/signup">Create an account</Link> · <Link href="/faq">FAQ</Link> · <Link href="/contact">Contact us</Link>
      </p>
    </LegalShell>
  )
}
