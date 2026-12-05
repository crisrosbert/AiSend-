"use client";

// src/v3/billing/billing.tsx
// Billing & Usage, v3 look (design/perfchat-ui-v3/billing.html).
//
// Same data and same payment logic as the old page (organizations row,
// subscription_payments, wallet_transactions, /api/billing/subscribe + verify).
// The look and the layout are new.
//
// Two billing modes (src/lib/billing/mode.ts):
//   meta_direct  Meta bills the customer for WhatsApp messages. No wallet,
//                no top-ups. The page shows Plan, Meta billing and Invoices.
//   wallet       Prepaid credit wallet (BSP). Adds the Wallet and usage tab.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { ArrowUpRight, Download, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import { PLANS, CREDIT_PACKS, getPlan } from "@/lib/billing/plans";
import { MESSAGE_PRICE_INR, type MessageCategory } from "@/lib/billing/credits";
import {
  averageCostPerMessage, buildUsageSeries, categorizeLedgerEntry, estimateRunway,
  formatCount, formatINR, formatLimit, isDebit, ledgerToCsv, meterPercent,
  meterState, percentChange, spendBetween, summarizeUsage, USAGE_CATEGORIES,
  type LedgerEntry, type UsageCategory, type UsageDay,
} from "@/lib/billing/usage";
import { lastNDayKeys, startOfLocalDay } from "@/lib/dashboard/date-utils";
import { CreditsPurchaseModal } from "@/components/billing/credits-purchase-modal";
import { isWalletModeClient, META_PAYMENT_METHOD_HELP_URL } from "@/lib/billing/mode";
import { loadRazorpayScript } from "@/lib/billing/razorpay-checkout";
import "@/v3/shared/shared-v3.css";
import "./billing.css";

interface OrgBilling {
  id: string;
  plan_id: string;
  plan_status: string;
  credit_balance: number;
  plan_renews_at: string | null;
}
interface Invoice {
  id: string;
  plan_id: string;
  amount: number;
  currency: string;
  status: string;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
}
type Tab = "plans" | "usage" | "invoices";

const RANGES = [7, 30, 90] as const;
const WHATSAPP_MANAGER_URL = "https://business.facebook.com/wa/manage/home/";

const CATEGORY_META: Record<UsageCategory, { label: string; color: string; blurb: string }> = {
  marketing: { label: "Marketing", color: "var(--violet)", blurb: "Promotions, offers and re-engagement" },
  utility: { label: "Utility", color: "var(--blue)", blurb: "Order updates, reminders, receipts" },
  authentication: { label: "Authentication", color: "var(--teal)", blurb: "One-time passcodes and verification" },
  service: { label: "Service", color: "var(--brand)", blurb: "Replies inside a customer-opened chat" },
  other: { label: "Other", color: "var(--ink-3)", blurb: "Adjustments and uncategorised charges" },
};
const PRICED_CATEGORIES: MessageCategory[] = ["marketing", "utility", "authentication", "service"];

/** Plan feature text comes from plans.ts. Keep the wording "campaigns" on this page. */
const wording = (s: string) =>
  (s === "Pay-as-you-go credits" && !isWalletModeClient() ? "Message fees billed by Meta" : s)
    .replace(/broadcasts/gi, "campaigns")
    .replace(/broadcast/gi, "campaign");

export function BillingV3() {
  const { profile } = useAuth();
  const router = useRouter();
  const walletMode = isWalletModeClient();

  const [org, setOrg] = useState<OrgBilling | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [counts, setCounts] = useState<{ contacts: number; campaigns: number } | null>(null);

  const [loading, setLoading] = useState(true);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>("plans");
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [muted, setMuted] = useState<UsageCategory[]>([]);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [topUp, setTopUp] = useState<{ open: boolean; amount?: number }>({ open: false });

  const orgId = profile?.org_id ?? null;

  /* ── data (same queries as the old page) ── */

  const loadAccount = useCallback(async () => {
    if (!orgId) { setLoading(false); return; }
    const supabase = createClient();

    const [orgRes, contactsRes, campaignsRes] = await Promise.all([
      supabase.from("organizations").select("id, plan_id, plan_status, credit_balance, plan_renews_at").eq("id", orgId).maybeSingle(),
      supabase.from("contacts").select("id", { count: "exact", head: true }),
      supabase.from("broadcasts").select("id", { count: "exact", head: true }).gte("created_at", startOfMonth().toISOString()),
    ]);
    if (orgRes.data) setOrg(orgRes.data as OrgBilling);
    setCounts({ contacts: contactsRes.count ?? 0, campaigns: campaignsRes.count ?? 0 });

    // subscription_payments is optional: an org that never bought a paid plan
    // (or a deployment without the billing migration) just has no invoices.
    const invoiceRes = await supabase
      .from("subscription_payments")
      .select("id, plan_id, amount, currency, status, period_start, period_end, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(12);
    if (!invoiceRes.error && invoiceRes.data) setInvoices(invoiceRes.data as Invoice[]);

    setLoading(false);
  }, [orgId]);

  const loadLedger = useCallback(async () => {
    if (!orgId || !walletMode) return;
    setLedgerLoading(true);
    try {
      const lookback = Math.max(rangeDays * 2, 62);
      const since = startOfLocalDay();
      since.setDate(since.getDate() - (lookback - 1));
      const { data, error } = await createClient()
        .from("wallet_transactions")
        .select("id, type, amount, balance_after, description, created_at")
        .eq("org_id", orgId)
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(5000);
      if (error) throw error;
      setLedger((data ?? []) as LedgerEntry[]);
    } catch (err) {
      console.error("[billing] ledger load failed:", err);
    } finally {
      setLedgerLoading(false);
    }
  }, [orgId, rangeDays, walletMode]);

  useEffect(() => { void loadAccount(); }, [loadAccount]);
  useEffect(() => { void loadLedger(); }, [loadLedger]);

  /* ── derived ── */

  const plan = getPlan(org?.plan_id);
  const balance = Number(org?.credit_balance ?? 0);
  const dayKeys = useMemo(() => lastNDayKeys(rangeDays), [rangeDays]);

  const windowEntries = useMemo(() => {
    const from = startOfLocalDay();
    from.setDate(from.getDate() - (rangeDays - 1));
    const cutoff = from.getTime();
    return ledger.filter((e) => new Date(e.created_at).getTime() >= cutoff);
  }, [ledger, rangeDays]);

  const series = useMemo(() => buildUsageSeries(windowEntries, dayKeys), [windowEntries, dayKeys]);
  const summary = useMemo(() => summarizeUsage(windowEntries), [windowEntries]);

  const previousSpend = useMemo(() => {
    const end = startOfLocalDay();
    end.setDate(end.getDate() - (rangeDays - 1));
    const start = new Date(end);
    start.setDate(start.getDate() - rangeDays);
    return spendBetween(ledger, start, end);
  }, [ledger, rangeDays]);

  const spendDelta = percentChange(summary.totalSpend, previousSpend);
  const avgCost = averageCostPerMessage(summary);
  const runway = useMemo(() => estimateRunway(balance), [balance]);
  const dailyBurn = summary.totalSpend / Math.max(1, rangeDays);
  const daysOfCredit = dailyBurn > 0 ? Math.floor(balance / dailyBurn) : null;
  const lowBalance = balance <= 0 || (daysOfCredit !== null && daysOfCredit <= 7);

  const visibleCategories = USAGE_CATEGORIES.filter((c) => !muted.includes(c));
  const toggleCategory = (c: UsageCategory) =>
    setMuted((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  /* ── actions (payment logic copied unchanged from the old page) ── */

  const choosePlan = async (planId: string) => {
    setBusyPlan(planId);
    try {
      const res = await fetch("/api/billing/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId, cycle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not change plan");

      if (data.mode === "applied") {
        toast.success("Plan updated");
        await loadAccount();
        return;
      }
      if (data.mode !== "razorpay") throw new Error("Unexpected response from the billing service");

      const ok = await loadRazorpayScript();
      if (!ok || !window.Razorpay) {
        toast.error("Couldn't load the payment gateway. Check your connection.");
        return;
      }

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.order.amount,
        currency: data.order.currency,
        name: "PerfChat",
        description: `${data.plan.name} — ${data.plan.cycle === "yearly" ? "yearly" : "monthly"}`,
        order_id: data.order.id,
        theme: { color: "var(--brand)" },
        handler: async (resp: Record<string, string>) => {
          // Only the three fields Razorpay signs are sent. The plan and amount
          // are read server-side from the order, so nothing here grants a plan.
          const v = await fetch("/api/billing/subscribe/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            }),
          });
          const vd = await v.json();
          if (v.ok) {
            toast.success(`${data.plan.name} is active`);
            await loadAccount();
            // Pause so Razorpay's modal finishes closing and the toast can be read.
            setTimeout(() => {
              router.push("/dashboard");
              router.refresh();
            }, 1200);
          } else {
            // The money may have been taken. Never say "payment failed" here.
            toast.error(vd.error || "We couldn't confirm that payment. Contact support.");
          }
        },
        modal: { ondismiss: () => setBusyPlan(null) },
      });
      rzp.open();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change plan");
    } finally {
      setBusyPlan(null);
    }
  };

  const exportCsv = () => {
    if (!windowEntries.length) { toast.error("No activity to export in this period"); return; }
    const blob = new Blob([ledgerToCsv(windowEntries)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `billing-activity-last-${rangeDays}-days.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Report downloaded");
  };

  /* ── render ── */

  if (loading) {
    return (
      <div className="bl3">
        <div className="bl3-loading"><Loader2 className="bl3-spin" size={20} /> Loading your billing…</div>
      </div>
    );
  }

  const price = cycle === "monthly" ? plan.priceMonthly : plan.priceYearly;
  const active = (org?.plan_status ?? "active") === "active";
  const tabs: { id: Tab; label: string; n?: number }[] = [
    { id: "plans", label: "Plans" },
    ...(walletMode ? [{ id: "usage" as Tab, label: "Wallet and usage" }] : []),
    { id: "invoices", label: "Invoices", n: invoices.length },
  ];

  return (
    <div className="bl3">
      <PageHead
        title="Billing"
        subtitle={walletMode
          ? "Your plan, wallet credits, usage and invoices in one place."
          : "Your plan and invoices. WhatsApp message charges are billed by Meta to the payment method on your WhatsApp Business account."}
        actions={walletMode ? (
          <>
            <button type="button" className="bl3-btn" onClick={exportCsv}><Download size={14} /> Export report</button>
            <button type="button" className="bl3-btn solid" onClick={() => setTopUp({ open: true })}>＋ Add credits</button>
          </>
        ) : undefined}
      />

      {/* ── summary ── */}
      <div className="bl3-sum v3-rise">
        <section className="bl3-box bl3-plan" aria-label="Current plan">
          <div className="k"><span>Current plan</span><span className={`v3-chip ${active ? "ok" : "wait"}`}>{active ? "Active" : org?.plan_status}</span></div>
          <div className="big">{plan.name} <small>{price > 0 ? `₹${price.toLocaleString("en-IN")} / ${cycle === "monthly" ? "month" : "year"}` : "Free"}</small></div>
          <div className="sub">
            {org?.plan_renews_at
              ? `Renews on ${new Date(org.plan_renews_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`
              : "No renewal scheduled. Upgrade whenever you are ready."}
          </div>
          <div className="row"><button type="button" className="bl3-btn solid sm" onClick={() => setTab("plans")}>Compare plans</button></div>
        </section>

        {walletMode ? (
          <section className="bl3-box bl3-wal" aria-label="Wallet">
            <div className="k"><span>Wallet balance</span>{daysOfCredit !== null && <span className="muted">≈ {daysOfCredit} days left</span>}</div>
            <div className="big num">{formatINR(balance, 2)}</div>
            <div className="sub">{dailyBurn > 0 ? `At ${formatINR(dailyBurn, 0)} per day` : "Prepaid. Covers WhatsApp message fees."}</div>
            <div className="row"><button type="button" className="bl3-btn solid sm" onClick={() => setTopUp({ open: true })}>＋ Add credits</button></div>
          </section>
        ) : (
          <section className="bl3-box bl3-wal" aria-label="Message billing">
            <div className="k"><span>WhatsApp message billing</span><span className="v3-chip info">Billed by Meta</span></div>
            <div className="big" style={{ fontSize: 20 }}>Paid to Meta directly</div>
            <div className="sub">Meta charges the payment method on your WhatsApp Business account. PerfChat does not add a fee on messages.</div>
            <div className="row">
              <a className="bl3-btn sm" href={WHATSAPP_MANAGER_URL} target="_blank" rel="noopener noreferrer">Open WhatsApp Manager <ExternalLink size={12} /></a>
              <a className="bl3-btn sm" href={META_PAYMENT_METHOD_HELP_URL} target="_blank" rel="noopener noreferrer">How to add a payment method</a>
            </div>
          </section>
        )}

        {walletMode ? (
          <section className="bl3-box" aria-label="Spend">
            <div className="k">
              <span>Spent, last {rangeDays} days</span>
              {spendDelta !== null && <span className={spendDelta > 0 ? "bl3-neg" : "bl3-pos"}>{spendDelta > 0 ? "▲" : "▼"} {Math.abs(spendDelta)}%</span>}
            </div>
            <div className="big num">{formatINR(summary.totalSpend)}</div>
            <div className="sub">{spendDelta === null ? "No comparable period yet. This is your baseline." : `vs ${formatINR(previousSpend)} in the previous ${rangeDays} days`}</div>
          </section>
        ) : (
          <section className="bl3-box" aria-label="Usage this month">
            <div className="k"><span>Campaigns this month</span></div>
            <div className="big num">{formatCount(counts?.campaigns ?? 0)}<small> / {formatLimit(plan.limits.broadcastsPerMonth)}</small></div>
            <Meter used={counts?.campaigns ?? 0} limit={plan.limits.broadcastsPerMonth} />
            <div className="sub">Resets on the 1st of every month.</div>
          </section>
        )}
      </div>

      {/* ── tabs ── */}
      <div className="bl3-tabs v3-pills" role="tablist" aria-label="Billing sections">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}{t.n ? <b>{t.n}</b> : null}
          </button>
        ))}
      </div>

      {/* ── PLANS ── */}
      {tab === "plans" && (
        <div className="v3-rise">
          <div className="bl3-tg">
            <div className="bl3-seg" role="group" aria-label="Billing period">
              <button type="button" aria-pressed={cycle === "monthly"} onClick={() => setCycle("monthly")}>Monthly</button>
              <button type="button" aria-pressed={cycle === "yearly"} onClick={() => setCycle("yearly")}>Yearly</button>
            </div>
            <span className="bl3-save">2 months free on yearly</span>
          </div>

          <div className="bl3-plans">
            {PLANS.map((option) => {
              const isCurrent = plan.id === option.id;
              const p = cycle === "monthly" ? option.priceMonthly : option.priceYearly;
              const saving = option.priceMonthly > 0
                ? Math.round((1 - option.priceYearly / (option.priceMonthly * 12)) * 100) : 0;
              return (
                <article key={option.id} className={`bl3-pc${isCurrent ? " cur" : ""}`} aria-label={`${option.name} plan`}>
                  {isCurrent ? <span className="tag cur">Your plan</span> : option.popular ? <span className="tag">Most popular</span> : null}
                  <h3>{option.name}</h3>
                  <div className="tl">{option.tagline}</div>
                  <div className="bl3-price num">{p === 0 ? "₹0" : `₹${p.toLocaleString("en-IN")}`} <small>{p === 0 ? "" : `/ ${cycle === "monthly" ? "month" : "year"}`}</small></div>
                  <div className="bl3-sub">{p === 0 ? "Free forever" : cycle === "yearly" && saving > 0 ? `Save ${saving}% vs monthly` : "Billed monthly"}</div>
                  <ul>{option.features.map((f) => <li key={f}>{wording(f)}</li>)}</ul>
                  <div className="bl3-lim">
                    <span>{formatLimit(option.limits.contacts)} contacts</span>
                    <span>{formatLimit(option.limits.teamMembers)} seats</span>
                    <span>{formatLimit(option.limits.automations)} automations</span>
                  </div>
                  <button
                    type="button"
                    className={`bl3-btn full${option.popular && !isCurrent ? " solid" : ""}`}
                    disabled={isCurrent || busyPlan === option.id}
                    onClick={() => choosePlan(option.id)}
                  >
                    {busyPlan === option.id ? <><Loader2 size={14} className="bl3-spin" /> Working…</>
                      : isCurrent ? "Your current plan"
                      : p === 0 ? "Switch to Free"
                      : <>Choose {option.name} <ArrowUpRight size={14} /></>}
                  </button>
                </article>
              );
            })}
          </div>

          <p className="bl3-note"><ShieldCheck size={14} /> Secure checkout by Razorpay. Change or cancel any time.{walletMode ? " Unused wallet credit stays yours." : ""}</p>

          {counts && (
            <>
              <div className="bl3-st"><h2>Plan usage</h2><span className="muted">{plan.name} limits</span></div>
              <section className="v3-card"><div className="bl3-use">
                <div><span>Contacts</span><b className="num">{formatCount(counts.contacts)}{plan.limits.contacts < 0 ? "" : ` / ${formatLimit(plan.limits.contacts)}`}</b><Meter used={counts.contacts} limit={plan.limits.contacts} /></div>
                <div><span>Campaigns this month</span><b className="num">{formatCount(counts.campaigns)}{plan.limits.broadcastsPerMonth < 0 ? "" : ` / ${formatLimit(plan.limits.broadcastsPerMonth)}`}</b><Meter used={counts.campaigns} limit={plan.limits.broadcastsPerMonth} /></div>
              </div></section>
            </>
          )}

          {!walletMode && (
            <section className="v3-card bl3-how">
              <div className="v3-hd"><h2>How billing works</h2></div>
              <p>
                You pay PerfChat for the platform, monthly or yearly. WhatsApp message charges are billed by Meta directly to the
                payment method on your WhatsApp Business account. To add or change it, open WhatsApp Manager, go to Overview and
                choose Add payment method.
              </p>
            </section>
          )}
        </div>
      )}

      {/* ── WALLET AND USAGE (wallet mode only) ── */}
      {tab === "usage" && walletMode && (
        <div className="v3-rise">
          {lowBalance && (
            <div className={`bl3-alert${balance <= 0 ? " crit" : ""}`}>
              <div>
                <b>{balance <= 0 ? "Your wallet is empty. Sending is paused" : `About ${daysOfCredit} day${daysOfCredit === 1 ? "" : "s"} of credit left`}</b>
                <span>{balance <= 0
                  ? "Messages will fail until you add credits. Service replies inside an open chat stay free."
                  : `At your current spend of ${formatINR(dailyBurn)}/day, add credits before your next campaign.`}</span>
              </div>
              <button type="button" className="bl3-btn solid sm" onClick={() => setTopUp({ open: true, amount: 2500 })}>Add credits</button>
            </div>
          )}

          <section className="v3-card">
            <div className="v3-hd"><h2>Add credits</h2><span className="muted">Prepaid. Used for WhatsApp messages. Never expires.</span></div>
            <div className="bl3-packs">
              {CREDIT_PACKS.map((p) => (
                <button key={p.id} type="button" className="bl3-pack" onClick={() => setTopUp({ open: true, amount: p.amount })}>
                  <b>+₹{p.amount.toLocaleString("en-IN")}</b>
                  <span>{p.bonus > 0 ? `+₹${p.bonus} free` : ""}</span>
                </button>
              ))}
            </div>
            <div className="bl3-runway">
              {PRICED_CATEGORIES.filter((c) => runway[c] !== null).map((c) => (
                <div key={c}><i style={{ background: CATEGORY_META[c].color }} />{CATEGORY_META[c].label}<b className="num">≈ {formatCount(runway[c] ?? 0)} msgs</b></div>
              ))}
            </div>
          </section>

          <section className="v3-card" style={{ marginTop: 16 }}>
            <div className="v3-hd">
              <h2>Where your credits went</h2>
              <div className="v3-pills">
                {RANGES.map((d) => <button key={d} type="button" aria-pressed={rangeDays === d} onClick={() => setRangeDays(d)}>{d} days</button>)}
              </div>
            </div>
            <div className="bl3-rates">
              {PRICED_CATEGORIES.map((c) => {
                const meta = CATEGORY_META[c];
                const unit = MESSAGE_PRICE_INR[c];
                const off = muted.includes(c);
                return (
                  <button key={c} type="button" className={`bl3-rate${off ? " off" : ""}`} aria-pressed={!off} onClick={() => toggleCategory(c)}>
                    <span><i style={{ background: meta.color }} />{meta.label}</span>
                    <strong className="num">{formatINR(summary.spend[c], 2)}</strong>
                    <small>{formatCount(summary.count[c])} msgs · {unit > 0 ? `${formatINR(unit, 3)} each` : "free"}</small>
                    <em>{meta.blurb}</em>
                  </button>
                );
              })}
            </div>
            <div className="bl3-avg">Messages billed <b className="num">{formatCount(summary.totalCount)}</b> · Average per message <b className="num">{avgCost > 0 ? formatINR(avgCost, 3) : "—"}</b> · Topped up <b className="num">{formatINR(summary.totalTopUp, 0)}</b></div>
            <UsageChart series={series} categories={visibleCategories} loading={ledgerLoading} empty={summary.totalSpend === 0} />
          </section>

          <section className="v3-card" style={{ marginTop: 16 }}>
            <div className="v3-hd"><h2>Wallet activity</h2><button type="button" className="bl3-btn sm" onClick={exportCsv}>Export CSV</button></div>
            {windowEntries.length === 0 ? (
              <div className="v3-empty">No wallet activity yet. Top-ups and message charges from this period will appear here.</div>
            ) : (
              <div className="v3-scroll"><table className="v3-table">
                <thead><tr><th>Date</th><th>Activity</th><th>Category</th><th className="r">Amount</th><th className="r">Balance</th></tr></thead>
                <tbody>
                  {windowEntries.slice(0, 12).map((e) => {
                    const debit = isDebit(e.type);
                    const amount = Math.abs(Number(e.amount) || 0);
                    return (
                      <tr key={e.id}>
                        <td className="v3-sub">{new Date(e.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                        <td>{e.description || e.type}</td>
                        <td><span className={`v3-chip ${debit ? "draft" : "ok"}`}>{debit ? CATEGORY_META[categorizeLedgerEntry(e.description)].label : "Top-up"}</span></td>
                        <td className={`r num ${debit ? "bl3-neg" : "bl3-pos"}`}>{debit ? "−" : "+"}{formatINR(amount, 3)}</td>
                        <td className="r num v3-sub">{formatINR(Number(e.balance_after) || 0, 2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table></div>
            )}
          </section>
        </div>
      )}

      {/* ── INVOICES ── */}
      {tab === "invoices" && (
        <div className="v3-rise">
          <section className="v3-card">
            <div className="v3-hd"><h2>Subscription invoices</h2><span className="muted">{invoices.length} on file</span></div>
            {invoices.length === 0 ? (
              <div className="v3-empty">No invoices yet. Subscription charges appear here once you move to a paid plan.</div>
            ) : (
              <div className="v3-scroll"><table className="v3-table">
                <thead><tr><th>Plan</th><th>Period</th><th className="r">Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td><b>{getPlan(inv.plan_id).name}</b></td>
                      <td className="v3-sub">{inv.period_start ? `${shortDate(inv.period_start)} – ${shortDate(inv.period_end)}` : shortDate(inv.created_at)}</td>
                      <td className="r num">{formatINR(Number(inv.amount) || 0, 0)}</td>
                      <td><span className={`v3-chip ${inv.status === "paid" ? "ok" : "wait"}`}>{inv.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </section>
          <p className="bl3-note">Amounts include applicable taxes. Message charges, if any, are invoiced by Meta, not by PerfChat.</p>
        </div>
      )}

      {walletMode && (
        <CreditsPurchaseModal
          open={topUp.open}
          initialAmount={topUp.amount}
          currentBalance={balance}
          onClose={() => setTopUp({ open: false })}
          onSuccess={(newBalance) => {
            setOrg((prev) => (prev ? { ...prev, credit_balance: newBalance } : prev));
            void loadLedger();
          }}
        />
      )}
    </div>
  );
}

/* ────────────────────────── sub-components ────────────────────────── */

function Meter({ used, limit }: { used: number; limit: number }) {
  const unlimited = limit < 0;
  const state = meterState(used, limit);
  return (
    <div className={`bl3-bar ${state !== "ok" ? state : ""}`} aria-hidden="true">
      <i style={{ width: unlimited ? "100%" : `${meterPercent(used, limit)}%`, opacity: unlimited ? 0.35 : 1 }} />
    </div>
  );
}

/** Stacked daily-spend chart. Hand-rolled SVG, no chart library. */
function UsageChart({ series, categories, loading, empty }: {
  series: UsageDay[]; categories: UsageCategory[]; loading: boolean; empty: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const H = 230, padL = 52, padR = 12, padT = 14, padB = 26;
  const plotW = Math.max(10, width - padL - padR);
  const plotH = H - padT - padB;
  const visibleTotal = (day: UsageDay) => categories.reduce((sum, c) => sum + day.spend[c], 0);
  const niceMax = niceCeil(Math.max(...series.map(visibleTotal), 0));
  const slot = plotW / Math.max(1, series.length);
  const barW = Math.max(3, Math.min(28, slot * 0.62));
  const hovered = hover !== null ? series[hover] : null;

  if (empty && !loading) {
    return <div className="v3-empty">No spend in this period. Once you send your first campaign, daily costs show here by category.</div>;
  }

  return (
    <div className="bl3-chart" ref={wrapRef}>
      {loading && <div className="bl3-chart-load"><Loader2 size={16} className="bl3-spin" /></div>}
      <svg width={width} height={H} role="img" aria-label="Daily credit spend by category">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + plotH - ratio * plotH;
          return (
            <g key={ratio}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="var(--line)" strokeWidth="1" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" className="bl3-axis">{shortMoney(niceMax * ratio)}</text>
            </g>
          );
        })}
        {series.map((day, i) => {
          const x = padL + i * slot + (slot - barW) / 2;
          let cursorY = padT + plotH;
          return (
            <g key={day.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover((c) => (c === i ? null : c))}>
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill={hover === i ? "rgba(0,133,90,.05)" : "transparent"} />
              {categories.map((c) => {
                const value = day.spend[c];
                if (value <= 0) return null;
                const barH = niceMax > 0 ? (value / niceMax) * plotH : 0;
                cursorY -= barH;
                return <rect key={c} x={x} y={cursorY} width={barW} height={Math.max(1, barH)} fill={CATEGORY_META[c].color} opacity={hover === null || hover === i ? 1 : 0.42} rx={1.5} />;
              })}
            </g>
          );
        })}
        <line x1={padL} x2={width - padR} y1={padT + plotH} y2={padT + plotH} stroke="var(--line-strong)" strokeWidth="1" />
        {axisTicks(series.length).map((i) => (
          <text key={i} x={padL + i * slot + slot / 2} y={H - 8} textAnchor="middle" className="bl3-axis">{dayLabel(series[i].day)}</text>
        ))}
      </svg>

      {hovered && (
        <div className="bl3-tip" style={{ left: Math.min(Math.max(padL + (hover! + 0.5) * slot, 90), width - 90) }}>
          <strong>{dayLabel(hovered.day, true)}</strong>
          {categories.filter((c) => hovered.spend[c] > 0).map((c) => (
            <span key={c}><i style={{ background: CATEGORY_META[c].color }} />{CATEGORY_META[c].label}<em>{formatINR(hovered.spend[c], 2)}</em></span>
          ))}
          <span className="tot">Total <em>{formatINR(visibleTotal(hovered), 2)}</em></span>
        </div>
      )}

      <div className="bl3-legend">
        {categories.map((c) => <span key={c}><i style={{ background: CATEGORY_META[c].color }} /> {CATEGORY_META[c].label}</span>)}
      </div>
    </div>
  );
}

/* ────────────────────────────── helpers ────────────────────────────── */

function startOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}
function shortDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
}
function dayLabel(key: string, long = false): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN",
    long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
}
function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}
function shortMoney(value: number): string {
  if (value >= 1000) return `₹${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return `₹${value < 10 ? value.toFixed(1) : Math.round(value)}`;
}
function axisTicks(length: number): number[] {
  if (length <= 1) return [0];
  const target = Math.min(6, length);
  const step = (length - 1) / (target - 1);
  const ticks = new Set<number>();
  for (let i = 0; i < target; i++) ticks.add(Math.round(i * step));
  return [...ticks];
}
