// src/v3/ai-agent/products.tsx — Product Catalog, v3 look. Server component.
// The query is the same as the old src/app/(dashboard)/ai-agent/products/page.tsx.

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./ai-agent.css";
import { ShopTabsV3 } from "./shop-tabs";
import { ProductGrid, type ProductRow } from "./product-grid";

export async function AiAgentProductsV3() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: products, error } = await supabase
    .from("ai_agent_products")
    .select("id, name, description, price, currency, image_url, image_urls, product_url, in_stock, updated_at")
    .eq("user_id", user.id)
    .order("name", { ascending: true });

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Product Catalog"
        subtitle={error ? "Could not load products" : `${products?.length ?? 0} products synced`}
        actions={
          <Link href="/ai-agent/settings" className="ai3-btn"><RefreshCw size={14} aria-hidden /> Sync again</Link>
        }
      />
      <ShopTabsV3 active="products" />
      {error ? (
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>Failed to load products</b>
          {error.message}
          <div style={{ marginTop: 12 }}><Link href="/ai-agent" className="ai3-btn">Back to AI Agent</Link></div>
        </div>
      ) : (
        <ProductGrid products={(products ?? []) as ProductRow[]} />
      )}
    </div>
  );
}
