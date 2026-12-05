"use client";

// src/v3/leads/all-leads.tsx — "All leads" (/leads). Just props for the shared list.

import Link from "next/link";
import { LeadsList } from "./leads-list";

export function AllLeadsV3() {
  return (
    <LeadsList
      tab="all"
      title="All leads"
      subtitle="Every lead from Meta ads, your website and Google Ads in one place. Someone who finds you through two channels appears once, with a touchpoint count."
      csvPrefix="leads"
      fourthTile="sources"
      totalLabel="Total leads"
      emptyTitle="No leads yet"
      emptyText={
        <>
          Connect Meta Lead Ads, your website form or Google Ads and new leads show up here.{" "}
          <Link href="/leads/sources" style={{ color: "var(--brand-deep)", fontWeight: 600 }}>
            Connect a lead source
          </Link>
        </>
      }
    />
  );
}
