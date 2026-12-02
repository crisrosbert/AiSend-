"use client";

// src/components/layout/whatsapp-status-pill.tsx
//
// The top-bar "WhatsApp API: …" badge. It used to be hard-coded to LIVE, so
// an account with nothing connected still showed a green LIVE. This reads
// the saved connection state instead and never claims more than it knows.
//
// It reads the local whatsapp_config row only (no call to Meta), so it is
// cheap enough for a header that renders on every page. "LIVE" therefore
// means "connected and not flagged for reconnect", not "Meta confirmed it
// a second ago".

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type PillState = "loading" | "live" | "not_connected" | "reconnect" | "unavailable";

const STYLES: Record<
  Exclude<PillState, "loading">,
  { label: string; bg: string; fg: string; border: string; dot: string }
> = {
  live: {
    label: "LIVE",
    bg: "var(--brand-50)",
    fg: "var(--brand-deep)",
    border: "var(--brand-200)",
    dot: "var(--brand)",
  },
  not_connected: {
    label: "Not connected",
    bg: "var(--canvas)",
    fg: "var(--ink-3)",
    border: "var(--line)",
    dot: "var(--ink-4)",
  },
  reconnect: {
    label: "Reconnect needed",
    bg: "var(--amber-50)",
    fg: "var(--amber)",
    border: "var(--amber-200)",
    dot: "var(--amber)",
  },
  unavailable: {
    label: "Status unavailable",
    bg: "var(--canvas)",
    fg: "var(--ink-3)",
    border: "var(--line)",
    dot: "var(--ink-4)",
  },
};

export function WhatsAppStatusPill() {
  const [state, setState] = useState<PillState>("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) return;

        const { data, error } = await supabase
          .from("whatsapp_config")
          .select("status, phone_number_id, access_token")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled) return;
        if (error) {
          setState("unavailable");
          return;
        }
        if (!data || !data.phone_number_id) {
          setState("not_connected");
        } else if (data.status === "disconnected") {
          // Disconnected by the owner, or flagged after Meta rejected the token.
          setState(data.access_token ? "reconnect" : "not_connected");
        } else if (!data.access_token) {
          setState("not_connected");
        } else {
          setState("live");
        }
      } catch {
        if (!cancelled) setState("unavailable");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "loading") return null;

  const s = STYLES[state];
  const pill = (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
      style={{ background: s.bg, color: s.fg, borderColor: s.border }}
    >
      <span
        className="inline-block h-[6px] w-[6px] rounded-full"
        style={{ background: s.dot }}
      />
      {s.label}
    </span>
  );

  return (
    <div
      className="hidden items-center gap-1.5 lg:flex"
      style={{ color: "var(--ink-3)" }}
    >
      <span className="text-[11.5px] font-medium">WhatsApp API:</span>
      {state === "live" ? (
        pill
      ) : (
        <Link href="/settings?tab=whatsapp" title="Open WhatsApp settings">
          {pill}
        </Link>
      )}
    </div>
  );
}
