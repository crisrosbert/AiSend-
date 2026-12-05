"use client";

// src/v3/ai-agent/shop-tabs.tsx — the 6 tabs at the top of every AI Ecommerce Agent page.
// A white pill slides under the active tab. Same links as the old quick-link cards.

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";

const TABS = [
  { id: "overview", href: "/ai-agent", label: "Overview" },
  { id: "products", href: "/ai-agent/products", label: "Products" },
  { id: "orders", href: "/ai-agent/orders", label: "Orders" },
  { id: "conversations", href: "/ai-agent/conversations", label: "Conversations" },
  { id: "analytics", href: "/ai-agent/analytics", label: "Analytics" },
  { id: "settings", href: "/ai-agent/settings", label: "Settings" },
] as const;

export type ShopTabId = (typeof TABS)[number]["id"];

export function ShopTabsV3({ active }: { active: ShopTabId }) {
  const bar = useRef<HTMLDivElement>(null);
  const slide = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const move = () => {
      const on = bar.current?.querySelector<HTMLElement>("[aria-selected=true]");
      if (on && slide.current) {
        slide.current.style.left = on.offsetLeft + "px";
        slide.current.style.width = on.offsetWidth + "px";
      }
    };
    move();
    window.addEventListener("resize", move);
    return () => window.removeEventListener("resize", move);
  }, [active]);
  return (
    <div className="v3-tabs" role="tablist" ref={bar}>
      <span className="v3-slide" ref={slide} />
      {TABS.map((t) => (
        <Link key={t.id} href={t.href} role="tab" aria-selected={active === t.id}>{t.label}</Link>
      ))}
    </div>
  );
}
