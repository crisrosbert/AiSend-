"use client";

// src/components/layout/business-auto-setup.tsx
//
// Renders nothing. When the signed-in account has no business yet (a brand
// new sign-up), it asks the server to create the default one and then
// reloads the business list, so Contacts, Campaigns and Inbox work on the
// first visit instead of showing an empty, broken-looking account.
//
// Must be rendered inside <BusinessProvider>.

import { useEffect, useRef } from "react";
import { useBusiness } from "@/hooks/use-business";

export function BusinessAutoSetup() {
  const { needsSetup, refresh } = useBusiness();
  // One attempt per page load. If the server refuses, retrying in a tight
  // loop would only hammer it; a reload tries again.
  const attempted = useRef(false);

  useEffect(() => {
    if (!needsSetup || attempted.current) return;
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
  }, [needsSetup, refresh]);

  return null;
}
