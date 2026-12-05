"use client";

// src/v3/leads/leads-tabs.tsx
// The 5 tabs at the top of every Leads page (same links as the old tab bar).
// A white pill slides under the active tab.

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { Users, Globe, Plug, MessageCircle, MousePointerClick } from "lucide-react";

const TABS = [
  { id: "all", href: "/leads", label: "All leads", icon: Users },
  { id: "whatsapp", href: "/leads/whatsapp", label: "WhatsApp Marketing", icon: MessageCircle },
  { id: "website", href: "/leads/website", label: "Website chats", icon: Globe },
  { id: "clicks", href: "/leads/clicks", label: "Clicks", icon: MousePointerClick },
  { id: "sources", href: "/leads/sources", label: "Lead sources", icon: Plug },
] as const;

export type LeadsTabId = (typeof TABS)[number]["id"];

export function LeadsTabsV3({ active }: { active: LeadsTabId }) {
  const bar = useRef<HTMLDivElement>(null);
  const slide = useRef<HTMLSpanElement>(null);

  // Put the white pill under the active tab (measured from the real tab).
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
      {TABS.map(({ id, href, label, icon: Icon }) => (
        <Link key={id} href={href} role="tab" aria-selected={active === id}>
          <Icon size={14} aria-hidden />
          {label}
        </Link>
      ))}
    </div>
  );
}
