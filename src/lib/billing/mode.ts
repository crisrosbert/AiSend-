// src/lib/billing/mode.ts
//
// Who pays Meta for WhatsApp message costs?
//
//   meta_direct (default) - Tech Provider / Tech Partner. The customer adds a
//                           payment method in WhatsApp Manager and Meta bills
//                           them directly. PerfChat only charges for software,
//                           so the prepaid wallet is NOT debited or checked.
//
//   wallet                - Solution Partner / Reseller add-on (BSP). PerfChat
//                           shares its credit line with the customer's WABA and
//                           re-bills message costs through the prepaid wallet.
//
// Switch with BILLING_MODEL=wallet (server) and, for UI,
// NEXT_PUBLIC_BILLING_MODEL=wallet. Keep both values the same.
// No wallet code is removed; it is only bypassed in meta_direct.

export type BillingMode = 'meta_direct' | 'wallet'

/** Server-side mode. Anything other than "wallet" falls back to meta_direct. */
export function getBillingMode(): BillingMode {
  return (process.env.BILLING_MODEL ?? process.env.NEXT_PUBLIC_BILLING_MODEL) === 'wallet'
    ? 'wallet'
    : 'meta_direct'
}

export function isWalletMode(): boolean {
  return getBillingMode() === 'wallet'
}

/** Client-safe (NEXT_PUBLIC_ is inlined at build time). */
export function isWalletModeClient(): boolean {
  return process.env.NEXT_PUBLIC_BILLING_MODEL === 'wallet'
}

export const META_PAYMENT_METHOD_HELP_URL =
  'https://www.facebook.com/business/help/488291839463771'
