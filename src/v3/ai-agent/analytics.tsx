// src/v3/ai-agent/analytics.tsx — Shop Agent Analytics, v3 look. Server component.
// Data fetching + calculations are copied unchanged from the old analytics page; only the markup is new.
// Charts are still hand-rolled inline SVG (no chart library).

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { PageHead } from '@/components/ui/page-head'
import '@/v3/shared/shared-v3.css'
import './ai-agent.css'
import { ShopTabsV3 } from './shop-tabs'

// ─── Types ────────────────────────────────────────────────────────────────────

interface CartItem {
  productId: string
  externalId: string
  productName: string
  price: number
  currency: string
  quantity: number
  imageUrl: string | null
  productUrl: string | null
}

interface AgentOrder {
  id: string
  contact_phone: string
  contact_name: string | null
  items: CartItem[]
  total: number
  payment_method: string
  order_status: string
  created_at: string
}

interface DailyRevenue {
  date: string
  label: string
  revenue: number
}

interface ProductSales {
  name: string
  units: number
  revenue: number
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  return n.toLocaleString('en-IN')
}

function fmtCurrency(n: number): string {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

function fmtCompact(n: number): string {
  if (n >= 10_00_000) return `₹${(n / 10_00_000).toFixed(1)}M`
  if (n >= 1_000) return `₹${(n / 1_000).toFixed(1)}K`
  return `₹${fmt(n)}`
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function periodLabel(period: string): string {
  if (period === '7') return 'Last 7 days'
  if (period === '90') return 'Last 90 days'
  return 'Last 30 days'
}

function daysAgo(days: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(0, 0, 0, 0)
  return d
}

function trendPercent(current: number, previous: number): { value: number; up: boolean } {
  if (previous === 0) return { value: current > 0 ? 100 : 0, up: current > 0 }
  const pct = ((current - previous) / previous) * 100
  return { value: Math.abs(Math.round(pct)), up: pct >= 0 }
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

type Tone = 'ok' | 'info' | 'wait' | 'bad' | 'draft'
const STATUS: Record<string, { label: string; tone: Tone; color: string }> = {
  confirmed: { label: 'Confirmed', tone: 'ok', color: '#16a34a' },
  processing: { label: 'Processing', tone: 'info', color: '#2563eb' },
  shipped: { label: 'Shipped', tone: 'info', color: '#7c3aed' },
  delivered: { label: 'Delivered', tone: 'ok', color: '#059669' },
  pending_payment: { label: 'Pending payment', tone: 'wait', color: '#d97706' },
  payment_sent: { label: 'Payment link sent', tone: 'wait', color: '#d97706' },
  cancelled: { label: 'Cancelled', tone: 'bad', color: '#dc2626' },
  failed: { label: 'Failed', tone: 'bad', color: '#ef4444' },
}

function Trend({ t }: { t: { value: number; up: boolean } }) {
  if (t.value === 0) return <span className="s">no change vs prev</span>
  return <span className="s" style={{ color: t.up ? 'var(--brand-deep)' : '#dc2626' }}>{t.up ? '▲' : '▼'} {t.value}% vs prev</span>
}

export async function AiAgentAnalyticsV3({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const params = await searchParams
  const period = ['7', '30', '90'].includes(params.period ?? '') ? params.period! : '30'
  const days = Number(period)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // ── Fetch data ──────────────────────────────────────────────────────────────

  const periodStart = daysAgo(days)
  const prevPeriodStart = daysAgo(days * 2)

  const [ordersRes, sessionsRes, prevSessionsRes] = await Promise.all([
    supabase
      .from('ai_agent_orders')
      .select('id, contact_phone, contact_name, items, total, payment_method, order_status, created_at')
      .eq('user_id', user.id)
      .gte('created_at', prevPeriodStart.toISOString())
      .order('created_at', { ascending: false }),
    supabase
      .from('ai_agent_sessions')
      .select('id, contact_phone, created_at', { count: 'exact' })
      .eq('user_id', user.id)
      .gte('created_at', periodStart.toISOString()),
    supabase
      .from('ai_agent_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', prevPeriodStart.toISOString())
      .lt('created_at', periodStart.toISOString()),
  ])

  const allOrders = (ordersRes.data ?? []) as AgentOrder[]

  // Split orders into current and previous period
  const currentOrders = allOrders.filter(o => new Date(o.created_at) >= periodStart)
  const prevOrders = allOrders.filter(o => new Date(o.created_at) < periodStart)

  const currentSessions = sessionsRes.count ?? 0
  const prevSessions = prevSessionsRes.count ?? 0

  // ── Stat card calculations ──────────────────────────────────────────────────

  const validStatuses = ['confirmed', 'processing', 'shipped', 'delivered']

  const currentRevenue = currentOrders
    .filter(o => validStatuses.includes(o.order_status))
    .reduce((s, o) => s + Number(o.total), 0)
  const prevRevenue = prevOrders
    .filter(o => validStatuses.includes(o.order_status))
    .reduce((s, o) => s + Number(o.total), 0)

  const currentOrderCount = currentOrders.length
  const prevOrderCount = prevOrders.length

  const avgOrderValue = currentOrderCount > 0 ? currentRevenue / currentOrderCount : 0
  const prevAvgOrderValue = prevOrderCount > 0 ? prevRevenue / prevOrderCount : 0

  // Conversion: sessions that became orders / total sessions
  const orderPhones = new Set(currentOrders.map(o => o.contact_phone))
  const conversionRate = currentSessions > 0
    ? (orderPhones.size / currentSessions) * 100
    : 0
  const prevOrderPhones = new Set(prevOrders.map(o => o.contact_phone))
  const prevConversionRate = prevSessions > 0
    ? (prevOrderPhones.size / prevSessions) * 100
    : 0

  const activeCustomers = new Set(currentOrders.map(o => o.contact_phone)).size
  const prevActiveCustomers = new Set(prevOrders.map(o => o.contact_phone)).size

  const revenueTrend = trendPercent(currentRevenue, prevRevenue)
  const orderTrend = trendPercent(currentOrderCount, prevOrderCount)
  const aovTrend = trendPercent(avgOrderValue, prevAvgOrderValue)
  const convTrend = trendPercent(conversionRate, prevConversionRate)
  const custTrend = trendPercent(activeCustomers, prevActiveCustomers)

  // ── Daily revenue for bar chart ─────────────────────────────────────────────

  const dailyMap = new Map<string, number>()
  for (let i = 0; i < days; i++) {
    const d = new Date(periodStart)
    d.setDate(d.getDate() + i)
    dailyMap.set(dayKey(d), 0)
  }
  for (const o of currentOrders) {
    if (validStatuses.includes(o.order_status)) {
      const k = dayKey(new Date(o.created_at))
      dailyMap.set(k, (dailyMap.get(k) ?? 0) + Number(o.total))
    }
  }
  const dailyRevenue: DailyRevenue[] = Array.from(dailyMap.entries()).map(([date, revenue]) => ({
    date,
    label: new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    revenue,
  }))

  // ── Orders by status ────────────────────────────────────────────────────────

  const statusCounts: Record<string, number> = {}
  for (const o of currentOrders) {
    statusCounts[o.order_status] = (statusCounts[o.order_status] ?? 0) + 1
  }
  const statusEntries = Object.entries(statusCounts).sort((a, b) => b[1] - a[1])
  const maxStatusCount = Math.max(...statusEntries.map(e => e[1]), 1)

  // ── Top 5 products ──────────────────────────────────────────────────────────

  const productMap = new Map<string, { units: number; revenue: number }>()
  for (const o of currentOrders) {
    if (!validStatuses.includes(o.order_status)) continue
    for (const item of (o.items ?? [])) {
      const name = item.productName || 'Unknown'
      const existing = productMap.get(name) ?? { units: 0, revenue: 0 }
      existing.units += item.quantity
      existing.revenue += item.price * item.quantity
      productMap.set(name, existing)
    }
  }
  const topProducts: ProductSales[] = Array.from(productMap.entries())
    .map(([name, data]) => ({ name, ...data }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)

  // ── Payment method split ────────────────────────────────────────────────────

  const codOrders = currentOrders.filter(o => o.payment_method === 'COD').length
  const onlineOrders = currentOrders.filter(o => o.payment_method === 'ONLINE').length
  const paymentTotal = codOrders + onlineOrders
  const codPct = paymentTotal > 0 ? Math.round((codOrders / paymentTotal) * 100) : 0
  const onlinePct = paymentTotal > 0 ? 100 - codPct : 0

  // ── Recent 5 orders ─────────────────────────────────────────────────────────

  const recentOrders = currentOrders.slice(0, 5)

  // ── SVG chart dimensions ────────────────────────────────────────────────────

  const chartW = 700
  const chartH = 220
  const chartPadL = 60
  const chartPadR = 20
  const chartPadT = 10
  const chartPadB = 40
  const plotW = chartW - chartPadL - chartPadR
  const plotH = chartH - chartPadT - chartPadB
  const maxRevenue = Math.max(...dailyRevenue.map(d => d.revenue), 1)
  const barCount = dailyRevenue.length
  const gap = Math.max(1, Math.round(plotW * 0.15 / barCount))
  const barW = Math.max(2, Math.floor((plotW - gap * (barCount - 1)) / barCount))

  // Y-axis ticks (5 nice ticks)
  const yStep = Math.ceil(maxRevenue / 4 / (10 ** Math.floor(Math.log10(maxRevenue / 4)))) * (10 ** Math.floor(Math.log10(maxRevenue / 4)))
  const yTicks = [0, yStep, yStep * 2, yStep * 3, yStep * 4].filter(v => v <= maxRevenue * 1.2)

  // Show every Nth label so they don't overlap
  const labelEvery = barCount <= 10 ? 1 : barCount <= 31 ? Math.ceil(barCount / 10) : Math.ceil(barCount / 15)

  const kpis = [
    { cls: 'green', k: 'Total revenue', v: fmtCurrency(currentRevenue), t: revenueTrend },
    { cls: 'blue', k: 'Total orders', v: fmt(currentOrderCount), t: orderTrend },
    { cls: 'violet', k: 'Avg order value', v: fmtCurrency(Math.round(avgOrderValue)), t: aovTrend },
    { cls: 'amber', k: 'Conversion rate', v: `${conversionRate.toFixed(1)}%`, t: convTrend },
    { cls: 'teal', k: 'Active customers', v: fmt(activeCustomers), t: custTrend },
  ]

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Analytics"
        subtitle={`AI Agent performance · ${periodLabel(period)}`}
        actions={
          <div className="v3-pills">
            {(['7', '30', '90'] as const).map(p => (
              <Link key={p} href={`/ai-agent/analytics?period=${p}`} className="ai3-pill" aria-current={period === p ? 'true' : undefined}>
                {p}D
              </Link>
            ))}
          </div>
        }
      />
      <ShopTabsV3 active="analytics" />

      <div className="v3-tiles" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        {kpis.map(c => (
          <div key={c.k} className={`v3-t ${c.cls}`}>
            <div className="k">{c.k}</div>
            <div className="v">{c.v}</div>
            <Trend t={c.t} />
          </div>
        ))}
      </div>

      <section className="v3-card" style={{ marginBottom: 16 }}>
        <div className="v3-hd"><h2>Daily revenue</h2></div>
        <div className="ai3-pad">
          {dailyRevenue.length === 0 ? (
            <div className="v3-empty">No data for this period</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', minWidth: 500 }} role="img" aria-label="Daily revenue bar chart">
                {yTicks.map(v => {
                  const y = chartPadT + plotH - (v / (maxRevenue * 1.1)) * plotH
                  return (
                    <g key={v}>
                      <line x1={chartPadL} y1={y} x2={chartW - chartPadR} y2={y} stroke="var(--line)" strokeWidth={1} />
                      <text x={chartPadL - 8} y={y + 4} fill="var(--ink-3)" fontSize={11} textAnchor="end">{fmtCompact(v)}</text>
                    </g>
                  )
                })}
                {dailyRevenue.map((d, i) => {
                  const barH = maxRevenue > 0 ? (d.revenue / (maxRevenue * 1.1)) * plotH : 0
                  const x = chartPadL + i * (barW + gap)
                  const y = chartPadT + plotH - barH
                  return (
                    <g key={d.date}>
                      <rect x={x} y={y} width={barW} height={Math.max(barH, 0)} rx={Math.min(3, barW / 2)} fill="var(--brand, #22c55e)" opacity={0.9}>
                        <title>{`${d.label}: ${fmtCurrency(d.revenue)}`}</title>
                      </rect>
                      {i % labelEvery === 0 && (
                        <text x={x + barW / 2} y={chartH - 6} fill="var(--ink-3)" fontSize={10} textAnchor="middle">{d.label}</text>
                      )}
                    </g>
                  )
                })}
              </svg>
            </div>
          )}
        </div>
      </section>

      <div className="ai3-two">
        <section className="v3-card">
          <div className="v3-hd"><h2>Orders by status</h2></div>
          <div className="ai3-pad">
            {statusEntries.length === 0 ? (
              <div className="v3-empty">No orders in this period</div>
            ) : (
              statusEntries.map(([status, count]) => {
                const cfg = STATUS[status] ?? { label: status, tone: 'draft' as Tone, color: '#94a3b8' }
                const pct = Math.max(Math.round((count / maxStatusCount) * 100), 3)
                return (
                  <div key={status} className="ai3-bar">
                    <div className="bt"><span>{cfg.label}</span><b>{count}</b></div>
                    <div className="bk"><i style={{ width: `${pct}%`, background: cfg.color }} /></div>
                  </div>
                )
              })
            )}
          </div>
        </section>

        <section className="v3-card">
          <div className="v3-hd"><h2>Payment methods</h2></div>
          <div className="ai3-pad">
            {paymentTotal === 0 ? (
              <div className="v3-empty">No orders in this period</div>
            ) : (
              <>
                <div className="ai3-split" aria-label="COD vs Online payment split">
                  {codPct > 0 && <i style={{ width: `${codPct}%`, background: '#f59e0b' }} />}
                  {onlinePct > 0 && <i style={{ width: `${onlinePct}%`, background: 'var(--brand, #22c55e)' }} />}
                </div>
                <div className="ai3-legend">
                  <span><i style={{ background: '#f59e0b' }} />COD <b>{codPct}%</b> <small>({codOrders})</small></span>
                  <span><i style={{ background: 'var(--brand, #22c55e)' }} />Online <b>{onlinePct}%</b> <small>({onlineOrders})</small></span>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <div className="ai3-two" style={{ marginTop: 16 }}>
        <section className="v3-card">
          <div className="v3-hd"><h2>Top products</h2></div>
          {topProducts.length === 0 ? (
            <div className="v3-empty">No product data yet</div>
          ) : (
            <table className="v3-table">
              <thead><tr><th>Product</th><th style={{ textAlign: 'right' }}>Units</th><th style={{ textAlign: 'right' }}>Revenue</th></tr></thead>
              <tbody>
                {topProducts.map((p, i) => (
                  <tr key={i}>
                    <td><div className="v3-who"><span className={`v3-ava p${(i % 6) + 1}`}>{i + 1}</span><b>{p.name}</b></div></td>
                    <td style={{ textAlign: 'right' }}>{fmt(p.units)}</td>
                    <td style={{ textAlign: 'right' }}><b>{fmtCurrency(p.revenue)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="v3-card">
          <div className="v3-hd">
            <h2>Recent orders</h2>
            <Link href="/ai-agent/orders" className="ai3-btn">View all</Link>
          </div>
          {recentOrders.length === 0 ? (
            <div className="v3-empty">No recent orders</div>
          ) : (
            <div className="ai3-pad">
              {recentOrders.map(o => {
                const cfg = STATUS[o.order_status]
                return (
                  <div key={o.id} className="ai3-ro">
                    <div>
                      <b>#{o.id.slice(0, 8).toUpperCase()}</b>{' '}
                      <span className={`v3-chip ${cfg?.tone ?? 'draft'}`}>{cfg?.label ?? o.order_status}</span>
                      <small>{o.contact_name || o.contact_phone} · {shortDate(o.created_at)}</small>
                    </div>
                    <b>{fmtCurrency(Number(o.total))}</b>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
