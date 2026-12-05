// src/lib/billing/addons.ts
//
// The add-on catalogue. ONE source of truth: the Billing page reads it for display
// and the payment routes read it for the amount, so a price sent by the browser is
// never trusted.
//
// PRICES ARE PLACEHOLDERS. Set the real numbers here before launch.

export interface Addon {
  id: string;
  name: string;
  blurb: string;
  icon: string;
  /** Monthly price in INR. Charged as shown, same as the plan prices. */
  priceMonthly: number;
}

export const ADDONS: Addon[] = [
  { id: "flows", name: "Chat Flows", blurb: "Visual flow builder for replies and journeys", icon: "🔀", priceMonthly: 299 },
  { id: "wabot", name: "WhatsApp Chatbot", blurb: "Rule-based bot: menus, buttons, forms", icon: "💬", priceMonthly: 499 },
  { id: "aibot", name: "AI Chatbot", blurb: "Answers from your own content, hands over to a person", icon: "🤖", priceMonthly: 999 },
  { id: "shop", name: "Shop Agent", blurb: "Catalogue, cart, orders and payment links in chat", icon: "🛍️", priceMonthly: 1499 },
  { id: "sales", name: "Sales Agent", blurb: "Qualifies leads, follows up, books calls, sends payment links", icon: "📈", priceMonthly: 1999 },
  { id: "aicamp", name: "AI Campaigns", blurb: "AI plans, writes and times your message campaigns", icon: "✨", priceMonthly: 799 },
  { id: "paylink", name: "Payment Links", blurb: "Collect UPI and card payments inside any chat or agent", icon: "💳", priceMonthly: 299 },
  { id: "rules", name: "Automation Rules", blurb: "Trigger replies, tags and follow-ups automatically", icon: "⚙️", priceMonthly: 399 },
  { id: "leads", name: "Lead Capture", blurb: "Collect leads from forms, ads and your website", icon: "🎯", priceMonthly: 299 },
  { id: "book", name: "Bookings and Reminders", blurb: "Appointments, slots and automatic reminders", icon: "📅", priceMonthly: 399 },
  { id: "widget", name: "Website Chat Widget", blurb: "Live chat on your site, replies land in your inbox", icon: "🌐", priceMonthly: 349 },
  { id: "seats", name: "Team Seats +5", blurb: "Five more people on your account", icon: "👥", priceMonthly: 499 },
];

export function getAddon(id: string | null | undefined): Addon | null {
  return ADDONS.find((a) => a.id === id) ?? null;
}

/** Yearly add-on price = 10 months (2 months free), same rule as the plans. */
export const addonPrice = (a: Addon, yearly: boolean) => (yearly ? a.priceMonthly * 10 : a.priceMonthly);
