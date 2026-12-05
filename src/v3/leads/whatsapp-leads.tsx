"use client";

// src/v3/leads/whatsapp-leads.tsx — "WhatsApp marketing" (/leads/whatsapp).

import Link from "next/link";
import { LeadsList } from "./leads-list";

export function WhatsAppLeadsV3() {
  return (
    <LeadsList
      tab="whatsapp"
      title="WhatsApp marketing leads"
      subtitle="People who replied to your broadcasts and customers who booked through your WhatsApp AI agent. Anyone who also came from an ad appears once, with a touchpoint count."
      onlySource="whatsapp"
      csvPrefix="whatsapp-leads"
      fourthTile="avg"
      totalLabel="Total WhatsApp leads"
      emptyTitle="No WhatsApp marketing leads yet"
      emptyText={
        <>
          When someone replies to a broadcast or books through your WhatsApp agent, they show up here.{" "}
          <Link href="/broadcasts" style={{ color: "var(--brand-deep)", fontWeight: 600 }}>
            Send a broadcast
          </Link>
        </>
      }
    />
  );
}
