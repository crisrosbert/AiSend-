// src/v3/ai-agent/orders.tsx — Order Management, v3 look. Server component.
// Query, filters (?status=&search= in the URL), stats and the per-order controls are the same as the old
// src/app/(dashboard)/ai-agent/orders/page.tsx. The status form, CSV export button and item thumbnail
// are the existing components, used unchanged.

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Phone, MapPin, User, Search } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import { OrderStatusForm } from "@/app/(dashboard)/ai-agent/orders/status-form";
import { ExportOrdersButton } from "@/app/(dashboard)/ai-agent/orders/export-button";
import { OrderItemThumbnail } from "@/components/media/order-item-thumbnail";
import "@/v3/shared/shared-v3.css";
import "./ai-agent.css";
import { ShopTabsV3 } from "./shop-tabs";

interface CartItem {
  productId: string; externalId: string; productName: string; price: number; currency: string;
  quantity: number; imageUrl: string | null; productUrl: string | null;
}
interface AgentOrder {
  id: string; contact_phone: string; contact_name: string | null; delivery_address: string | null;
  items: CartItem[]; total: number; payment_method: string; order_status: string;
  razorpay_payment_id: string | null; tracking_number: string | null; tracking_url: string | null;
  shipped_at: string | null; delivered_at: string | null; created_at: string; updated_at: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const formatPhone = (p: string) =>
  p.startsWith("91") && p.length === 12 ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : p.startsWith("+") ? p : `+${p}`;

type Tone = "ok" | "info" | "wait" | "bad" | "draft";
const STATUS: Record<string, { label: string; tone: Tone }> = {
  confirmed: { label: "Confirmed", tone: "ok" },
  processing: { label: "Processing", tone: "info" },
  shipped: { label: "Shipped", tone: "info" },
  delivered: { label: "Delivered", tone: "ok" },
  pending_payment: { label: "Pending payment", tone: "wait" },
  payment_sent: { label: "Payment link sent", tone: "wait" },
  cancelled: { label: "Cancelled", tone: "bad" },
  failed: { label: "Failed", tone: "bad" },
};

export async function AiAgentOrdersV3({ searchParams }: { searchParams: Promise<{ status?: string; search?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: orders, error } = await supabase
    .from("ai_agent_orders").select("*").eq("user_id", user.id).order("created_at", { ascending: false });

  if (error) {
    return (
      <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10">
        <PageHead title="Order Management" subtitle="Could not load orders" />
        <ShopTabsV3 active="orders" />
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>Failed to load orders</b>
          {error.message}
          <div style={{ marginTop: 12 }}><Link href="/ai-agent" className="ai3-btn">Back to AI Agent</Link></div>
        </div>
      </div>
    );
  }

  const all = (orders ?? []) as AgentOrder[];
  const statusFilter = params.status || "all";
  const q = (params.search || "").toLowerCase().trim();
  let list = all;
  if (statusFilter !== "all") list = list.filter((o) => o.order_status === statusFilter);
  if (q) {
    list = list.filter((o) =>
      (o.contact_name || "").toLowerCase().includes(q) || o.contact_phone.includes(q) ||
      (o.delivery_address || "").toLowerCase().includes(q) ||
      o.items.some((i) => (i.productName || "").toLowerCase().includes(q)));
  }

  const count = (s: string) => all.filter((o) => o.order_status === s).length;
  const pending = all.filter((o) => ["pending_payment", "payment_sent"].includes(o.order_status)).length;
  const revenue = all.filter((o) => !["cancelled", "failed"].includes(o.order_status)).reduce((s, o) => s + Number(o.total), 0);
  const cod = all.filter((o) => o.payment_method === "COD").length;
  const online = all.filter((o) => o.payment_method === "ONLINE").length;

  const pills = [
    { key: "all", label: "All", n: all.length },
    { key: "confirmed", label: "Confirmed", n: count("confirmed") },
    { key: "pending_payment", label: "Pending", n: pending },
    { key: "shipped", label: "Shipped", n: count("shipped") },
    { key: "delivered", label: "Delivered", n: count("delivered") },
    { key: "cancelled", label: "Cancelled", n: count("cancelled") },
  ];

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Order Management"
        subtitle="Manage orders, track deliveries, view customer details"
        actions={<ExportOrdersButton currentFilter={statusFilter} />}
      />
      <ShopTabsV3 active="orders" />

      <div className="v3-tiles">
        <div className="v3-t green"><div className="k">Total orders</div><div className="v">{all.length}</div><div className="s">{count("confirmed")} confirmed</div></div>
        <div className="v3-t amber"><div className="k">Pending</div><div className="v">{pending}</div><div className="s">waiting for payment</div></div>
        <div className="v3-t blue"><div className="k">Delivered</div><div className="v">{count("delivered")}</div><div className="s">{cod} COD · {online} online</div></div>
        <div className="v3-t violet"><div className="k">Revenue</div><div className="v">₹{revenue.toLocaleString("en-IN")}</div><div className="s">excluding cancelled</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{list.length} order{list.length === 1 ? "" : "s"}</h2>
          <form action="/ai-agent/orders" method="GET" className="v3-search">
            <input type="hidden" name="status" value={statusFilter} />
            <Search size={15} aria-hidden />
            <input type="text" name="search" defaultValue={q} placeholder="Search name, phone, address..." aria-label="Search orders" />
          </form>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            {pills.map((p) => (
              <Link key={p.key} href={`/ai-agent/orders?status=${p.key}${q ? `&search=${encodeURIComponent(q)}` : ""}`}
                className="ai3-pill" aria-current={statusFilter === p.key ? "true" : undefined}>
                {p.label}<b>{p.n}</b>
              </Link>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{all.length === 0 ? "No orders yet" : "No matching orders"}</b>
            {all.length === 0 ? "Orders will appear here once customers place them via WhatsApp." : "Try a different filter or search term."}
          </div>
        ) : (
          <div className="ai3-orders">
            {list.map((o) => {
              const s = STATUS[o.order_status] ?? { label: o.order_status, tone: "draft" as Tone };
              const items = o.items ?? [];
              return (
                <article key={o.id} className="ai3-order">
                  <div className="oh">
                    <div>
                      <b>#{o.id.slice(0, 8).toUpperCase()}</b> <span className={`v3-chip ${s.tone}`}>{s.label}</span>
                      <small>{formatDate(o.created_at)}</small>
                    </div>
                    <div className="tot">
                      <b>₹{Number(o.total).toLocaleString("en-IN")}</b>
                      <small>{o.payment_method === "COD" ? "Cash on delivery" : "Online payment"}</small>
                    </div>
                  </div>
                  <div className="ob">
                    <div>
                      <h4>Customer</h4>
                      <p><User size={13} aria-hidden /> <b>{o.contact_name || "Customer"}</b></p>
                      <p><Phone size={13} aria-hidden /> <a href={`https://wa.me/${o.contact_phone}`} target="_blank" rel="noopener noreferrer">{formatPhone(o.contact_phone)}</a></p>
                      {o.delivery_address && <p><MapPin size={13} aria-hidden /> <span>{o.delivery_address}</span></p>}
                    </div>
                    <div>
                      <h4>Items ({items.length})</h4>
                      {items.map((it, i) => (
                        <div key={i} className="it">
                          <OrderItemThumbnail imageUrl={it.imageUrl} alt={it.productName || "Product"} />
                          <div>
                            <b>{it.productName || "Unknown product"}</b>
                            <small>₹{it.price.toLocaleString("en-IN")} × {it.quantity} = ₹{(it.price * it.quantity).toLocaleString("en-IN")}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      <h4>Update status</h4>
                      <OrderStatusForm orderId={o.id} currentStatus={o.order_status} currentTracking={o.tracking_number} currentTrackingUrl={o.tracking_url} />
                      {o.razorpay_payment_id && (
                        <div className="pid"><small>Payment ID</small><code>{o.razorpay_payment_id}</code></div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
