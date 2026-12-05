"use client";

// src/v3/ai-agent/product-grid.tsx — search + stock filter + product cards (client part of the catalog).

import { useState } from "react";
import Link from "next/link";
import { Search, Package } from "lucide-react";
import { ProductThumbnail } from "@/components/media/product-thumbnail";

export interface ProductRow {
  id: string; name: string; description: string | null; price: number | string; currency: string;
  image_url: string | null; image_urls: string[] | null; product_url: string | null;
  in_stock: boolean; updated_at: string;
}
const sym = (c: string) => (c === "INR" ? "₹" : c);

export function ProductGrid({ products }: { products: ProductRow[] }) {
  const [q, setQ] = useState("");
  const [stock, setStock] = useState<"all" | "in" | "out">("all");
  const inN = products.filter((p) => p.in_stock).length;
  const list = products.filter((p) =>
    (stock === "all" || (stock === "in" ? p.in_stock : !p.in_stock)) &&
    (!q || p.name.toLowerCase().includes(q.toLowerCase())));

  if (products.length === 0) {
    return (
      <div className="v3-card v3-empty">
        <Package size={32} style={{ margin: "0 auto 8px", color: "var(--ink-4)" }} aria-hidden />
        <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>No products synced yet</b>
        Go to Settings and sync your store to import products.
        <div style={{ marginTop: 12 }}><Link href="/ai-agent/settings" className="ai3-go">Go to Settings</Link></div>
      </div>
    );
  }

  return (
    <>
      <div className="v3-tiles c3">
        <div className="v3-t green"><div className="k">Products</div><div className="v">{products.length.toLocaleString("en-IN")}</div></div>
        <div className="v3-t blue"><div className="k">In stock</div><div className="v">{inN.toLocaleString("en-IN")}</div></div>
        <div className="v3-t rose"><div className="k">Out of stock</div><div className="v">{(products.length - inN).toLocaleString("en-IN")}</div></div>
      </div>
      <section className="v3-card">
        <div className="v3-hd">
          <h2>{list.length} product{list.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products..." aria-label="Search products" />
          </label>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            {([["all", "All", products.length], ["in", "In stock", inN], ["out", "Out of stock", products.length - inN]] as const).map(([k, label, n]) => (
              <button key={k} type="button" aria-pressed={stock === k} onClick={() => setStock(k)}>{label}<b>{n}</b></button>
            ))}
          </div>
        </div>
        {list.length === 0 ? (
          <div className="v3-empty">No products match.</div>
        ) : (
          <div className="ai3-pg">
            {list.map((p) => (
              <div key={p.id} className="ai3-prod">
                <ProductThumbnail
                  images={Array.isArray(p.image_urls) && p.image_urls.length > 0 ? p.image_urls : p.image_url ? [p.image_url] : []}
                  alt={p.name}
                >
                  <div className="absolute right-2 top-2">
                    <span className={`v3-chip ${p.in_stock ? "ok" : "bad"}`} style={{ background: "var(--surface)" }}>{p.in_stock ? "In stock" : "Out of stock"}</span>
                  </div>
                </ProductThumbnail>
                <div className="pb">
                  <b title={p.name}>{p.name}</b>
                  {p.description && <p>{p.description}</p>}
                  <div className="row">
                    <span className="pr">{sym(p.currency)}{Number(p.price).toLocaleString("en-IN")}</span>
                    {p.product_url && <a href={p.product_url} target="_blank" rel="noopener noreferrer">View</a>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
