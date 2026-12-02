"use client";

// src/components/layout/business-auto-setup.tsx
//
// Renders nothing. When the signed-in account is missing its workspace (a
// brand-new sign-up with no business, or an account with no organization
// for billing), it asks the server to create what is missing, then reloads
// the business list. Contacts, Campaigns, Inbox and Billing then work on
// the first visit instead of showing an empty, broken-looking account.
//
// Must be rendered inside <BusinessProvider> and <AuthProvider>.

import { useEffect, useRef } from "react";
import { useBusiness } from "@/hooks/use-business";
import { useAuth } from "@/hooks/use-auth";

export function BusinessAutoSetup() {
  const { needsSetup, refresh } = useBusiness();
  const { profile } = useAuth();
  // `profile` is null until it has loaded, so a missing org is only
  // reported once we actually know it is missing.
  const missingOrg = !!profile && !profile.org_id;
  // One attempt per page load. If the server refuses, retrying in a tight
  // loop would only hammer it; a reload tries again.
  const attempted = useRef(false);

  useEffect(() => {
    if ((!needsSetup && !missingOrg) || attempted.current) return;
    attempted.current = true;
    (async () => {
      try {
        const res = await fetch("/api/businesses/ensure", { method: "POST" });
        if (res.ok) await refresh();
        else console.error("[business] auto-setup failed:", res.status);
      } catch (err) {
        console.error("[business] auto-setup failed:", err);
      }
    })();
  }, [needsSetup, missingOrg, refresh]);

  return null;
}
