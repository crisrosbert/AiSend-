// src/v3/billing/addons.ts
//
// Add-ons and free tools shown on the Billing page.
//
// PRICES BELOW ARE PLACEHOLDERS. Set the real numbers here before launch; the
// page reads everything from this file. Add-on checkout is not built yet, so the
// switches are shown disabled with "Coming soon" until /api/billing/addons exists.

export interface Addon {
  id: string;
  name: string;
  blurb: string;
  icon: string;
  /** Monthly price in INR, before GST. */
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

/** Yearly add-on price = 10 months (2 months free), same rule as the plans. */
export const addonPrice = (a: Addon, yearly: boolean) => (yearly ? a.priceMonthly * 10 : a.priceMonthly);

export interface FreeTool {
  name: string;
  slug: string;
  blurb: string;
  icon: string;
}

/** Same tools as /tools. Links open /tools/<slug>. */
export const FREE_TOOLS: FreeTool[] = [
  { name: "AI Chatbot Widget", slug: "ai-chatbot-widget", blurb: "Add an AI chat bubble to any website", icon: "🤖" },
  { name: "WhatsApp Link Generator", slug: "whatsapp-link-generator", blurb: "Click-to-chat links with a ready message", icon: "🔗" },
  { name: "WhatsApp Bulk Sender", slug: "whatsapp-bulk-sender", blurb: "Send to a list from your own phone", icon: "📤" },
  { name: "WhatsApp QR Code", slug: "whatsapp-qr-code", blurb: "QR codes that open a chat with you", icon: "▦" },
  { name: "Template Generator", slug: "whatsapp-template-generator", blurb: "Draft message templates in seconds", icon: "📝" },
  { name: "Chat Button for Websites", slug: "whatsapp-chat-widget", blurb: "A floating WhatsApp button for your site", icon: "💬" },
  { name: "ROI Calculator", slug: "whatsapp-roi-calculator", blurb: "Compare WhatsApp, SMS and email returns", icon: "📈" },
  { name: "Text Formatter", slug: "whatsapp-text-formatter", blurb: "Bold, italic and lists for WhatsApp", icon: "✍️" },
  { name: "Catalogue Builder", slug: "whatsapp-catalog-builder", blurb: "Build a shareable product catalogue", icon: "🛍️" },
];
