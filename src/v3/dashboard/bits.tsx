"use client";

// Small shared pieces used by several Dashboard v3 sections.

import Link from "next/link";
import type { ReactNode } from "react";
import type { SampleFlag } from "./dashboard-types";

/** "Sample data" chip. Renders nothing when the section is showing real data. */
export function SampleChip({ flag }: { flag: SampleFlag }) {
  if (!flag) return null;
  return (
    <span
      className="chip wait"
      title="These numbers are placeholders until this section is connected to your account data."
      style={{ marginLeft: 8, fontSize: 11 }}
    >
      {flag === "partial" ? "Partly sample data" : "Sample data"}
    </span>
  );
}

/** Section title row: <h2> + optional right-side link/text. */
export function SecTitle({
  id, title, right, flag, style,
}: { id?: string; title: string; right?: ReactNode; flag?: SampleFlag; style?: React.CSSProperties }) {
  return (
    <div className="sec-t" id={id} style={style}>
      <h2>{title}{flag ? <SampleChip flag={flag} /> : null}</h2>
      {right}
    </div>
  );
}

export function SecLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href}>{children}</Link>;
}
