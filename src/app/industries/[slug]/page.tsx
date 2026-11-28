import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import LegalShell from '../../(marketing)/legal-shell'
import { INDUSTRIES, INDUSTRY_BY_SLUG, FEATURE_BY_SLUG } from '@/content/product-pages'

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return INDUSTRIES.map((i) => ({ slug: i.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const i = INDUSTRY_BY_SLUG[slug]
  if (!i) return {}
  return {
    title: i.title,
    description: i.desc,
    alternates: { canonical: `https://app.performancemktg.net/industries/${i.slug}` },
    robots: { index: true, follow: true },
  }
}

export default async function IndustryPage({ params }: Props) {
  const { slug } = await params
  const i = INDUSTRY_BY_SLUG[slug]
  if (!i) notFound()
  const others = INDUSTRIES.filter((x) => x.slug !== i.slug)

  return (
    <LegalShell title={i.h1} subtitle={i.lead}>
      <h2>How teams use WhatsApp</h2>
      <ul>
        {i.uses.map((u) => (
          <li key={u.t}>
            <strong>{u.t}.</strong> {u.d}
          </li>
        ))}
      </ul>

      {i.note && (
        <>
          <h2>A note on privacy</h2>
          <p>{i.note}</p>
        </>
      )}

      <h2>Features that help</h2>
      <ul>
        {i.features.map((f) => (
          <li key={f}>
            <Link href={`/features/${f}`}>{FEATURE_BY_SLUG[f].nav}</Link>
          </li>
        ))}
      </ul>

      <h2>Questions</h2>
      {i.faq.map((x) => (
        <div key={x.q}>
          <h3>{x.q}</h3>
          <p>{x.a}</p>
        </div>
      ))}

      <h2>Other industries</h2>
      <ul>
        {others.map((o) => (
          <li key={o.slug}>
            <Link href={`/industries/${o.slug}`}>{o.nav}</Link>
          </li>
        ))}
      </ul>
      <p>PerfChat is not affiliated with or endorsed by Meta or WhatsApp. Message only people who opted in.</p>
      <p style={{ marginTop: 28 }}>
        <Link href="/signup">Create an account</Link> · <Link href="/features">All features</Link> · <Link href="/contact">Contact us</Link>
      </p>
    </LegalShell>
  )
}
